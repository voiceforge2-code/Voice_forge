"""Prompt formatting, speaker profile extraction, TTS backends, and 48kHz audio pipeline."""

from __future__ import annotations

import asyncio
import base64
import importlib.util
import io
import json
import os
import re
import tempfile
import time
import uuid
import wave
from pathlib import Path
from typing import Any, AsyncIterator, Callable

import httpx
import numpy as np
import torch
import torchaudio

from config import (
    DEVICE,
    MAX_CLONE_SECONDS,
    MIN_CLONE_SECONDS,
    MODEL_REGISTRY,
    OUTPUTS_DIR,
    SILENCE_THRESHOLD_DB,
    TARGET_PEAK_DBFS,
    TARGET_SAMPLE_RATE,
    VOICES_DIR,
    XTTS_MODEL_NAME,
    get_api_key,
    resolve_backend,
)

# Optional pluggable local TTS hook: fn(formatted_prompt, voice_profile) -> (audio_np, sample_rate)
LocalTTSHook = Callable[[dict[str, Any], dict[str, Any]], tuple[np.ndarray, int]]
_CUSTOM_LOCAL_TTS: LocalTTSHook | None = None
_XTTS_MODEL: Any = None

_XTTS_LANG_MAP: dict[str, str] = {
    "english": "en",
    "en": "en",
    "hindi": "hi",
    "hi": "hi",
    "japanese": "ja",
    "ja": "ja",
    "korean": "ko",
    "ko": "ko",
    "spanish": "es",
    "es": "es",
    "french": "fr",
    "fr": "fr",
    "german": "de",
    "de": "de",
    "italian": "it",
    "it": "it",
    "portuguese": "pt",
    "pt": "pt",
    "russian": "ru",
    "ru": "ru",
    "arabic": "ar",
    "ar": "ar",
    "turkish": "tr",
    "tr": "tr",
    "chinese": "zh-cn",
    "mandarin": "zh-cn",
    "zh": "zh-cn",
    "zh-cn": "zh-cn",
    "dutch": "nl",
    "nl": "nl",
    "polish": "pl",
    "pl": "pl",
    "czech": "cs",
    "cs": "cs",
    "hungarian": "hu",
    "hu": "hu",
}


def resolve_xtts_language(language: str) -> str:
    """Map full language names or ISO codes to Coqui XTTS v2 language codes."""
    raw = (language or "en").strip().lower()
    if raw in _XTTS_LANG_MAP:
        return _XTTS_LANG_MAP[raw]
    prefix = raw.split("-", 1)[0].split("_", 1)[0]
    if prefix in _XTTS_LANG_MAP:
        return _XTTS_LANG_MAP[prefix]
    return "en"


def get_xtts_status() -> dict[str, Any]:
    """Fast read-only status of Coqui XTTS v2 for GET /health (zero model loading)."""
    installed = importlib.util.find_spec("TTS") is not None
    return {
        "installed": installed,
        "loaded": _XTTS_MODEL is not None,
        "model_name": XTTS_MODEL_NAME,
        "device": DEVICE,
        "active_backend": "xtts_v2" if installed else "local-fallback",
        "fallback_active": not installed,
        "supported_languages": sorted(set(_XTTS_LANG_MAP.values())),
    }


def register_local_tts_backend(fn: LocalTTSHook) -> None:
    """Register a custom local CPU TTS engine (e.g. Piper, Coqui, ONNX) as the fallback."""
    global _CUSTOM_LOCAL_TTS
    _CUSTOM_LOCAL_TTS = fn


# ---------------------------------------------------------------------------
# 1. Prompt & Whisper Script Formatting
# ---------------------------------------------------------------------------

_WHISPER_TAG_RE = re.compile(r"\[(?:music|applause|laughter|silence|noise|inaudible)\]", re.IGNORECASE)
_MULTI_SPACE_RE = re.compile(r"\s+")
_SPACE_BEFORE_PUNCT_RE = re.compile(r"\s+([,.!?;:])")


def clean_whisper_segments(segments: list[dict[str, Any] | str]) -> str:
    """Clean and merge Whisper dialogue segments into a crisp, readable script."""
    cleaned_parts: list[str] = []
    for seg in segments:
        raw = seg.get("text", "") if isinstance(seg, dict) else str(seg)
        text = _WHISPER_TAG_RE.sub("", raw)
        text = _MULTI_SPACE_RE.sub(" ", text).strip()
        text = _SPACE_BEFORE_PUNCT_RE.sub(r"\1", text)
        if text:
            cleaned_parts.append(text)
    merged = " ".join(cleaned_parts)
    merged = _MULTI_SPACE_RE.sub(" ", merged).strip()
    return merged


def format_tts_prompt(
    text: str | list[dict[str, Any] | str],
    reference_transcript: str = "",
    style_prompt: str = "",
    tone: str = "",
    pacing: str = "",
    pauses: str = "",
) -> dict[str, Any]:
    """Build a structured zero-shot cloning prompt with reference transcript and style guidance."""
    if isinstance(text, list):
        clean_text = clean_whisper_segments(text)
    else:
        clean_text = clean_whisper_segments([text])

    clean_ref = clean_whisper_segments([reference_transcript]) if reference_transcript else ""

    guidance_parts: list[str] = []
    if style_prompt.strip():
        guidance_parts.append(f"Style: {style_prompt.strip()}")
    if tone.strip():
        guidance_parts.append(f"Tone: {tone.strip()}")
    if pacing.strip():
        guidance_parts.append(f"Pacing: {pacing.strip()}")
    if pauses.strip():
        guidance_parts.append(f"Pauses: {pauses.strip()}")

    guidance_block = " | ".join(guidance_parts) if guidance_parts else "Style: Natural, clear studio delivery"

    prompt_lines = [f"[{guidance_block}]"]
    if clean_ref:
        prompt_lines.append(f"[Reference Transcript]: {clean_ref}")
    prompt_lines.append(f"[Target Dialogue]: {clean_text}")

    return {
        "target_text": clean_text,
        "reference_transcript": clean_ref,
        "style_guidance": guidance_block,
        "tone": tone.strip(),
        "pacing": pacing.strip(),
        "pauses": pauses.strip(),
        "formatted_prompt": "\n".join(prompt_lines),
    }


# ---------------------------------------------------------------------------
# 2. WAV I/O, Speaker Embedding & Audio Output Pipeline
# ---------------------------------------------------------------------------

def read_wav_bytes(wav_bytes: bytes) -> tuple[np.ndarray, int]:
    """Decode PCM WAV bytes into a mono float32 numpy array in [-1, 1] and sample rate."""
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sr = wf.getframerate()
        frames = wf.readframes(wf.getnframes())

    if sampwidth == 2:
        data = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    elif sampwidth == 4:
        data = np.frombuffer(frames, dtype=np.int32).astype(np.float32) / 2147483648.0
    elif sampwidth == 1:
        data = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sampwidth} bytes")

    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    return data, sr


def read_wav_file(path: Path) -> tuple[np.ndarray, int]:
    return read_wav_bytes(path.read_bytes())


def encode_wav_bytes(audio: np.ndarray, sr: int = TARGET_SAMPLE_RATE) -> bytes:
    """Encode a mono float32 array to 16-bit PCM WAV bytes."""
    clipped = np.clip(audio, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


def save_wav_48khz(audio: np.ndarray, out_path: Path, sr: int = TARGET_SAMPLE_RATE) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(encode_wav_bytes(audio, sr))
    return out_path


def resample_audio(audio: np.ndarray, orig_sr: int, target_sr: int = TARGET_SAMPLE_RATE) -> np.ndarray:
    if orig_sr == target_sr or audio.size == 0:
        return audio.astype(np.float32)
    tensor = torch.from_numpy(audio.astype(np.float32)).unsqueeze(0)
    resampled = torchaudio.functional.resample(tensor, orig_sr, target_sr)
    return resampled.squeeze(0).numpy()


def trim_silence(
    audio: np.ndarray,
    sr: int,
    threshold_db: float = SILENCE_THRESHOLD_DB,
    pad_ms: int = 40,
) -> np.ndarray:
    """Trim leading and trailing silence below threshold_db while keeping brief padding."""
    if audio.size == 0:
        return audio
    threshold_amp = 10.0 ** (threshold_db / 20.0)
    active = np.where(np.abs(audio) > threshold_amp)[0]
    if active.size == 0:
        return audio
    pad = int(sr * pad_ms / 1000.0)
    start = max(0, int(active[0]) - pad)
    end = min(audio.size, int(active[-1]) + pad + 1)
    return audio[start:end]


def normalize_audio(audio: np.ndarray, target_peak_dbfs: float = TARGET_PEAK_DBFS) -> np.ndarray:
    """Peak-normalize audio to target_peak_dbfs."""
    if audio.size == 0:
        return audio
    peak = float(np.max(np.abs(audio)))
    if peak < 1e-6:
        return audio
    target_amp = 10.0 ** (target_peak_dbfs / 20.0)
    return (audio * (target_amp / peak)).astype(np.float32)


def mix_with_bgm(
    voice: np.ndarray,
    bgm_path: Path,
    target_sr: int = TARGET_SAMPLE_RATE,
    bgm_volume: float = 0.25,
) -> np.ndarray:
    """Mix synthesized voice with a Demucs no_vocals.wav BGM stem at 48kHz."""
    if not bgm_path.exists():
        raise FileNotFoundError(f"BGM stem not found: {bgm_path}")
    bgm, bgm_sr = read_wav_file(bgm_path)
    bgm_48k = resample_audio(bgm, bgm_sr, target_sr)
    if bgm_48k.size == 0:
        return voice

    if bgm_48k.size < voice.size:
        repeats = int(np.ceil(voice.size / bgm_48k.size))
        bgm_48k = np.tile(bgm_48k, repeats)
    bgm_48k = bgm_48k[: voice.size]

    # Smooth 150ms fade-out on BGM tail
    fade_len = min(int(target_sr * 0.15), bgm_48k.size)
    if fade_len > 0:
        bgm_48k = bgm_48k.copy()
        bgm_48k[-fade_len:] *= np.linspace(1.0, 0.0, fade_len, dtype=np.float32)

    mixed = voice + (bgm_48k * float(np.clip(bgm_volume, 0.0, 1.0)))
    return normalize_audio(mixed, TARGET_PEAK_DBFS)


def _estimate_pitch_hz(audio: np.ndarray, sr: int) -> float:
    """Estimate fundamental pitch (F0) via autocorrelation for speaker profile metadata."""
    window = audio[: min(len(audio), sr * 2)]
    if window.size < int(sr * 0.1):
        return 145.0
    window = window - np.mean(window)
    corr = np.correlate(window, window, mode="full")[len(window) - 1 :]
    min_lag = max(1, int(sr / 320))  # 320 Hz max
    max_lag = min(len(corr) - 1, int(sr / 75))  # 75 Hz min
    if max_lag <= min_lag:
        return 145.0
    best_lag = int(np.argmax(corr[min_lag:max_lag]) + min_lag)
    return round(float(sr / best_lag), 2)


def extract_speaker_profile(
    wav_bytes: bytes,
    voice_name: str,
    reference_transcript: str = "",
) -> dict[str, Any]:
    """Validate 5-15s reference WAV, compute speaker embedding/profile, and persist to disk."""
    audio, sr = read_wav_bytes(wav_bytes)
    duration = float(len(audio) / sr)
    if duration < MIN_CLONE_SECONDS or duration > MAX_CLONE_SECONDS:
        raise ValueError(
            f"Reference WAV must be between {MIN_CLONE_SECONDS:.0f}s and {MAX_CLONE_SECONDS:.0f}s "
            f"(got {duration:.2f}s)."
        )

    audio_48k = normalize_audio(trim_silence(resample_audio(audio, sr, TARGET_SAMPLE_RATE), TARGET_SAMPLE_RATE))
    rms = float(np.sqrt(np.mean(np.square(audio_48k)))) if audio_48k.size else 0.0
    f0_hz = _estimate_pitch_hz(audio_48k, TARGET_SAMPLE_RATE)

    voice_id = f"vf_{uuid.uuid4().hex[:10]}"
    voice_dir = VOICES_DIR / voice_id
    voice_dir.mkdir(parents=True, exist_ok=True)

    ref_wav_path = voice_dir / "reference.wav"
    save_wav_48khz(audio_48k, ref_wav_path, TARGET_SAMPLE_RATE)

    profile = {
        "voice_id": voice_id,
        "name": voice_name.strip() or voice_id,
        "duration_sec": round(duration, 2),
        "sample_rate": TARGET_SAMPLE_RATE,
        "reference_transcript": clean_whisper_segments([reference_transcript]) if reference_transcript else "",
        "reference_wav": str(ref_wav_path),
        "embedding": {
            "f0_hz": f0_hz,
            "rms_energy": round(rms, 5),
            "spectral_brightness": round(float(np.mean(np.abs(np.diff(audio_48k)))), 5),
        },
    }
    (voice_dir / "profile.json").write_text(json.dumps(profile, indent=2), encoding="utf-8")
    return profile


def list_voice_profiles() -> list[dict[str, Any]]:
    profiles: list[dict[str, Any]] = []
    if not VOICES_DIR.exists():
        return profiles
    for profile_file in sorted(VOICES_DIR.glob("*/profile.json")):
        try:
            profiles.append(json.loads(profile_file.read_text(encoding="utf-8")))
        except Exception:
            continue
    return profiles


def load_voice_profile(voice_id: str) -> dict[str, Any]:
    profile_file = VOICES_DIR / voice_id / "profile.json"
    if not profile_file.exists():
        raise FileNotFoundError(f"Voice profile not found: {voice_id}")
    return json.loads(profile_file.read_text(encoding="utf-8"))


# ---------------------------------------------------------------------------
# 3. Pluggable TTS Backends (Gemini 3.8 TTS, Qwen3-TTS 1.7B, Local CPU)
# ---------------------------------------------------------------------------

def _synthesize_local_cpu(formatted: dict[str, Any], voice_profile: dict[str, Any]) -> tuple[np.ndarray, int]:
    """Pluggable local CPU fallback producing pitch-matched speech-cadence audio."""
    if _CUSTOM_LOCAL_TTS is not None:
        return _CUSTOM_LOCAL_TTS(formatted, voice_profile)

    text = formatted["target_text"]
    f0 = float(voice_profile.get("embedding", {}).get("f0_hz", 145.0))
    sr = TARGET_SAMPLE_RATE

    # Pace adjustment from style/pacing guidance
    pacing_lower = formatted.get("pacing", "").lower()
    rate_mult = 0.85 if "fast" in pacing_lower else (1.2 if "slow" in pacing_lower else 1.0)

    words = [w for w in text.split(" ") if w]
    if not words:
        words = ["hello"]

    segments: list[np.ndarray] = []
    for idx, word in enumerate(words):
        syllable_dur = max(0.14, min(0.45, 0.055 * len(word))) * rate_mult
        n = int(sr * syllable_dur)
        t = np.linspace(0, syllable_dur, n, endpoint=False, dtype=np.float32)

        # Gentle intonation contour across the sentence
        pitch_shift = 1.0 + 0.06 * np.sin(2 * np.pi * (idx / max(1, len(words))))
        freq = f0 * pitch_shift
        wave_sig = (
            0.55 * np.sin(2 * np.pi * freq * t)
            + 0.25 * np.sin(2 * np.pi * (freq * 2.0) * t)
            + 0.12 * np.sin(2 * np.pi * (freq * 3.0) * t)
        )
        env = np.sin(np.pi * np.linspace(0, 1, n, dtype=np.float32)) ** 0.6
        segments.append((wave_sig * env * 0.4).astype(np.float32))

        pause_sec = 0.22 if word.endswith((".", "!", "?")) else (0.12 if word.endswith(",") else 0.05)
        segments.append(np.zeros(int(sr * pause_sec * rate_mult), dtype=np.float32))

    return np.concatenate(segments), sr


async def _synthesize_gemini_cloud(
    formatted: dict[str, Any],
    voice_profile: dict[str, Any],
    api_key: str,
) -> tuple[np.ndarray, int]:
    spec = MODEL_REGISTRY["gemini"]
    url = f"{spec.endpoint.format(model=spec.id)}?key={api_key}"
    ref_b64 = base64.b64encode(Path(voice_profile["reference_wav"]).read_bytes()).decode("ascii")

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": formatted["formatted_prompt"]},
                    {"inlineData": {"mimeType": "audio/wav", "data": ref_b64}},
                ],
            }
        ],
        "generationConfig": {"responseModalities": ["AUDIO"]},
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()

    parts = data["candidates"][0]["content"]["parts"]
    for part in parts:
        inline = part.get("inlineData") or {}
        if inline.get("data"):
            raw = base64.b64decode(inline["data"])
            return read_wav_bytes(raw)
    raise RuntimeError("Gemini TTS response did not contain inline audio data.")


async def _synthesize_qwen3_cloud(
    formatted: dict[str, Any],
    voice_profile: dict[str, Any],
    api_key: str,
) -> tuple[np.ndarray, int]:
    spec = MODEL_REGISTRY["qwen3"]
    ref_b64 = base64.b64encode(Path(voice_profile["reference_wav"]).read_bytes()).decode("ascii")
    payload = {
        "model": spec.id,
        "input": {
            "text": formatted["target_text"],
            "reference_audio_base64": ref_b64,
            "reference_text": formatted["reference_transcript"] or voice_profile.get("reference_transcript", ""),
            "style_prompt": formatted["style_guidance"],
        },
        "parameters": {"sample_rate": TARGET_SAMPLE_RATE, "format": "wav"},
    }
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(spec.endpoint or "", json=payload, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    audio_b64 = data.get("output", {}).get("audio_base64")
    if not audio_b64:
        raise RuntimeError("Qwen3-TTS response did not contain output.audio_base64.")
    return read_wav_bytes(base64.b64decode(audio_b64))


def _synthesize_xtts_v2_sync(
    formatted: dict[str, Any],
    voice_profile: dict[str, Any],
    language: str = "en",
) -> tuple[np.ndarray, int]:
    """Lazy-load Coqui XTTS v2 and clone the reference speaker WAV across 17 languages."""
    global _XTTS_MODEL
    if importlib.util.find_spec("TTS") is None:
        raise ImportError("Package 'coqui-tts' (TTS) is not installed.")

    os.environ.setdefault("COQUI_TOS_AGREED", "1")
    os.environ.setdefault("TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD", "1")
    if _XTTS_MODEL is None:
        from TTS.api import TTS  # type: ignore[import-not-found]

        _XTTS_MODEL = TTS(XTTS_MODEL_NAME).to(DEVICE)

    lang_code = resolve_xtts_language(language)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            tmp_path = Path(tf.name)
        _XTTS_MODEL.tts_to_file(
            text=formatted["target_text"],
            speaker_wav=str(voice_profile["reference_wav"]),
            language=lang_code,
            file_path=str(tmp_path),
        )
        return read_wav_file(tmp_path)
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)


async def run_tts_pipeline(
    text: str,
    voice_id: str,
    model: str = "auto",
    style_prompt: str = "",
    tone: str = "",
    pacing: str = "",
    pauses: str = "",
    bgm_path: str | None = None,
    bgm_volume: float = 0.25,
    api_key_override: str | None = None,
    language: str = "en",
) -> dict[str, Any]:
    """Full pipeline: prompt formatting -> TTS synthesis -> 48kHz WAV normalization/trim/BGM mix."""
    voice_profile = load_voice_profile(voice_id)
    formatted = format_tts_prompt(
        text=text,
        reference_transcript=voice_profile.get("reference_transcript", ""),
        style_prompt=style_prompt,
        tone=tone,
        pacing=pacing,
        pauses=pauses,
    )

    backend = resolve_backend(model, api_key_override)
    used_backend = backend
    fallback_reason: str | None = None

    if backend == "xtts_v2":
        try:
            raw_audio, raw_sr = await asyncio.to_thread(
                _synthesize_xtts_v2_sync,
                formatted,
                voice_profile,
                language,
            )
        except Exception as exc:
            used_backend = "local"
            fallback_reason = (
                f"Coqui XTTS v2 unavailable ({exc}); install coqui-tts on Colab T4 GPU — used local CPU fallback."
            )
            raw_audio, raw_sr = _synthesize_local_cpu(formatted, voice_profile)
    elif backend == "gemini":
        key = get_api_key("gemini", api_key_override)
        if not key:
            raise PermissionError("GEMINI_API_KEY is required for the Gemini 3.8 TTS backend.")
        try:
            raw_audio, raw_sr = await _synthesize_gemini_cloud(formatted, voice_profile, key)
        except Exception as exc:
            used_backend = "local"
            fallback_reason = f"Gemini cloud call failed ({exc}); used local CPU fallback."
            raw_audio, raw_sr = _synthesize_local_cpu(formatted, voice_profile)
    elif backend == "qwen3":
        key = get_api_key("qwen3", api_key_override)
        if not key:
            raise PermissionError("QWEN_TTS_API_KEY or DASHSCOPE_API_KEY is required for Qwen3-TTS.")
        try:
            raw_audio, raw_sr = await _synthesize_qwen3_cloud(formatted, voice_profile, key)
        except Exception as exc:
            used_backend = "local"
            fallback_reason = f"Qwen3 cloud call failed ({exc}); used local CPU fallback."
            raw_audio, raw_sr = _synthesize_local_cpu(formatted, voice_profile)
    else:
        raw_audio, raw_sr = _synthesize_local_cpu(formatted, voice_profile)

    # Audio output pipeline: resample -> trim silence -> normalize 48kHz -> optional Demucs BGM mix
    audio_48k = resample_audio(raw_audio, raw_sr, TARGET_SAMPLE_RATE)
    audio_48k = trim_silence(audio_48k, TARGET_SAMPLE_RATE, SILENCE_THRESHOLD_DB)
    audio_48k = normalize_audio(audio_48k, TARGET_PEAK_DBFS)

    if bgm_path:
        audio_48k = mix_with_bgm(audio_48k, Path(bgm_path), TARGET_SAMPLE_RATE, bgm_volume)

    filename = f"synth_{voice_id}_{uuid.uuid4().hex[:8]}.wav"
    out_file = save_wav_48khz(audio_48k, OUTPUTS_DIR / filename, TARGET_SAMPLE_RATE)

    return {
        "filename": filename,
        "wav_url": f"/outputs/{filename}",
        "output_path": str(out_file),
        "sample_rate": TARGET_SAMPLE_RATE,
        "duration_sec": round(float(len(audio_48k) / TARGET_SAMPLE_RATE), 2),
        "backend_used": used_backend,
        "fallback_reason": fallback_reason,
        "formatted_prompt": formatted["formatted_prompt"],
    }


_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?।])\s+")


def split_into_sentences(text: str) -> list[str]:
    """Split a script into clean, speakable sentences for streaming TTS synthesis."""
    cleaned = clean_whisper_segments([text])
    if not cleaned:
        return []
    parts = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned) if s.strip()]
    return parts or [cleaned]


async def stream_sentence_tts(
    text: str,
    voice_id: str,
    model: str = "auto",
    style_prompt: str = "",
    tone: str = "",
    pacing: str = "",
    pauses: str = "",
    api_key_override: str | None = None,
    language: str = "en",
) -> AsyncIterator[dict[str, Any]]:
    """Yield 48kHz WAV output sentence-by-sentence so playback starts immediately."""
    sentences = split_into_sentences(text)
    total = len(sentences)
    for idx, sentence in enumerate(sentences):
        t0 = time.perf_counter()
        clip = await run_tts_pipeline(
            text=sentence,
            voice_id=voice_id,
            model=model,
            style_prompt=style_prompt,
            tone=tone,
            pacing=pacing,
            pauses=pauses,
            api_key_override=api_key_override,
            language=language,
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
        yield {
            "index": idx,
            "total": total,
            "sentence": sentence,
            "wav_url": clip["wav_url"],
            "duration_sec": clip["duration_sec"],
            "backend_used": clip["backend_used"],
            "tts_ms": elapsed_ms,
        }
