"""Zero-friction FFmpeg export pipeline: merge video + dubbing + BGM stem + SRT subtitles."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from config import TARGET_SAMPLE_RATE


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


def merge_media_with_ffmpeg(
    dub_audio_path: Path,
    output_path: Path,
    video_path: Path | None = None,
    bgm_path: Path | None = None,
    bgm_volume: float = 0.25,
    dub_volume: float = 1.0,
) -> Path:
    """Merge dubbed voice + optional BGM stem onto optional video track using FFmpeg."""
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg is not installed or not accessible in PATH.")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    bgm_vol = max(0.0, min(1.5, float(bgm_volume)))
    dub_vol = max(0.0, min(2.0, float(dub_volume)))

    cmd: list[str] = [ffmpeg_bin, "-y"]

    if video_path is not None:
        cmd.extend(["-i", str(video_path)])
        dub_idx = 1
        cmd.extend(["-i", str(dub_audio_path)])
        if bgm_path is not None:
            bgm_idx = 2
            cmd.extend(["-i", str(bgm_path)])
            filter_complex = (
                f"[{dub_idx}:a]volume={dub_vol:.2f}[dub];"
                f"[{bgm_idx}:a]volume={bgm_vol:.2f}[bgm];"
                f"[dub][bgm]amix=inputs=2:duration=longest:dropout_transition=2,alimiter=limit=0.95[aout]"
            )
            cmd.extend([
                "-filter_complex", filter_complex,
                "-map", "0:v:0",
                "-map", "[aout]",
                "-c:v", "copy",
                "-c:a", "aac",
                "-b:a", "192k",
                "-ar", str(TARGET_SAMPLE_RATE),
                "-movflags", "+faststart",
                "-shortest",
                str(output_path),
            ])
        else:
            cmd.extend([
                "-filter:a", f"volume={dub_vol:.2f}",
                "-map", "0:v:0",
                "-map", "1:a:0",
                "-c:v", "copy",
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
                f"[0:a]volume={dub_vol:.2f}[dub];"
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
                "-filter:a", f"volume={dub_vol:.2f}",
                "-acodec", "pcm_s16le",
                "-ar", str(TARGET_SAMPLE_RATE),
                str(output_path),
            ])

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not output_path.exists():
        raise RuntimeError(f"FFmpeg export failed: {proc.stderr.strip()[-400:]}")
    return output_path
