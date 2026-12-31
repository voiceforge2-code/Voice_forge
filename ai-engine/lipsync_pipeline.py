"""Modular AI Lip-Sync & Quality Post-Processing pipeline for Voice & Dub Forge.

Supports:
  1. Lip-Sync AI Core:
     - Wav2Lip (primary, fast & reliable on Colab T4 GPU) via WAV2LIP_DIR + WAV2LIP_CHECKPOINT
     - LivePortrait (natural facial expressions) via LIVEPORTRAIT_DIR
     - SadTalker (expressive talking portrait) via SADTALKER_DIR
     - Graceful FFmpeg audio-video mux fallback when GPU checkpoints are not installed locally
  2. Quality Post-Processing:
     - Real-ESRGAN (video upscaling + face enhance) via REALESRGAN_DIR
     - CodeFormer (high-fidelity face & lip restoration) via CODEFORMER_DIR
     - Lightweight FFmpeg unsharp sharpening fallback
  3. High-Bitrate Upload-Ready MP4 Re-encoding:
     - Auto-uses NVIDIA GPU h264_nvenc on Colab T4 when available, else libx264 (-preset veryfast, CRF 18)
     - 48kHz AAC 192k + yuv420p + faststart
"""

from __future__ import annotations

import asyncio
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Awaitable, Callable

from config import DEVICE, MODELS_DIR, TARGET_SAMPLE_RATE
from export_pipeline import _find_ffmpeg

ProgressHook = Callable[[str, int, str], Awaitable[None]]
_NVENC_AVAILABLE: bool | None = None


def _has_nvenc(ffmpeg_bin: str) -> bool:
    """Detect once whether NVIDIA h264_nvenc hardware encoder is usable on this host."""
    global _NVENC_AVAILABLE
    if _NVENC_AVAILABLE is not None:
        return _NVENC_AVAILABLE
    if DEVICE != "cuda":
        _NVENC_AVAILABLE = False
        return False
    try:
        proc = subprocess.run([ffmpeg_bin, "-hide_banner", "-encoders"], capture_output=True, text=True, check=False)
        _NVENC_AVAILABLE = "h264_nvenc" in (proc.stdout or "")
    except Exception:
        _NVENC_AVAILABLE = False
    return _NVENC_AVAILABLE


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


def _resolve_liveportrait_dir() -> Path | None:
    d = Path(os.getenv("LIVEPORTRAIT_DIR", str(MODELS_DIR / "LivePortrait")))
    return d if (d / "inference.py").exists() else None


def _resolve_sadtalker_dir() -> Path | None:
    d = Path(os.getenv("SADTALKER_DIR", str(MODELS_DIR / "SadTalker")))
    return d if (d / "inference.py").exists() else None


def _resolve_realesrgan_script() -> Path | None:
    d = Path(os.getenv("REALESRGAN_DIR", str(MODELS_DIR / "Real-ESRGAN")))
    for name in ("inference_realesrgan_video.py", "inference_realesrgan.py"):
        if (d / name).exists():
            return d / name
    return None


def _resolve_codeformer_script() -> Path | None:
    d = Path(os.getenv("CODEFORMER_DIR", str(MODELS_DIR / "CodeFormer")))
    script = d / "inference_codeformer.py"
    return script if script.exists() else None


def get_lipsync_status() -> dict[str, Any]:
    """Fast, read-only availability check for GET /health (zero model loading)."""
    w2l_dir, w2l_ckpt = _resolve_wav2lip_paths()
    lp_dir = _resolve_liveportrait_dir()
    sadtalker_dir = _resolve_sadtalker_dir()
    realesrgan_script = _resolve_realesrgan_script()
    codeformer_script = _resolve_codeformer_script()

    upscaler = "ffmpeg-sharpen"
    if realesrgan_script:
        upscaler = "realesrgan"
    elif codeformer_script:
        upscaler = "codeformer"

    return {
        "device": DEVICE,
        "wav2lip_ready": bool(w2l_dir and w2l_ckpt),
        "wav2lip_checkpoint": str(w2l_ckpt) if w2l_ckpt else None,
        "liveportrait_ready": bool(lp_dir),
        "sadtalker_ready": bool(sadtalker_dir),
        "upscaler": upscaler,
        "realesrgan_ready": bool(realesrgan_script),
        "codeformer_ready": bool(codeformer_script),
    }


def _reencode_high_bitrate_mp4(
    input_video: Path,
    audio_path: Path | None,
    output_mp4: Path,
    apply_sharpen: bool = True,
) -> str:
    """Encode final upload-ready high-bitrate H.264 MP4 (NVENC on CUDA GPU, else veryfast libx264)."""
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg is required for lip-sync video rendering and MP4 encoding.")

    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    use_nvenc = _has_nvenc(ffmpeg_bin)

    def _build_cmd(hw_nvenc: bool) -> list[str]:
        cmd: list[str] = [ffmpeg_bin, "-y", "-i", str(input_video)]
        if audio_path is not None:
            cmd.extend(["-i", str(audio_path), "-map", "0:v:0", "-map", "1:a:0"])
        else:
            cmd.extend(["-map", "0:v:0", "-map", "0:a?"])

        if apply_sharpen:
            cmd.extend(["-vf", "unsharp=5:5:0.75:3:3:0.35"])

        if hw_nvenc:
            cmd.extend(["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "19"])
        else:
            cmd.extend(["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"])

        cmd.extend([
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-ar", str(TARGET_SAMPLE_RATE),
            "-movflags", "+faststart",
            "-shortest",
            str(output_mp4),
        ])
        return cmd

    proc = subprocess.run(_build_cmd(use_nvenc), capture_output=True, text=True, check=False)
    if proc.returncode != 0 and use_nvenc:
        # Automatic fallback to CPU libx264 if NVENC driver is unavailable in container
        proc = subprocess.run(_build_cmd(False), capture_output=True, text=True, check=False)
        use_nvenc = False

    if proc.returncode != 0 or not output_mp4.exists():
        raise RuntimeError(f"High-bitrate MP4 re-encoding failed: {proc.stderr.strip()[-400:]}")
    return "h264_nvenc" if use_nvenc else "libx264-veryfast"


def _run_subprocess(cmd: list[str], cwd: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, check=False)


async def run_lipsync_pipeline(
    video_path: Path,
    audio_path: Path,
    output_mp4: Path,
    engine: str = "wav2lip",
    upscale: str = "auto",
    enhance_face: bool = True,
    resize_factor: int = 2,
    on_progress: ProgressHook | None = None,
) -> dict[str, Any]:
    """Run Lip-Sync inference -> Real-ESRGAN / CodeFormer / FFmpeg quality pass -> high-bitrate MP4."""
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
        # 1. Lip-Sync Inference (non-blocking thread so WS progress stays live)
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
                proc = await asyncio.to_thread(_run_subprocess, cmd, w2l_dir)
                if proc.returncode == 0 and raw_synced.exists():
                    engine_used = "wav2lip"
                    needs_audio_mux = False
                else:
                    note = f"Wav2Lip exited with {proc.returncode}; fell back to clean FFmpeg audio-video sync."
            else:
                note = (
                    "Wav2Lip checkpoint not installed on this host yet (run Colab T4 Cell 4b "
                    "or set WAV2LIP_DIR & WAV2LIP_CHECKPOINT); delivered high-bitrate synced MP4 fallback."
                )
        elif req_engine == "liveportrait":
            lp_dir = _resolve_liveportrait_dir()
            if lp_dir:
                await _notify("lipsync", 25, f"Running LivePortrait natural expression sync on {DEVICE}...")
                out_dir = output_mp4.parent / f"lp_{output_mp4.stem}"
                out_dir.mkdir(parents=True, exist_ok=True)
                cmd = [
                    sys.executable,
                    str(lp_dir / "inference.py"),
                    "-s", str(video_path),
                    "-d", str(audio_path),
                    "-o", str(out_dir),
                ]
                proc = await asyncio.to_thread(_run_subprocess, cmd, lp_dir)
                generated = sorted(out_dir.glob("*.mp4"))
                if proc.returncode == 0 and generated:
                    raw_synced.write_bytes(generated[-1].read_bytes())
                    engine_used = "liveportrait"
                    needs_audio_mux = False
                else:
                    note = "LivePortrait inference failed; fell back to clean FFmpeg audio-video sync."
            else:
                note = "LivePortrait not installed on this host (set LIVEPORTRAIT_DIR); delivered synced MP4 fallback."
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
                proc = await asyncio.to_thread(_run_subprocess, cmd, st_dir)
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

        # 2. Quality Post-Processing (Real-ESRGAN / CodeFormer / FFmpeg unsharp)
        postprocess_used = "none"
        upscale_mode = (upscale or "auto").strip().lower()
        realesrgan_script = _resolve_realesrgan_script()
        codeformer_script = _resolve_codeformer_script()

        if enhance_face and upscale_mode != "none" and not needs_audio_mux:
            if upscale_mode in ("auto", "realesrgan") and realesrgan_script is not None:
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
                proc = await asyncio.to_thread(_run_subprocess, cmd, realesrgan_script.parent)
                enhanced_files = sorted(up_dir.glob("*.mp4"))
                if proc.returncode == 0 and enhanced_files:
                    upscaled_mp4.write_bytes(enhanced_files[-1].read_bytes())
                    stage_input = upscaled_mp4
                    postprocess_used = "realesrgan"
            elif upscale_mode in ("auto", "codeformer") and codeformer_script is not None:
                await _notify("lipsync", 65, "Restoring face & lip details with CodeFormer...")
                cf_dir = output_mp4.parent / f"cf_{output_mp4.stem}"
                cf_dir.mkdir(parents=True, exist_ok=True)
                cmd = [
                    sys.executable,
                    str(codeformer_script),
                    "-w", "0.7",
                    "--input_path", str(stage_input),
                    "--output_path", str(cf_dir),
                    "--bg_upsampler", "realesrgan",
                ]
                proc = await asyncio.to_thread(_run_subprocess, cmd, codeformer_script.parent)
                enhanced_files = sorted(cf_dir.rglob("*.mp4"))
                if proc.returncode == 0 and enhanced_files:
                    upscaled_mp4.write_bytes(enhanced_files[-1].read_bytes())
                    stage_input = upscaled_mp4
                    postprocess_used = "codeformer"

        # 3. High-Bitrate Upload-Ready MP4 Re-encoding (NVENC on GPU / veryfast libx264 on CPU)
        await _notify("exporting", 85, "Encoding high-bitrate MP4 (H.264 + 48kHz AAC)...")
        apply_ff_sharpen = enhance_face and upscale_mode != "none" and postprocess_used == "none"
        if apply_ff_sharpen:
            postprocess_used = "ffmpeg-unsharp"

        encoder_used = await asyncio.to_thread(
            _reencode_high_bitrate_mp4,
            stage_input,
            audio_path if needs_audio_mux else None,
            output_mp4,
            apply_ff_sharpen,
        )

        return {
            "output_path": str(output_mp4),
            "engine_used": engine_used,
            "postprocess_used": postprocess_used,
            "encoder_used": encoder_used,
            "device": DEVICE,
            "sample_rate": TARGET_SAMPLE_RATE,
            "note": note,
        }
    finally:
        raw_synced.unlink(missing_ok=True)
        upscaled_mp4.unlink(missing_ok=True)
