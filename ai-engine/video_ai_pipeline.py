"""Video AI pipeline: Scene-cut detection (PySceneDetect / FFmpeg) & captioning (Florence-2-base)."""

from __future__ import annotations

import importlib.util
import logging
import re
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

from config import DEVICE
from export_pipeline import _find_ffmpeg, _probe_duration_sec

logger = logging.getLogger("voiceforge.ai_engine")

_FLORENCE_CACHE: tuple[Any, Any] | None = None
_PTS_TIME_RE = re.compile(r"pts_time:([0-9]+(?:\.[0-9]+)?)")


def get_video_ai_status() -> dict[str, Any]:
    """Fast, read-only availability check for GET /health (zero model loading)."""
    has_scenedetect = importlib.util.find_spec("scenedetect") is not None
    has_transformers = importlib.util.find_spec("transformers") is not None
    has_pil = importlib.util.find_spec("PIL") is not None
    ffmpeg_bin = _find_ffmpeg()
    return {
        "pyscenedetect_installed": has_scenedetect,
        "florence2_available": bool(has_transformers and has_pil),
        "active_scene_backend": "pyscenedetect" if has_scenedetect else ("ffmpeg-scene" if ffmpeg_bin else "unavailable"),
        "active_vision_backend": "florence-2-base" if (has_transformers and has_pil) else "florence2-stub-fallback",
    }


def detect_scene_cuts_sync(video_path: Path, threshold: float = 27.0) -> dict[str, Any]:
    """Detect scene cuts via PySceneDetect (ContentDetector) or FFmpeg scene filter fallback."""
    t0 = time.perf_counter()
    duration_sec = _probe_duration_sec(video_path) or 0.0
    cut_timestamps: list[float] = []
    scenes: list[dict[str, float]] = []
    backend_used = "ffmpeg-scene"

    # 1. PySceneDetect (when installed)
    if importlib.util.find_spec("scenedetect") is not None:
        try:
            from scenedetect import ContentDetector, detect  # type: ignore[import-not-found]

            scene_list = detect(str(video_path), ContentDetector(threshold=float(threshold)))
            for start_tc, end_tc in scene_list:
                s_sec = round(float(start_tc.get_seconds()), 3)
                e_sec = round(float(end_tc.get_seconds()), 3)
                scenes.append({"start_sec": s_sec, "end_sec": e_sec})
                if s_sec > 0.05:
                    cut_timestamps.append(s_sec)
            backend_used = "pyscenedetect"
        except Exception as exc:
            logger.warning("PySceneDetect fallback triggered: %s", exc)

    # 2. FFmpeg select='gt(scene,0.35)',showinfo fallback
    if not scenes and backend_used != "pyscenedetect":
        ffmpeg_bin = _find_ffmpeg()
        if ffmpeg_bin:
            scene_thresh = max(0.1, min(0.9, float(threshold) / 80.0))
            proc = subprocess.run(
                [
                    ffmpeg_bin,
                    "-hide_banner",
                    "-i",
                    str(video_path),
                    "-filter:v",
                    f"select='gt(scene,{scene_thresh:.2f})',showinfo",
                    "-f",
                    "null",
                    "-",
                ],
                capture_output=True,
                text=True,
                check=False,
            )
            pts_matches = _PTS_TIME_RE.findall(proc.stderr or "")
            cut_timestamps = sorted({round(float(v), 3) for v in pts_matches if float(v) > 0.05})
            boundaries = [0.0, *cut_timestamps]
            if duration_sec > 0.0:
                boundaries.append(round(duration_sec, 3))
            if len(boundaries) >= 2:
                for i in range(len(boundaries) - 1):
                    if boundaries[i + 1] > boundaries[i]:
                        scenes.append({"start_sec": boundaries[i], "end_sec": boundaries[i + 1]})
            elif duration_sec > 0.0:
                scenes.append({"start_sec": 0.0, "end_sec": round(duration_sec, 3)})
            backend_used = "ffmpeg-scene"
        else:
            backend_used = "unavailable"
            if duration_sec > 0.0:
                scenes.append({"start_sec": 0.0, "end_sec": round(duration_sec, 3)})

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info(
        "[timing] detect_scene_cuts (%s, cuts=%d, scenes=%d) took %.1fms",
        backend_used,
        len(cut_timestamps),
        len(scenes),
        elapsed_ms,
    )
    return {
        "scenes": scenes,
        "cut_timestamps_sec": cut_timestamps,
        "duration_sec": round(duration_sec, 3),
        "backend_used": backend_used,
        "scene_ms": elapsed_ms,
    }


def _extract_sample_frames(video_path: Path, out_dir: Path, max_frames: int = 4) -> list[Path]:
    """Extract evenly spaced JPEG keyframes via FFmpeg for Florence-2 captioning."""
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        return []
    duration_sec = _probe_duration_sec(video_path) or 2.0
    count = max(1, min(8, int(max_frames)))
    fps_val = max(0.1, count / max(0.5, duration_sec))
    pattern = out_dir / "frame_%02d.jpg"
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-i",
            str(video_path),
            "-vf",
            f"fps={fps_val:.4f}",
            "-frames:v",
            str(count),
            "-q:v",
            "3",
            str(pattern),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        return []
    return sorted(out_dir.glob("frame_*.jpg"))


def recognize_video_scenes_sync(
    video_path: Path,
    task: str = "<MORE_DETAILED_CAPTION>",
    max_frames: int = 4,
) -> dict[str, Any]:
    """Caption/recognize sampled video frames using microsoft/Florence-2-base (Colab T4 GPU ready stub fallback)."""
    global _FLORENCE_CACHE
    t0 = time.perf_counter()
    duration_sec = _probe_duration_sec(video_path) or 0.0
    captions: list[dict[str, Any]] = []
    backend_used = "florence2-stub-fallback"
    note: str | None = None

    with tempfile.TemporaryDirectory(prefix="vf_florence_") as tmp_dir:
        frames = _extract_sample_frames(video_path, Path(tmp_dir), max_frames=max_frames)
        has_transformers = importlib.util.find_spec("transformers") is not None
        has_pil = importlib.util.find_spec("PIL") is not None

        if has_transformers and has_pil and frames:
            try:
                import torch
                from PIL import Image  # type: ignore[import-not-found]
                from transformers import AutoConfig, AutoModelForCausalLM, AutoProcessor  # type: ignore[import-not-found]

                if _FLORENCE_CACHE is None:
                    dtype = torch.float16 if DEVICE == "cuda" else torch.float32
                    cfg = AutoConfig.from_pretrained("microsoft/Florence-2-base", trust_remote_code=True)
                    if not hasattr(cfg, "forced_bos_token_id"):
                        setattr(cfg, "forced_bos_token_id", None)
                    text_cfg = getattr(cfg, "text_config", None)
                    if text_cfg is not None and not hasattr(text_cfg, "forced_bos_token_id"):
                        setattr(text_cfg, "forced_bos_token_id", None)
                    processor = AutoProcessor.from_pretrained("microsoft/Florence-2-base", trust_remote_code=True)
                    model = AutoModelForCausalLM.from_pretrained(
                        "microsoft/Florence-2-base",
                        config=cfg,
                        torch_dtype=dtype,
                        attn_implementation="eager",
                        trust_remote_code=True,
                    ).to(DEVICE)
                    _FLORENCE_CACHE = (processor, model)
                processor, model = _FLORENCE_CACHE
                dtype = torch.float16 if DEVICE == "cuda" else torch.float32

                step_sec = duration_sec / max(1, len(frames))
                for idx, fp in enumerate(frames):
                    img = Image.open(fp).convert("RGB")
                    inputs = processor(text=task, images=img, return_tensors="pt").to(DEVICE, dtype)
                    with torch.no_grad():
                        generated_ids = model.generate(
                            input_ids=inputs["input_ids"],
                            pixel_values=inputs["pixel_values"],
                            max_new_tokens=160,
                            num_beams=3,
                            use_cache=False,
                        )
                    raw_text = processor.batch_decode(generated_ids, skip_special_tokens=False)[0]
                    parsed = processor.post_process_generation(raw_text, task=task, image_size=(img.width, img.height))
                    captions.append({
                        "frame_index": idx,
                        "timestamp_sec": round(idx * step_sec, 2),
                        "caption": parsed.get(task, raw_text) if isinstance(parsed, dict) else str(parsed),
                    })
                backend_used = "microsoft/Florence-2-base"
            except Exception as exc:
                note = f"Florence-2 inference unavailable ({exc}); returned Colab T4 GPU stub captions."

        if not captions:
            if note is None:
                note = (
                    "Florence-2-base (transformers + pillow) is not installed on this host. "
                    "Ready for Colab T4 GPU — install `transformers pillow einops timm` to enable full frame captioning."
                )
            step_sec = duration_sec / max(1, len(frames)) if frames else 0.0
            for idx in range(len(frames) or 1):
                captions.append({
                    "frame_index": idx,
                    "timestamp_sec": round(idx * step_sec, 2),
                    "caption": f"[Stub] Frame {idx + 1} extracted — connect Colab T4 GPU Florence-2-base for visual captioning.",
                })

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info(
        "[timing] recognize_video_scenes (%s, frames=%d) took %.1fms",
        backend_used,
        len(frames) if 'frames' in locals() else 0,
        elapsed_ms,
    )
    return {
        "task": task,
        "frames_analyzed": len(captions),
        "duration_sec": round(duration_sec, 3),
        "captions": captions,
        "backend_used": backend_used,
        "vision_ms": elapsed_ms,
        "note": note,
    }
