"""Modular Retrieval-based Voice Conversion (RVC) pipeline with lazy loading & FFmpeg fallback."""

from __future__ import annotations

import importlib.util
import json
import logging
import os
import re
import shlex
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any

from config import DEVICE, RVC_MODELS_DIR, TARGET_PEAK_DBFS, TARGET_SAMPLE_RATE
from export_pipeline import _find_ffmpeg
from tts_pipeline import normalize_audio, read_wav_file, resample_audio, save_wav_48khz

logger = logging.getLogger("voiceforge.ai_engine")

_SAFE_MODEL_ID_RE = re.compile(r"[^a-zA-Z0-9._-]+")
_ALLOWED_F0_METHODS = ("rmvpe", "crepe", "harvest", "pm")
_RVC_ENGINE: Any = None
_RVC_LOADED_MODEL_ID: str | None = None


def _dir_size_mb(path: Path) -> float:
    if not path.exists():
        return 0.0
    if path.is_file():
        return round(path.stat().st_size / (1024 * 1024), 2)
    total = sum(f.stat().st_size for f in path.rglob("*") if f.is_file())
    return round(total / (1024 * 1024), 2)


def _resolve_model_entry(model_id: str | None = None) -> dict[str, Any] | None:
    models = list_rvc_models()
    if not models:
        return None
    if model_id and model_id.strip():
        target = model_id.strip()
        for entry in models:
            if entry["model_id"] == target:
                return entry
    return models[0]


def list_rvc_models() -> list[dict[str, Any]]:
    """Discover RVC voice conversion models (.pth + optional .index) in ai-engine/models/rvc/."""
    models: list[dict[str, Any]] = []
    if not RVC_MODELS_DIR.exists():
        return models

    # 1. Structured subfolders (<model_id>/meta.json + .pth + optional .index)
    for meta_file in sorted(RVC_MODELS_DIR.glob("*/meta.json")):
        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
            model_dir = meta_file.parent
            pth_name = str(meta.get("pth_filename") or "").strip()
            pth_path = model_dir / pth_name if pth_name else None
            if pth_path is None or not pth_path.exists():
                found = sorted(model_dir.glob("*.pth"))
                if not found:
                    continue
                pth_path = found[0]
            index_name = str(meta.get("index_filename") or "").strip()
            index_path = model_dir / index_name if index_name else None
            if index_path is None or not index_path.exists():
                idx_found = sorted(model_dir.glob("*.index"))
                index_path = idx_found[0] if idx_found else None
            models.append(
                {
                    "model_id": str(meta.get("model_id") or model_dir.name),
                    "name": str(meta.get("name") or pth_path.stem),
                    "pth_filename": pth_path.name,
                    "pth_path": str(pth_path),
                    "index_path": str(index_path) if index_path else None,
                    "has_index": index_path is not None,
                    "size_mb": _dir_size_mb(model_dir),
                }
            )
        except Exception:
            continue

    # 2. Standalone .pth files dropped directly into ai-engine/models/rvc/
    seen_ids = {m["model_id"] for m in models}
    for pth_file in sorted(RVC_MODELS_DIR.glob("*.pth")):
        model_id = pth_file.stem
        if model_id in seen_ids:
            continue
        candidate_index = pth_file.with_suffix(".index")
        models.append(
            {
                "model_id": model_id,
                "name": pth_file.stem,
                "pth_filename": pth_file.name,
                "pth_path": str(pth_file),
                "index_path": str(candidate_index) if candidate_index.exists() else None,
                "has_index": candidate_index.exists(),
                "size_mb": _dir_size_mb(pth_file),
            }
        )

    return models


def save_rvc_model(
    pth_bytes: bytes,
    pth_filename: str,
    model_name: str,
    index_bytes: bytes | None = None,
    index_filename: str | None = None,
) -> dict[str, Any]:
    """Validate and save an uploaded RVC .pth model (and optional .index) into ai-engine/models/rvc/."""
    if not pth_bytes:
        raise ValueError("Uploaded RVC .pth model file is empty.")
    safe_pth_name = _SAFE_MODEL_ID_RE.sub("_", Path(pth_filename or "voice.pth").name)
    if not safe_pth_name.lower().endswith(".pth"):
        raise ValueError("RVC model file must have a .pth extension.")

    clean_label = (model_name or Path(safe_pth_name).stem).strip() or "Custom RVC Voice"
    slug = _SAFE_MODEL_ID_RE.sub("_", clean_label.lower()).strip("_")[:24] or "voice"
    model_id = f"rvc_{slug}_{uuid.uuid4().hex[:6]}"
    model_dir = RVC_MODELS_DIR / model_id
    model_dir.mkdir(parents=True, exist_ok=True)

    pth_path = model_dir / safe_pth_name
    pth_path.write_bytes(pth_bytes)

    saved_index_name: str | None = None
    index_path: Path | None = None
    if index_bytes:
        safe_idx = _SAFE_MODEL_ID_RE.sub("_", Path(index_filename or "added.index").name)
        if not safe_idx.lower().endswith(".index"):
            safe_idx = f"{Path(safe_idx).stem}.index"
        index_path = model_dir / safe_idx
        index_path.write_bytes(index_bytes)
        saved_index_name = safe_idx

    meta = {
        "model_id": model_id,
        "name": clean_label,
        "pth_filename": safe_pth_name,
        "index_filename": saved_index_name,
        "has_index": saved_index_name is not None,
        "size_mb": _dir_size_mb(model_dir),
    }
    (model_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    return {
        **meta,
        "pth_path": str(pth_path),
        "index_path": str(index_path) if index_path else None,
    }


def get_rvc_status() -> dict[str, Any]:
    """Fast read-only status of RVC voice conversion runtime and installed .pth models."""
    rvc_installed = importlib.util.find_spec("rvc_python") is not None
    cli_configured = bool(os.getenv("RVC_CLI_CMD", "").strip())
    models = list_rvc_models()
    if rvc_installed:
        active_backend = "rvc-python"
    elif cli_configured:
        active_backend = "rvc-cli"
    else:
        active_backend = "ffmpeg-pitch-formant-fallback"

    return {
        "rvc_python_installed": rvc_installed,
        "cli_configured": cli_configured,
        "device": DEVICE,
        "models_dir": str(RVC_MODELS_DIR),
        "models_count": len(models),
        "models": [
            {
                "model_id": m["model_id"],
                "name": m["name"],
                "pth_filename": m["pth_filename"],
                "has_index": m["has_index"],
                "size_mb": m["size_mb"],
            }
            for m in models
        ],
        "active_backend": active_backend,
        "fallback_active": active_backend == "ffmpeg-pitch-formant-fallback",
    }


def _apply_ffmpeg_pitch_fallback(input_wav: Path, output_wav: Path, pitch_shift: int) -> None:
    """Apply pitch-shift (tempo-compensated) + clarity EQ via FFmpeg when RVC is unavailable."""
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        shutil.copyfile(input_wav, output_wav)
        return

    ratio = 2.0 ** (pitch_shift / 12.0)
    # Clamp atempo chain within FFmpeg's valid [0.5, 2.0] range
    tempo = max(0.5, min(2.0, 1.0 / ratio))
    af = (
        f"asetrate={TARGET_SAMPLE_RATE}*{ratio:.5f},"
        f"aresample={TARGET_SAMPLE_RATE},"
        f"atempo={tempo:.5f},"
        "highpass=f=85,"
        "acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120"
    )
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-i",
            str(input_wav),
            "-af",
            af,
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
    if proc.returncode != 0 or not output_wav.exists():
        logger.warning("FFmpeg RVC fallback failed: %s", proc.stderr.strip()[:240])
        shutil.copyfile(input_wav, output_wav)


def convert_voice_rvc_sync(
    input_wav: Path,
    output_wav: Path,
    model_id: str | None = None,
    pitch_shift: int = 0,
    f0_method: str = "rmvpe",
    index_rate: float = 0.65,
    protect: float = 0.33,
) -> dict[str, Any]:
    """Run Retrieval-based Voice Conversion (rvc-python -> RVC_CLI_CMD -> FFmpeg pitch fallback)."""
    global _RVC_ENGINE, _RVC_LOADED_MODEL_ID
    t0 = time.perf_counter()

    safe_pitch = max(-12, min(12, int(pitch_shift)))
    safe_f0 = (f0_method or "rmvpe").strip().lower()
    if safe_f0 not in _ALLOWED_F0_METHODS:
        safe_f0 = "rmvpe"
    safe_index_rate = max(0.0, min(1.0, float(index_rate)))
    safe_protect = max(0.0, min(0.5, float(protect)))

    output_wav.parent.mkdir(parents=True, exist_ok=True)
    entry = _resolve_model_entry(model_id)
    used_backend = "ffmpeg-pitch-formant-fallback"
    note: str | None = None

    # 1. Lazy rvc-python backend
    if entry is not None and importlib.util.find_spec("rvc_python") is not None:
        raw_out = output_wav.with_suffix(".rvc_raw.wav")
        try:
            from rvc_python.infer import RVCInference  # type: ignore[import-not-found]

            if _RVC_ENGINE is None:
                rvc_device = "cuda:0" if DEVICE == "cuda" else "cpu"
                _RVC_ENGINE = RVCInference(device=rvc_device)
            if _RVC_LOADED_MODEL_ID != entry["model_id"]:
                _RVC_ENGINE.load_model(entry["pth_path"], version="v2", index_path=entry["index_path"] or "")
                _RVC_LOADED_MODEL_ID = entry["model_id"]
            _RVC_ENGINE.set_params(
                f0up_key=safe_pitch,
                f0method=safe_f0,
                index_rate=safe_index_rate,
                protect=safe_protect,
            )
            _RVC_ENGINE.infer_file(str(input_wav), str(raw_out))
            if raw_out.exists():
                audio, sr = read_wav_file(raw_out)
                audio_48k = normalize_audio(resample_audio(audio, sr, TARGET_SAMPLE_RATE), TARGET_PEAK_DBFS)
                save_wav_48khz(audio_48k, output_wav, TARGET_SAMPLE_RATE)
                used_backend = "rvc-python"
        except Exception as exc:
            logger.warning("rvc-python inference failed, checking fallback: %s", exc)
            note = f"rvc-python failed ({exc}); checking fallback."
        finally:
            raw_out.unlink(missing_ok=True)

    # 2. Optional external RVC CLI command via env var RVC_CLI_CMD
    cli_template = os.getenv("RVC_CLI_CMD", "").strip()
    if used_backend == "ffmpeg-pitch-formant-fallback" and entry is not None and cli_template:
        raw_out = output_wav.with_suffix(".rvc_cli.wav")
        try:
            formatted_cmd = cli_template.format(
                input=str(input_wav),
                output=str(raw_out),
                model=entry["pth_path"],
                index=entry["index_path"] or "",
                pitch=safe_pitch,
                f0_method=safe_f0,
                index_rate=safe_index_rate,
                protect=safe_protect,
            )
            proc = subprocess.run(
                shlex.split(formatted_cmd, posix=(os.name != "nt")),
                capture_output=True,
                text=True,
                check=False,
            )
            if proc.returncode == 0 and raw_out.exists():
                audio, sr = read_wav_file(raw_out)
                audio_48k = normalize_audio(resample_audio(audio, sr, TARGET_SAMPLE_RATE), TARGET_PEAK_DBFS)
                save_wav_48khz(audio_48k, output_wav, TARGET_SAMPLE_RATE)
                used_backend = "rvc-cli"
                note = None
            else:
                note = f"RVC CLI failed ({proc.stderr.strip()[:180]}); used FFmpeg pitch/formant fallback."
        except Exception as exc:
            note = f"RVC CLI error ({exc}); used FFmpeg pitch/formant fallback."
        finally:
            raw_out.unlink(missing_ok=True)

    # 3. Clean FFmpeg pitch/formant fallback when rvc-python or .pth model is missing
    if used_backend == "ffmpeg-pitch-formant-fallback":
        if note is None:
            if importlib.util.find_spec("rvc_python") is None:
                note = (
                    "rvc-python is not installed (install via ai-engine/requirements-voice-models.txt or Colab Cell 4c) "
                    "and upload a .pth model for full neural timbre conversion. Applied FFmpeg pitch/formant preview."
                )
            elif entry is None:
                note = (
                    "No RVC .pth model found in ai-engine/models/rvc/. Upload a .pth model (and optional .index) "
                    "for full neural timbre conversion. Applied FFmpeg pitch/formant preview."
                )
        _apply_ffmpeg_pitch_fallback(input_wav, output_wav, safe_pitch)

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
    logger.info("[timing] convert_voice_rvc (%s, pitch=%+d) took %.1fms", used_backend, safe_pitch, elapsed_ms)
    return {
        "output_path": str(output_wav),
        "backend_used": used_backend,
        "model_id": entry["model_id"] if entry else None,
        "pitch_shift": safe_pitch,
        "f0_method": safe_f0,
        "sample_rate": TARGET_SAMPLE_RATE,
        "rvc_ms": elapsed_ms,
        "note": note,
    }
