"""Prompt-based AI Music Generation (MusicGen / AudioLDM + synth fallback) & Speech Enhancement."""

from __future__ import annotations

import importlib.util
import logging
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any

import numpy as np

from config import DEVICE, TARGET_SAMPLE_RATE
from export_pipeline import _find_ffmpeg
from tts_pipeline import normalize_audio, resample_audio, save_wav_48khz

logger = logging.getLogger("voiceforge.ai_engine")

_MUSICGEN_CACHE: tuple[Any, Any] | None = None
_AUDIOLDM2_CACHE: Any = None


def get_audio_ai_status() -> dict[str, Any]:
    """Fast read-only status of Noise Enhancement and Prompt-based Music/Audio models."""
    has_df = importlib.util.find_spec("df") is not None
    has_vf = importlib.util.find_spec("voicefixer") is not None
    has_transformers = importlib.util.find_spec("transformers") is not None
    has_diffusers = importlib.util.find_spec("diffusers") is not None
    ffmpeg_bin = _find_ffmpeg()
    return {
        "noise_cancellation": {
            "deepfilternet_installed": has_df,
            "voicefixer_installed": has_vf,
            "ffmpeg_available": bool(ffmpeg_bin),
            "active_backend": "deepfilternet" if has_df else ("voicefixer" if has_vf else ("ffmpeg-afftdn" if ffmpeg_bin else "demucs-only")),
        },
        "music_generation": {
            "musicgen_available": has_transformers,
            "audioldm2_available": has_diffusers,
            "audioldm_available": has_diffusers,
            "active_backend": (
                "musicgen-small" if has_transformers else ("audioldm2" if has_diffusers else "procedural-synth-fallback")
            ),
        },
        "multi_stem": ["vocals", "drums", "bass", "other", "no_vocals"],
    }


def enhance_speech_sync(input_wav: Path, output_wav: Path, mode: str = "auto") -> dict[str, Any]:
    """Remove background noise (wind, fan, traffic) using DeepFilterNet, VoiceFixer, or FFmpeg afftdn."""
    t0 = time.perf_counter()
    req = (mode or "auto").strip().lower()
    output_wav.parent.mkdir(parents=True, exist_ok=True)

    # 1. DeepFilterNet
    if req in ("auto", "deepfilternet") and importlib.util.find_spec("df") is not None:
        try:
            from df.enhance import enhance, init_df, load_audio, save_audio  # type: ignore[import-not-found]

            model, df_state, _ = init_df()
            audio, _ = load_audio(str(input_wav), sr=df_state.sr())
            enhanced = enhance(model, df_state, audio)
            save_audio(str(output_wav), enhanced, df_state.sr())
            return {
                "backend_used": "deepfilternet",
                "denoise_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as exc:
            logger.warning("DeepFilterNet fallback triggered: %s", exc)

    # 2. VoiceFixer
    if req in ("auto", "voicefixer") and importlib.util.find_spec("voicefixer") is not None:
        try:
            from voicefixer import VoiceFixer  # type: ignore[import-not-found]

            vf = VoiceFixer()
            vf.restore(input=str(input_wav), output=str(output_wav), cuda=(DEVICE == "cuda"), mode=0)
            return {
                "backend_used": "voicefixer",
                "denoise_ms": round((time.perf_counter() - t0) * 1000, 1),
            }
        except Exception as exc:
            logger.warning("VoiceFixer fallback triggered: %s", exc)

    # 3. FFmpeg spectral denoise + speech band-pass + loudness polish
    ffmpeg_bin = _find_ffmpeg()
    if ffmpeg_bin:
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-i",
                str(input_wav),
                "-af",
                "highpass=f=85,lowpass=f=12500,afftdn=nf=-25:tn=1,acompressor=threshold=-18dB:ratio=3:attack=10:release=120",
                "-ar",
                str(TARGET_SAMPLE_RATE),
                "-ac",
                "1",
                str(output_wav),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode == 0 and output_wav.exists():
            return {
                "backend_used": "ffmpeg-afftdn",
                "denoise_ms": round((time.perf_counter() - t0) * 1000, 1),
            }

    shutil.copyfile(input_wav, output_wav)
    return {
        "backend_used": "passthrough",
        "denoise_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


def _procedural_music_fallback(prompt: str, duration_sec: float) -> tuple[np.ndarray, int]:
    """Generate a clean mood-matched 48kHz musical bed when MusicGen/AudioLDM weights are not installed."""
    sr = TARGET_SAMPLE_RATE
    dur = max(2.0, min(30.0, float(duration_sec)))
    n = int(sr * dur)
    t = np.linspace(0.0, dur, n, endpoint=False, dtype=np.float32)
    low = prompt.lower()

    if any(k in low for k in ("sad", "piano", "emotional", "melancholy", "slow")):
        chords = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (261.63, 329.63, 392.0), (196.0, 246.94, 293.66)]
        tempo = 0.5
    elif any(k in low for k in ("action", "epic", "battle", "cinematic", "intense", "drum")):
        chords = [(146.83, 220.0, 293.66), (116.54, 174.61, 233.08), (130.81, 196.0, 261.63), (146.83, 220.0, 349.23)]
        tempo = 1.6
    elif any(k in low for k in ("horror", "suspense", "dark", "thriller", "mystery")):
        chords = [(110.0, 116.54, 164.81), (103.83, 110.0, 155.56)]
        tempo = 0.35
    else:
        chords = [(261.63, 329.63, 392.0, 493.88), (220.0, 261.63, 329.63, 392.0), (174.61, 220.0, 261.63, 329.63), (196.0, 246.94, 293.66, 349.23)]
        tempo = 0.9

    audio = np.zeros(n, dtype=np.float32)
    seg_len = max(1, n // len(chords))
    for idx, chord in enumerate(chords):
        start = idx * seg_len
        end = n if idx == len(chords) - 1 else (idx + 1) * seg_len
        tt = t[start:end] - t[start]
        seg_dur = max(0.1, float(tt[-1] - tt[0]) if tt.size > 1 else 1.0)
        env = np.minimum(1.0, tt / 0.12) * np.exp(-tt * (0.45 if tempo < 0.8 else 0.25))
        pulse = 0.75 + 0.25 * np.sin(2.0 * np.pi * tempo * tt)
        sig = np.zeros_like(tt)
        for f in chord:
            sig += 0.32 * np.sin(2.0 * np.pi * f * tt) + 0.10 * np.sin(2.0 * np.pi * (f * 2.0) * tt)
        fade_out = np.minimum(1.0, np.maximum(0.0, (seg_dur - tt) / 0.08))
        audio[start:end] = (sig * env * pulse * fade_out).astype(np.float32)

    return normalize_audio(audio, -3.0), sr


def generate_music_sync(
    prompt: str,
    output_path: Path,
    duration_sec: float = 10.0,
    backend: str = "auto",
) -> dict[str, Any]:
    """Generate prompt-driven BGM/SFX audio via AudioLDM 2, Meta MusicGen, or mood-synth fallback."""
    global _MUSICGEN_CACHE, _AUDIOLDM2_CACHE
    t0 = time.perf_counter()
    clean_prompt = (prompt or "Ambient cinematic background music").strip()
    dur = max(2.0, min(30.0, float(duration_sec)))
    req = (backend or "auto").strip().lower()

    used_backend = "procedural-synth-fallback"
    note: str | None = None
    audio_np: np.ndarray | None = None
    sr = TARGET_SAMPLE_RATE

    # 1. AudioLDM 2 (cvssp/audioldm2 via diffusers — ideal for SFX & BGM on Colab T4 GPU)
    if req in ("auto", "audioldm2", "audioldm") and importlib.util.find_spec("diffusers") is not None:
        try:
            import torch
            from diffusers import AudioLDM2Pipeline  # type: ignore[import-not-found]

            if _AUDIOLDM2_CACHE is None:
                dtype = torch.float16 if DEVICE == "cuda" else torch.float32
                pipe = AudioLDM2Pipeline.from_pretrained("cvssp/audioldm2", torch_dtype=dtype)
                pipe = pipe.to(DEVICE)
                _AUDIOLDM2_CACHE = pipe
            result = _AUDIOLDM2_CACHE(
                clean_prompt,
                num_inference_steps=20,
                audio_length_in_s=dur,
            )
            raw = np.asarray(result.audios[0], dtype=np.float32)
            audio_np = normalize_audio(resample_audio(raw, 16000, TARGET_SAMPLE_RATE), -2.0)
            used_backend = "cvssp/audioldm2"
        except Exception as exc:
            note = f"AudioLDM 2 unavailable ({exc}); trying fallback."

    # 2. Meta MusicGen (facebook/musicgen-small via transformers)
    if audio_np is None and req in ("auto", "musicgen") and importlib.util.find_spec("transformers") is not None:
        try:
            import torch
            from transformers import AutoProcessor, MusicgenForConditionalGeneration  # type: ignore[import-not-found]

            if _MUSICGEN_CACHE is None:
                processor = AutoProcessor.from_pretrained("facebook/musicgen-small")
                model = MusicgenForConditionalGeneration.from_pretrained("facebook/musicgen-small")
                model.to(DEVICE)
                _MUSICGEN_CACHE = (processor, model)
            processor, model = _MUSICGEN_CACHE
            inputs = processor(text=[clean_prompt], padding=True, return_tensors="pt").to(DEVICE)
            max_tokens = max(100, min(1500, int(dur * 50)))
            with torch.no_grad():
                audio_values = model.generate(**inputs, max_new_tokens=max_tokens)
            raw = audio_values[0, 0].float().cpu().numpy()
            model_sr = int(model.config.audio_encoder.sampling_rate)
            audio_np = normalize_audio(resample_audio(raw, model_sr, TARGET_SAMPLE_RATE), -2.0)
            used_backend = "facebook/musicgen-small"
        except Exception as exc:
            note = f"MusicGen unavailable ({exc}); generated mood-matched 48kHz synth BGM fallback."

    if audio_np is None:
        if note is None and req in ("musicgen", "audioldm2", "audioldm"):
            note = f"Install {'diffusers' if 'ldm' in req else 'transformers'} (on Colab T4 GPU) for {req}; used 48kHz mood-synth fallback."
        audio_np, sr = _procedural_music_fallback(clean_prompt, dur)

    save_wav_48khz(audio_np, output_path, sr)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info("[timing] generate_music (%s, %.1fs) took %.1fms", used_backend, dur, elapsed_ms)
    return {
        "output_path": str(output_path),
        "backend_used": used_backend,
        "duration_sec": round(len(audio_np) / sr, 2),
        "sample_rate": sr,
        "music_ms": elapsed_ms,
        "note": note,
    }
