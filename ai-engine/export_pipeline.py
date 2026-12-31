"""Zero-friction FFmpeg export pipeline: merge video + dubbing + BGM stem + SRT subtitles."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from config import DEVICE, TARGET_SAMPLE_RATE

_NVENC_CHECKED: bool | None = None


def has_nvenc_encoder(ffmpeg_bin: str | None = None) -> bool:
    """Detect once whether NVIDIA h264_nvenc is available on CUDA hosts."""
    global _NVENC_CHECKED
    if _NVENC_CHECKED is not None:
        return _NVENC_CHECKED
    if DEVICE != "cuda":
        _NVENC_CHECKED = False
        return False
    bin_path = ffmpeg_bin or _find_ffmpeg()
    if not bin_path:
        _NVENC_CHECKED = False
        return False
    try:
        proc = subprocess.run([bin_path, "-hide_banner", "-encoders"], capture_output=True, text=True, check=False)
        _NVENC_CHECKED = "h264_nvenc" in (proc.stdout or "")
    except Exception:
        _NVENC_CHECKED = False
    return _NVENC_CHECKED


def _find_ffmpeg() -> str | None:
    """Locate ffmpeg on PATH or in common Windows WinGet package locations."""
    found = shutil.which("ffmpeg")
    if found:
        return found
    local_app = os.getenv("LOCALAPPDATA", "")
    if local_app:
        pkg_root = Path(local_app) / "Microsoft" / "WinGet" / "Packages"
        if pkg_root.exists():
            for exe in pkg_root.rglob("ffmpeg.exe"):
                return str(exe)
    return None


def _format_srt_timestamp(seconds: float) -> str:
    """Convert float seconds to standard SRT timestamp HH:MM:SS,mmm."""
    sec = max(0.0, float(seconds))
    total_ms = int(round(sec * 1000))
    ms = total_ms % 1000
    total_sec = total_ms // 1000
    s = total_sec % 60
    total_min = total_sec // 60
    m = total_min % 60
    h = total_min // 60
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def build_srt_content(segments: list[dict[str, Any]]) -> str:
    """Build valid UTF-8 SRT subtitle content from timestamped segments."""
    blocks: list[str] = []
    idx = 1
    for seg in segments:
        text = str(seg.get("text", "")).strip()
        if not text:
            continue
        start = float(seg.get("start", 0.0))
        end = float(seg.get("end", max(start + 1.5, start)))
        if end <= start:
            end = start + 1.0
        blocks.append(f"{idx}\n{_format_srt_timestamp(start)} --> {_format_srt_timestamp(end)}\n{text}\n")
        idx += 1
    return "\n".join(blocks).strip() + ("\n" if blocks else "")


def write_srt_file(segments: list[dict[str, Any]], out_path: Path) -> str:
    """Generate and persist an .srt file, returning its text content."""
    content = build_srt_content(segments)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(content, encoding="utf-8")
    return content


def _probe_duration_sec(media_path: Path) -> float | None:
    """Probe audio/video duration in seconds using ffprobe when available."""
    ffprobe_bin = shutil.which("ffprobe")
    if not ffprobe_bin:
        ffmpeg_bin = _find_ffmpeg()
        if ffmpeg_bin:
            candidate = Path(ffmpeg_bin).with_name("ffprobe.exe" if os.name == "nt" else "ffprobe")
            if candidate.exists():
                ffprobe_bin = str(candidate)
    if not ffprobe_bin:
        return None
    proc = subprocess.run(
        [
            ffprobe_bin,
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode == 0 and proc.stdout.strip():
        try:
            val = float(proc.stdout.strip())
            return val if val > 0 else None
        except ValueError:
            return None
    return None


def build_atempo_filter(speed_ratio: float) -> str:
    """Build a pitch-preserving FFmpeg atempo filter chain for any speed ratio in [0.25, 4.0]."""
    ratio = max(0.25, min(4.0, float(speed_ratio)))
    if abs(ratio - 1.0) < 0.01:
        return ""
    stages: list[str] = []
    remaining = ratio
    while remaining > 2.0:
        stages.append("atempo=2.0")
        remaining /= 2.0
    while remaining < 0.5:
        stages.append("atempo=0.5")
        remaining /= 0.5
    stages.append(f"atempo={remaining:.4f}")
    return ",".join(stages)


def merge_media_with_ffmpeg(
    dub_audio_path: Path,
    output_path: Path,
    video_path: Path | None = None,
    bgm_path: Path | None = None,
    bgm_volume: float = 0.25,
    dub_volume: float = 1.0,
    target_duration_sec: float | None = None,
    reencode_video: bool = False,
) -> Path:
    """Merge dubbed voice + optional BGM stem onto optional video track using FFmpeg.

    If target_duration_sec is provided, applies pitch-preserving FFmpeg atempo time-stretching.
    When reencode_video is True (or stream copy fails), uses h264_nvenc (-preset p4) on CUDA
    with automatic fallback to libx264 (-preset veryfast).
    """
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg is not installed or not accessible in PATH.")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    bgm_vol = max(0.0, min(1.5, float(bgm_volume)))
    dub_vol = max(0.0, min(2.0, float(dub_volume)))

    # Optional pitch-preserving time-stretch to match target dialogue/video duration
    atempo_chain = ""
    if target_duration_sec and target_duration_sec > 0.1:
        dub_dur = _probe_duration_sec(dub_audio_path)
        if dub_dur and dub_dur > 0.1:
            atempo_chain = build_atempo_filter(dub_dur / float(target_duration_sec))

    dub_filter_ops = f"volume={dub_vol:.2f}" + (f",{atempo_chain}" if atempo_chain else "")

    def _video_codec_args(force_encode: bool, use_nvenc: bool) -> list[str]:
        if not force_encode:
            return ["-c:v", "copy"]
        if use_nvenc:
            return ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "19", "-pix_fmt", "yuv420p"]
        return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]

    def _build_cmd(force_encode: bool, use_nvenc: bool) -> list[str]:
        cmd: list[str] = [ffmpeg_bin, "-y"]
        if video_path is not None:
            cmd.extend(["-i", str(video_path), "-i", str(dub_audio_path)])
            vcodec = _video_codec_args(force_encode, use_nvenc)
            if bgm_path is not None:
                cmd.extend(["-i", str(bgm_path)])
                filter_complex = (
                    f"[1:a]{dub_filter_ops}[dub];"
                    f"[2:a]volume={bgm_vol:.2f}[bgm];"
                    f"[dub][bgm]amix=inputs=2:duration=longest:dropout_transition=2,alimiter=limit=0.95[aout]"
                )
                cmd.extend([
                    "-filter_complex", filter_complex,
                    "-map", "0:v:0",
                    "-map", "[aout]",
                    *vcodec,
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-ar", str(TARGET_SAMPLE_RATE),
                    "-movflags", "+faststart",
                    "-shortest",
                    str(output_path),
                ])
            else:
                cmd.extend([
                    "-filter:a", dub_filter_ops,
                    "-map", "0:v:0",
                    "-map", "1:a:0",
                    *vcodec,
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-ar", str(TARGET_SAMPLE_RATE),
                    "-movflags", "+faststart",
                    "-shortest",
                    str(output_path),
                ])
        else:
            # Audio-only master export (dub + optional BGM stem -> 48kHz WAV)
            cmd.extend(["-i", str(dub_audio_path)])
            if bgm_path is not None:
                cmd.extend(["-i", str(bgm_path)])
                filter_complex = (
                    f"[0:a]{dub_filter_ops}[dub];"
                    f"[1:a]volume={bgm_vol:.2f}[bgm];"
                    f"[dub][bgm]amix=inputs=2:duration=longest:dropout_transition=2,alimiter=limit=0.95[aout]"
                )
                cmd.extend([
                    "-filter_complex", filter_complex,
                    "-map", "[aout]",
                    "-acodec", "pcm_s16le",
                    "-ar", str(TARGET_SAMPLE_RATE),
                    str(output_path),
                ])
            else:
                cmd.extend([
                    "-filter:a", dub_filter_ops,
                    "-acodec", "pcm_s16le",
                    "-ar", str(TARGET_SAMPLE_RATE),
                    str(output_path),
                ])
        return cmd

    use_nvenc = has_nvenc_encoder(ffmpeg_bin)
    proc = subprocess.run(_build_cmd(reencode_video, use_nvenc), capture_output=True, text=True, check=False)
    if proc.returncode != 0 and video_path is not None:
        # Automatic fallback: if stream copy or NVENC failed, re-encode with libx264 -preset veryfast
        proc = subprocess.run(_build_cmd(True, False), capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not output_path.exists():
        raise RuntimeError(f"FFmpeg export failed: {proc.stderr.strip()[-400:]}")
    return output_path
