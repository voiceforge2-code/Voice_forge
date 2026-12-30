"""All-in-one speech recognition, local LLM intent layer, and voice-cloned TTS orchestration."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any, Awaitable, Callable

import httpx
from faster_whisper import WhisperModel

from config import (
    DEVICE,
    LOCAL_LLM_ENDPOINT,
    LOCAL_LLM_MODEL,
    WHISPER_COMPUTE_TYPE,
    WHISPER_MODEL_SIZE,
)
from tts_pipeline import clean_whisper_segments, list_voice_profiles, run_tts_pipeline

LocalLLMHook = Callable[[str], dict[str, str]]
_CUSTOM_LOCAL_LLM: LocalLLMHook | None = None
_WHISPER_MODEL: WhisperModel | None = None


def register_local_llm_backend(fn: LocalLLMHook) -> None:
    """Register a custom local LLM handler: fn(transcription) -> {intent, response_script, style_prompt, tone}."""
    global _CUSTOM_LOCAL_LLM
    _CUSTOM_LOCAL_LLM = fn


def _get_whisper_model() -> WhisperModel:
    global _WHISPER_MODEL
    if _WHISPER_MODEL is None:
        _WHISPER_MODEL = WhisperModel(
            WHISPER_MODEL_SIZE,
            device=DEVICE,
            compute_type=WHISPER_COMPUTE_TYPE,
        )
    return _WHISPER_MODEL


def transcribe_audio_bytes(audio_bytes: bytes, suffix: str = ".wav", language: str | None = None) -> dict[str, Any]:
    """Transcribe uploaded audio with Faster-Whisper and return cleaned text + language info."""
    model = _get_whisper_model()
    with tempfile.NamedTemporaryFile(suffix=suffix or ".wav", delete=False) as tmp:
        tmp.write(audio_bytes)
        tmp_path = Path(tmp.name)

    try:
        segments_iter, info = model.transcribe(str(tmp_path), language=language or None)
        seg_list = [{"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text} for s in segments_iter]
        cleaned = clean_whisper_segments(seg_list)
        return {
            "transcription": cleaned,
            "language": info.language,
            "language_probability": round(float(info.language_probability), 3),
            "segments": seg_list,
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
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Run Whisper STT -> Local LLM Intent -> Voice Cloning TTS -> 48kHz WAV output."""
    async def _notify(stage: str, progress: int, message: str) -> None:
        if on_progress is not None:
            await on_progress(stage, progress, message)

    await _notify("transcribing", 15, "Transcribing speech with Faster-Whisper...")
    suffix = Path(filename).suffix or ".wav"
    stt = transcribe_audio_bytes(audio_bytes, suffix=suffix, language=language)
    transcription = stt["transcription"]

    await _notify(
        "separating",
        40,
        "Preparing Demucs no_vocals BGM stem..." if bgm_path else "Preparing clean audio track...",
    )

    await _notify("intent", 60, "Analyzing intent and generating response script...")
    intent_data = await analyze_intent_and_script(transcription)

    selected_voice_id = (voice_id or "").strip()
    if not selected_voice_id:
        profiles = list_voice_profiles()
        if not profiles:
            raise FileNotFoundError("No cloned voice profiles found in ai-engine/voices/. Upload one via /clone-voice first.")
        selected_voice_id = profiles[0]["voice_id"]

    await _notify("cloning", 80, f"Synthesizing 48kHz cloned voice ({selected_voice_id})...")
    tts_result = await run_tts_pipeline(
        text=intent_data["response_script"],
        voice_id=selected_voice_id,
        model=model,
        style_prompt=intent_data.get("style_prompt", ""),
        tone=intent_data.get("tone", ""),
        pacing=intent_data.get("pacing", ""),
        bgm_path=bgm_path,
        bgm_volume=bgm_volume,
        api_key_override=api_key_override,
    )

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
    }
    await _notify("done", 100, "48kHz voice output ready.")
    return result
