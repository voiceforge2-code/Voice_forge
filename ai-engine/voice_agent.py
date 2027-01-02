"""All-in-one speech recognition, local LLM intent layer, and voice-cloned TTS orchestration."""

from __future__ import annotations

import asyncio
import json
import logging
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any, Awaitable, Callable

import httpx
import numpy as np
from faster_whisper import WhisperModel

from config import (
    DEMUCS_MODEL_NAME,
    DEVICE,
    LOCAL_LLM_ENDPOINT,
    LOCAL_LLM_MODEL,
    SEPARATED_DIR,
    TARGET_SAMPLE_RATE,
    WHISPER_COMPUTE_TYPE,
    WHISPER_MODEL_SIZE,
)
from export_pipeline import _find_ffmpeg
from tts_pipeline import clean_whisper_segments, list_voice_profiles, read_wav_bytes, resample_audio, run_tts_pipeline, save_wav_48khz

logger = logging.getLogger("voiceforge.ai_engine")

LocalLLMHook = Callable[[str], dict[str, str]]
_CUSTOM_LOCAL_LLM: LocalLLMHook | None = None
_WHISPER_MODEL: WhisperModel | None = None
_DEMUCS_MODEL: Any = None


def register_local_llm_backend(fn: LocalLLMHook) -> None:
    """Register a custom local LLM handler: fn(transcription) -> {intent, response_script, style_prompt, tone}."""
    global _CUSTOM_LOCAL_LLM
    _CUSTOM_LOCAL_LLM = fn


def _get_whisper_model() -> WhisperModel:
    global _WHISPER_MODEL
    if _WHISPER_MODEL is None:
        t0 = time.perf_counter()
        _WHISPER_MODEL = WhisperModel(
            WHISPER_MODEL_SIZE,
            device=DEVICE,
            compute_type=WHISPER_COMPUTE_TYPE,
        )
        logger.info(
            "[timing] Loaded Faster-Whisper (%s, device=%s, compute=%s) in %.0fms",
            WHISPER_MODEL_SIZE,
            DEVICE,
            WHISPER_COMPUTE_TYPE,
            (time.perf_counter() - t0) * 1000,
        )
    return _WHISPER_MODEL


def get_demucs_model() -> Any:
    """Load and cache Demucs (htdemucs) singleton on DEVICE (GPU fp16 autocast ready)."""
    global _DEMUCS_MODEL
    if _DEMUCS_MODEL is None:
        t0 = time.perf_counter()
        from demucs.pretrained import get_model

        model = get_model(DEMUCS_MODEL_NAME)
        model.to(DEVICE)
        model.eval()
        _DEMUCS_MODEL = model
        logger.info(
            "[timing] Loaded Demucs (%s, device=%s) in %.0fms",
            DEMUCS_MODEL_NAME,
            DEVICE,
            (time.perf_counter() - t0) * 1000,
        )
    return _DEMUCS_MODEL


def separate_stems_sync(wav_bytes: bytes, stem_id: str, multi_stem: bool = False) -> dict[str, Any]:
    """Run cached Demucs htdemucs (v4) separation into vocals/no_vocals (+ drums/bass/other when multi_stem=True)."""
    import numpy as np
    import torch
    from demucs.apply import apply_model

    t0 = time.perf_counter()
    audio, sr = read_wav_bytes(wav_bytes)
    model = get_demucs_model()

    audio_model_sr = resample_audio(audio, sr, model.samplerate)
    stereo = np.stack([audio_model_sr, audio_model_sr], axis=0)
    wav_tensor = torch.from_numpy(stereo).unsqueeze(0).to(DEVICE)

    use_fp16 = DEVICE == "cuda"
    with torch.no_grad():
        if use_fp16:
            with torch.amp.autocast("cuda", dtype=torch.float16):
                sources = apply_model(model, wav_tensor, device=DEVICE, split=True, overlap=0.25)[0]
        else:
            sources = apply_model(model, wav_tensor, device=DEVICE, split=True, overlap=0.25)[0]

    vocals_idx = model.sources.index("vocals")
    vocals = sources[vocals_idx].float().mean(dim=0).cpu().numpy()
    no_vocals = (sources.sum(dim=0) - sources[vocals_idx]).float().mean(dim=0).cpu().numpy()

    out_dir = SEPARATED_DIR / DEMUCS_MODEL_NAME / stem_id
    vocals_path = out_dir / "vocals.wav"
    no_vocals_path = out_dir / "no_vocals.wav"
    save_wav_48khz(resample_audio(vocals, model.samplerate, TARGET_SAMPLE_RATE), vocals_path, TARGET_SAMPLE_RATE)
    save_wav_48khz(resample_audio(no_vocals, model.samplerate, TARGET_SAMPLE_RATE), no_vocals_path, TARGET_SAMPLE_RATE)

    stem_paths: dict[str, Path] = {
        "vocals": vocals_path,
        "no_vocals": no_vocals_path,
    }
    if multi_stem:
        for idx, stem_name in enumerate(model.sources):
            if stem_name == "vocals":
                continue
            stem_np = sources[idx].float().mean(dim=0).cpu().numpy()
            sp = out_dir / f"{stem_name}.wav"
            save_wav_48khz(resample_audio(stem_np, model.samplerate, TARGET_SAMPLE_RATE), sp, TARGET_SAMPLE_RATE)
            stem_paths[stem_name] = sp

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info(
        "[timing] Demucs separation (%s, multi_stem=%s, fp16=%s) completed in %.1fms",
        stem_id,
        multi_stem,
        use_fp16,
        elapsed_ms,
    )
    return {
        "stem_id": stem_id,
        "vocals_path": vocals_path,
        "no_vocals_path": no_vocals_path,
        "stem_paths": stem_paths,
        "demucs_ms": elapsed_ms,
    }


def preload_all_models() -> dict[str, float]:
    """Warm-load Whisper and Demucs at server startup to eliminate cold-start latency."""
    timings: dict[str, float] = {}
    t0 = time.perf_counter()
    _get_whisper_model()
    timings["whisper_preload_ms"] = round((time.perf_counter() - t0) * 1000, 1)

    t1 = time.perf_counter()
    get_demucs_model()
    timings["demucs_preload_ms"] = round((time.perf_counter() - t1) * 1000, 1)
    return timings


def _decode_audio_for_whisper(audio_path: Path, raw_bytes: bytes) -> np.ndarray | str:
    """Decode audio/video to 16kHz mono float32 PCM via FFmpeg to bypass PyAV open(metadata_errors=...) bugs."""
    ffmpeg_bin = _find_ffmpeg()
    if ffmpeg_bin:
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-v",
                "error",
                "-i",
                str(audio_path),
                "-vn",
                "-f",
                "f32le",
                "-acodec",
                "pcm_f32le",
                "-ar",
                "16000",
                "-ac",
                "1",
                "pipe:1",
            ],
            capture_output=True,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout:
            return np.frombuffer(proc.stdout, dtype=np.float32).copy()
        if proc.stderr:
            logger.warning(
                "FFmpeg 16kHz Whisper decode failed (%s); falling back.",
                proc.stderr.decode("utf-8", errors="replace").strip()[:200],
            )
    if raw_bytes[:4] == b"RIFF":
        try:
            audio, sr = read_wav_bytes(raw_bytes)
            return resample_audio(audio, sr, 16000).astype(np.float32, copy=False)
        except Exception as exc:
            logger.warning("WAV Whisper decode fallback failed: %s", exc)
    return str(audio_path)


def transcribe_audio_bytes(audio_bytes: bytes, suffix: str = ".wav", language: str | None = None) -> dict[str, Any]:
    """Transcribe uploaded audio with Faster-Whisper and return cleaned text + language info."""
    model = _get_whisper_model()
    with tempfile.NamedTemporaryFile(suffix=suffix or ".wav", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = Path(tmp.name)

    t0 = time.perf_counter()
    try:
        audio_input = _decode_audio_for_whisper(tmp_path, audio_bytes)
        segments_iter, info = model.transcribe(
            audio_input,
            language=language or None,
            vad_filter=True,
            word_timestamps=True,
            beam_size=1 if DEVICE == "cpu" else 3,
        )
        seg_list: list[dict[str, Any]] = []
        words_list: list[dict[str, Any]] = []
        for s in segments_iter:
            seg_words: list[dict[str, Any]] = []
            for w in getattr(s, "words", None) or []:
                word_entry = {
                    "word": (w.word or "").strip(),
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "probability": round(float(getattr(w, "probability", 1.0)), 3),
                }
                if word_entry["word"]:
                    seg_words.append(word_entry)
                    words_list.append(word_entry)
            seg_item: dict[str, Any] = {
                "start": round(float(s.start), 2),
                "end": round(float(s.end), 2),
                "text": s.text,
            }
            if seg_words:
                seg_item["words"] = seg_words
            seg_list.append(seg_item)
        cleaned = clean_whisper_segments(seg_list)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
        logger.info(
            "[timing] Faster-Whisper STT (vad=True, word_ts=True, words=%d, lang=%s) took %.1fms",
            len(words_list),
            info.language,
            elapsed_ms,
        )
        return {
            "transcription": cleaned,
            "language": info.language,
            "language_probability": round(float(info.language_probability), 3),
            "segments": seg_list,
            "words": words_list,
            "whisper_ms": elapsed_ms,
        }
    finally:
        tmp_path.unlink(missing_ok=True)


def _fallback_intent_analysis(transcription: str) -> dict[str, str]:
    """Deterministic intent & response script fallback when local LLM server is offline."""
    text = transcription.strip()
    lower = text.lower()

    if not text:
        return {
            "intent": "no_speech_detected",
            "response_script": "I could not hear any speech in that clip. Please try recording again clearly.",
            "style_prompt": "Gentle, helpful studio assistant",
            "tone": "calm",
            "pacing": "medium",
            "llm_backend": "rule-fallback",
        }
    if any(k in lower for k in ("dub", "translate", "subtitle", "lip", "sync")):
        return {
            "intent": "dubbing_workflow",
            "response_script": f"Got it. Preparing your dubbing pipeline for: {text}",
            "style_prompt": "Confident studio producer",
            "tone": "confident",
            "pacing": "medium",
            "llm_backend": "rule-fallback",
        }
    if any(k in lower for k in ("clone", "voice", "speaker", "pitch", "tone")):
        return {
            "intent": "voice_cloning",
            "response_script": f"Your voice profile is active and ready. Synthesizing response for: {text}",
            "style_prompt": "Warm, clear studio voice",
            "tone": "warm",
            "pacing": "medium",
            "llm_backend": "rule-fallback",
        }
    if any(k in lower for k in ("export", "save", "download", "48k", "wav")):
        return {
            "intent": "export_audio",
            "response_script": "Rendering and normalizing your 48 kilohertz studio WAV output now.",
            "style_prompt": "Crisp studio announcer",
            "tone": "confident",
            "pacing": "medium",
            "llm_backend": "rule-fallback",
        }
    if any(k in lower for k in ("hello", "hi", "hey", "namaste")):
        return {
            "intent": "greeting",
            "response_script": "Hello! Welcome to Voice and Dub Forge. Tell me what you would like to dub or synthesize.",
            "style_prompt": "Friendly, welcoming studio host",
            "tone": "warm",
            "pacing": "medium",
            "llm_backend": "rule-fallback",
        }
    return {
        "intent": "general_command",
        "response_script": f"Understood. Processing your request: {text}",
        "style_prompt": "Natural, clear studio assistant",
        "tone": "neutral",
        "pacing": "medium",
        "llm_backend": "rule-fallback",
    }


async def analyze_intent_and_script(transcription: str) -> dict[str, str]:
    """Use local LLM (e.g. Qwen-3-Instruct) to classify intent and generate a natural response script."""
    if _CUSTOM_LOCAL_LLM is not None:
        res = _CUSTOM_LOCAL_LLM(transcription)
        res.setdefault("llm_backend", "custom-local-llm")
        return res

    if not transcription.strip():
        return _fallback_intent_analysis(transcription)

    system_prompt = (
        "You are the intent engine for Voice & Dub Forge. "
        "Given a user voice transcription, return ONLY valid JSON with keys: "
        '"intent" (snake_case label), "response_script" (concise natural spoken reply), '
        '"style_prompt" (voice acting direction), "tone" (e.g. warm/confident/calm), and "pacing" (slow/medium/fast).'
    )
    payload = {
        "model": LOCAL_LLM_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": transcription},
        ],
        "temperature": 0.3,
        "response_format": {"type": "json_object"},
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(LOCAL_LLM_ENDPOINT, json=payload)
            resp.raise_for_status()
            data = resp.json()
        content = data["choices"][0]["message"]["content"]
        parsed = json.loads(content)
        return {
            "intent": str(parsed.get("intent", "general_command")),
            "response_script": str(parsed.get("response_script") or transcription),
            "style_prompt": str(parsed.get("style_prompt", "Natural studio delivery")),
            "tone": str(parsed.get("tone", "neutral")),
            "pacing": str(parsed.get("pacing", "medium")),
            "llm_backend": f"local-llm:{LOCAL_LLM_MODEL}",
        }
    except Exception:
        return _fallback_intent_analysis(transcription)


async def translate_text(
    text: str,
    target_language: str,
    source_language: str = "auto",
    api_key: str | None = None,
    provider: str = "auto",
) -> dict[str, Any]:
    """Translate transcribed dialogue to target_language using fast LLM (local Ollama Qwen / Gemini / OpenAI)."""
    clean_text = text.strip()
    target_lang = (target_language or "en").strip()
    if not clean_text:
        return {
            "source_text": "",
            "translated_text": "",
            "source_language": source_language,
            "target_language": target_lang,
            "translator_backend": "noop",
        }

    system_prompt = (
        f"You are a professional dubbing translator. Translate the user's spoken dialogue into {target_lang} "
        "preserving natural spoken cadence, emotion, and approximate syllable length for lip-sync. "
        "Return ONLY the translated text without quotes, notes, or explanations."
    )

    # 1. Try Gemini BYOK if explicitly selected or api_key looks like a Gemini key
    use_gemini = provider == "gemini" or (provider == "auto" and api_key and api_key.startswith("AIza"))
    if use_gemini and api_key:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
            payload = {
                "contents": [{"role": "user", "parts": [{"text": f"{system_prompt}\n\nDialogue:\n{clean_text}"}]}],
                "generationConfig": {"temperature": 0.2},
            }
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
            translated = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            if translated:
                return {
                    "source_text": clean_text,
                    "translated_text": translated,
                    "source_language": source_language,
                    "target_language": target_lang,
                    "translator_backend": "gemini-2.5-flash",
                }
        except Exception:
            pass

    # 2. Try OpenAI-compatible cloud key (GPT-4o-mini) if provided
    use_openai = provider == "openai" or (provider == "auto" and api_key and api_key.startswith("sk-"))
    if use_openai and api_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": clean_text},
                        ],
                        "temperature": 0.2,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
            translated = data["choices"][0]["message"]["content"].strip()
            if translated:
                return {
                    "source_text": clean_text,
                    "translated_text": translated,
                    "source_language": source_language,
                    "target_language": target_lang,
                    "translator_backend": "openai:gpt-4o-mini",
                }
        except Exception:
            pass

    # 3. Try local LLM (Ollama Qwen2.5 / Qwen3)
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                LOCAL_LLM_ENDPOINT,
                json={
                    "model": LOCAL_LLM_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": clean_text},
                    ],
                    "temperature": 0.2,
                },
            )
            resp.raise_for_status()
            data = resp.json()
        translated = data["choices"][0]["message"]["content"].strip()
        if translated:
            return {
                "source_text": clean_text,
                "translated_text": translated,
                "source_language": source_language,
                "target_language": target_lang,
                "translator_backend": f"local-llm:{LOCAL_LLM_MODEL}",
            }
    except Exception:
        pass

    return {
        "source_text": clean_text,
        "translated_text": clean_text,
        "source_language": source_language,
        "target_language": target_lang,
        "translator_backend": "passthrough-fallback",
    }


ProgressCallback = Callable[[str, int, str], Awaitable[None]]


async def process_voice_pipeline(
    audio_bytes: bytes,
    filename: str = "input.wav",
    voice_id: str | None = None,
    model: str = "auto",
    language: str | None = None,
    bgm_path: str | None = None,
    bgm_volume: float = 0.25,
    api_key_override: str | None = None,
    separate_bgm: bool = False,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Run Whisper STT (+ optional parallel Demucs BGM) -> LLM Intent -> Voice Cloning TTS -> 48kHz WAV."""
    t_total = time.perf_counter()
    timings_ms: dict[str, float] = {}

    async def _notify(stage: str, progress: int, message: str) -> None:
        if on_progress is not None:
            await on_progress(stage, progress, message)

    suffix = Path(filename).suffix or ".wav"
    resolved_bgm = bgm_path

    if separate_bgm and not resolved_bgm and suffix.lower() == ".wav":
        await _notify("transcribing", 20, "Running Faster-Whisper STT & Demucs BGM separation in parallel...")
        import uuid

        stem_id = f"par_{uuid.uuid4().hex[:8]}"
        stt, sep_info = await asyncio.gather(
            asyncio.to_thread(transcribe_audio_bytes, audio_bytes, suffix, language),
            asyncio.to_thread(separate_stems_sync, audio_bytes, stem_id),
        )
        timings_ms["whisper_ms"] = float(stt.get("whisper_ms", 0.0))
        timings_ms["demucs_ms"] = float(sep_info.get("demucs_ms", 0.0))
        resolved_bgm = str(sep_info["no_vocals_path"])
    else:
        await _notify("transcribing", 15, "Transcribing speech with Faster-Whisper (VAD enabled)...")
        stt = await asyncio.to_thread(transcribe_audio_bytes, audio_bytes, suffix, language)
        timings_ms["whisper_ms"] = float(stt.get("whisper_ms", 0.0))
        await _notify(
            "separating",
            40,
            "Preparing Demucs no_vocals BGM stem..." if resolved_bgm else "Preparing clean audio track...",
        )

    transcription = stt["transcription"]

    await _notify("intent", 60, "Analyzing intent and generating response script...")
    t_intent = time.perf_counter()
    intent_data = await analyze_intent_and_script(transcription)
    timings_ms["intent_ms"] = round((time.perf_counter() - t_intent) * 1000, 1)

    selected_voice_id = (voice_id or "").strip()
    if not selected_voice_id:
        profiles = list_voice_profiles()
        if not profiles:
            raise FileNotFoundError("No cloned voice profiles found in ai-engine/voices/. Upload one via /clone-voice first.")
        selected_voice_id = profiles[0]["voice_id"]

    await _notify("cloning", 80, f"Synthesizing 48kHz cloned voice ({selected_voice_id})...")
    t_tts = time.perf_counter()
    tts_result = await run_tts_pipeline(
        text=intent_data["response_script"],
        voice_id=selected_voice_id,
        model=model,
        style_prompt=intent_data.get("style_prompt", ""),
        tone=intent_data.get("tone", ""),
        pacing=intent_data.get("pacing", ""),
        bgm_path=resolved_bgm,
        bgm_volume=bgm_volume,
        api_key_override=api_key_override,
    )
    timings_ms["tts_ms"] = round((time.perf_counter() - t_tts) * 1000, 1)
    timings_ms["total_ms"] = round((time.perf_counter() - t_total) * 1000, 1)
    logger.info("[timing] process_voice_pipeline timings_ms=%s", timings_ms)

    result = {
        "audio_url": tts_result["wav_url"],
        "transcription": transcription,
        "intent": intent_data["intent"],
        "voice_id": selected_voice_id,
        "response_script": intent_data["response_script"],
        "language": stt["language"],
        "language_probability": stt["language_probability"],
        "llm_backend": intent_data.get("llm_backend"),
        "tts_backend": tts_result["backend_used"],
        "sample_rate": tts_result["sample_rate"],
        "duration_sec": tts_result["duration_sec"],
        "timings_ms": timings_ms,
    }
    await _notify("done", 100, "48kHz voice output ready.")
    return result
