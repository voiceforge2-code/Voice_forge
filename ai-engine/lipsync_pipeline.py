"""Modular AI Lip-Sync & Quality Post-Processing pipeline for Voice & Dub Forge.

Supports:
  1. Lip-Sync Core:
     - Wav2Lip (primary, recommended for Colab T4 GPU) via WAV2LIP_DIR + WAV2LIP_CHECKPOINT
     - SadTalker (optional expressive face animation) via SADTALKER_DIR
     - Graceful FFmpeg audio-video mux fallback when GPU checkpoints are not installed locally
  2. Quality Post-Processing:
     - Real-ESRGAN / CodeFormer video upscaling when installed (REALESRGAN_DIR / CODEFORMER_DIR)
     - Lightweight FFmpeg unsharp sharpening fallback
  3. High-Bitrate MP4 Re-encoding:
     - H.264 (libx264, CRF 18, yuv420p) + AAC 192k 48kHz + faststart ready for upload
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Awaitable, Callable

from config import BASE_DIR, DEVICE, MODELS_DIR, TARGET_SAMPLE_RATE
from export_pipeline import _find_ffmpeg

ProgressHook = Callable[[str, int, str], Awaitable[None]]


def _resolve_wav2lip_paths() -> tuple[Path | None, Path | None]:
    repo_dir = Path(os.getenv("WAV2LIP_DIR", str(MODELS_DIR / "Wav2Lip")))
    ckpt_env = os.getenv("WAV2LIP_CHECKPOINT", "").strip()
    ckpt_candidates = [
        Path(ckpt_env) if ckpt_env else None,
        repo_dir / "checkpoints" / "wav2lip_gan.pth",
        repo_dir / "checkpoints" / "wav2lip.pth",
        MODELS_DIR / "wav2lip_gan.pth",
    ]
    inference_py = repo_dir / "inference.py"
    ckpt = next((p for p in ckpt_candidates if p is not None and p.exists() and p.is_file()), None)
    return (repo_dir if inference_py.exists() else None), ckpt


def _resolve_sadtalker_dir() -> Path | None:
    d = Path(os.getenv("SADTALKER_DIR", str(MODELS_DIR / "SadTalker")))
    return d if (d / "inference.py").exists() else None


def _resolve_realesrgan_script() -> Path | None:
    d = Path(os.getenv("REALESRGAN_DIR", str(MODELS_DIR / "Real-ESRGAN")))
    for name in ("inference_realesrgan_video.py", "inference_realesrgan.py"):
        if (d / name).exists():
            return d / name
    return None


def get_lipsync_status() -> dict[str, Any]:
    """Fast, read-only availability check for GET /health (zero model loading)."""
    w2l_dir, w2l_ckpt = _resolve_wav2lip_paths()
    sadtalker_dir = _resolve_sadtalker_dir()
    realesrgan_script = _resolve_realesrgan_script()
    return {
        "device": DEVICE,
        "wav2lip_ready": bool(w2l_dir and w2l_ckpt),
        "wav2lip_checkpoint": str(w2l_ckpt) if w2l_ckpt else None,
        "sadtalker_ready": bool(sadtalker_dir),
        "upscaler": "realesrgan" if realesrgan_script else "ffmpeg-sharpen",
        "realesrgan_ready": bool(realesrgan_script),
    }


def _reencode_high_bitrate_mp4(
    input_video: Path,
    audio_path: Path | None,
    output_mp4: Path,
    apply_sharpen: bool = True,
) -> None:
    """Encode final upload-ready high-bitrate H.264 MP4 (CRF 18, 48kHz AAC 192k, faststart)."""
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg is required for lip-sync video rendering and MP4 encoding.")

    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    cmd: list[str] = [ffmpeg_bin, "-y", "-i", str(input_video)]
    if audio_path is not None:
        cmd.extend(["-i", str(audio_path), "-map", "0:v:0", "-map", "1:a:0"])
    else:
        cmd.extend(["-map", "0:v:0", "-map", "0:a?"])

    if apply_sharpen:
        cmd.extend(["-vf", "unsharp=5:5:0.75:3:3:0.35"])

    cmd.extend([
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "192k",
        "-ar", str(TARGET_SAMPLE_RATE),
        "-movflags", "+faststart",
        "-shortest",
        str(output_mp4),
    ])

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not output_mp4.exists():
        raise RuntimeError(f"High-bitrate MP4 re-encoding failed: {proc.stderr.strip()[-400:]}")


async def run_lipsync_pipeline(
    video_path: Path,
    audio_path: Path,
    output_mp4: Path,
    engine: str = "wav2lip",
    upscale: str = "auto",
    enhance_face: bool = True,
    resize_factor: int = 1,
    on_progress: ProgressHook | None = None,
) -> dict[str, Any]:
    """Run Lip-Sync inference -> optional Real-ESRGAN/FFmpeg quality pass -> high-bitrate MP4."""
    async def _notify(stage: str, progress: int, msg: str) -> None:
        if on_progress is not None:
            await on_progress(stage, progress, msg)

    req_engine = (engine or "wav2lip").strip().lower()
    raw_synced = output_mp4.with_name(f"{output_mp4.stem}_raw.mp4")
    upscaled_mp4 = output_mp4.with_name(f"{output_mp4.stem}_up.mp4")

    engine_used = "ffmpeg-audio-mux-fallback"
    note: str | None = None
    needs_audio_mux = True

    try:
        # 1. Lip-Sync Inference
        if req_engine == "wav2lip":
            w2l_dir, w2l_ckpt = _resolve_wav2lip_paths()
            if w2l_dir and w2l_ckpt:
                await _notify("lipsync", 25, f"Running Wav2Lip frame-by-frame lip-sync on {DEVICE}...")
                cmd = [
                    sys.executable,
                    str(w2l_dir / "inference.py"),
                    "--checkpoint_path", str(w2l_ckpt),
                    "--face", str(video_path),
                    "--audio", str(audio_path),
                    "--outfile", str(raw_synced),
                    "--resize_factor", str(max(1, min(4, int(resize_factor)))),
                ]
                proc = subprocess.run(cmd, cwd=str(w2l_dir), capture_output=True, text=True, check=False)
                if proc.returncode == 0 and raw_synced.exists():
                    engine_used = "wav2lip"
                    needs_audio_mux = False
                else:
                    note = f"Wav2Lip exited with {proc.returncode}; fell back to clean FFmpeg audio-video sync."
            else:
                note = (
                    "Wav2Lip checkpoint not installed on this host yet (run the Colab T4 Lip-Sync setup cell "
                    "or set WAV2LIP_DIR & WAV2LIP_CHECKPOINT); delivered high-bitrate synced MP4 fallback."
                )
        elif req_engine == "sadtalker":
            st_dir = _resolve_sadtalker_dir()
            if st_dir:
                await _notify("lipsync", 25, f"Running SadTalker expressive animation on {DEVICE}...")
                result_dir = output_mp4.parent / f"st_{output_mp4.stem}"
                result_dir.mkdir(parents=True, exist_ok=True)
                cmd = [
                    sys.executable,
                    str(st_dir / "inference.py"),
                    "--driven_audio", str(audio_path),
                    "--source_image", str(video_path),
                    "--result_dir", str(result_dir),
                ]
                proc = subprocess.run(cmd, cwd=str(st_dir), capture_output=True, text=True, check=False)
                generated = sorted(result_dir.glob("*.mp4"))
                if proc.returncode == 0 and generated:
                    raw_synced.write_bytes(generated[-1].read_bytes())
                    engine_used = "sadtalker"
                    needs_audio_mux = False
                else:
                    note = "SadTalker inference failed; fell back to clean FFmpeg audio-video sync."
            else:
                note = "SadTalker not installed on this host (set SADTALKER_DIR); delivered synced MP4 fallback."

        stage_input = raw_synced if raw_synced.exists() else video_path

        # 2. Quality Post-Processing (Real-ESRGAN if installed, else FFmpeg unsharp)
        postprocess_used = "none"
        realesrgan_script = _resolve_realesrgan_script()
        want_upscale = (upscale or "auto").strip().lower() in ("auto", "realesrgan")

        if enhance_face and want_upscale and realesrgan_script is not None and not needs_audio_mux:
            await _notify("lipsync", 65, "Enhancing face & lip sharpness with Real-ESRGAN...")
            up_dir = output_mp4.parent / f"up_{output_mp4.stem}"
            up_dir.mkdir(parents=True, exist_ok=True)
            cmd = [
                sys.executable,
                str(realesrgan_script),
                "-i", str(stage_input),
                "-o", str(up_dir),
                "-n", "realesr-animevideov3",
                "--face_enhance",
            ]
            proc = subprocess.run(cmd, cwd=str(realesrgan_script.parent), capture_output=True, text=True, check=False)
            enhanced_files = sorted(up_dir.glob("*.mp4"))
            if proc.returncode == 0 and enhanced_files:
                upscaled_mp4.write_bytes(enhanced_files[-1].read_bytes())
                stage_input = upscaled_mp4
                postprocess_used = "realesrgan"

        # 3. High-Bitrate Upload-Ready MP4 Re-encoding
        await _notify("exporting", 85, "Encoding high-bitrate MP4 (H.264 CRF 18 + 48kHz AAC)...")
        apply_ff_sharpen = enhance_face and postprocess_used == "none"
        if apply_ff_sharpen:
            postprocess_used = "ffmpeg-unsharp"

        _reencode_high_bitrate_mp4(
            input_video=stage_input,
            audio_path=audio_path if needs_audio_mux else None,
            output_mp4=output_mp4,
            apply_sharpen=apply_ff_sharpen,
        )

        return {
            "output_path": str(output_mp4),
            "engine_used": engine_used,
            "postprocess_used": postprocess_used,
            "device": DEVICE,
            "sample_rate": TARGET_SAMPLE_RATE,
            "note": note,
        }
    finally:
        raw_synced.unlink(missing_ok=True)
        upscaled_mp4.unlink(missing_ok=True)
