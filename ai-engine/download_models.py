"""Pre-download and cache open-source AI models for Voice & Dub Forge AI Engine.

Models handled:
  1. Faster-Whisper (Systran/faster-whisper-small or WHISPER_MODEL_SIZE) for STT
  2. Demucs (htdemucs) for vocal / background music stem separation
  3. Modular TTS / Voice Cloning check (loaded lazily on demand to protect T4 VRAM)
  4. Lightweight Noise Reduction check (DeepFilterNet if installed, else Demucs + FFmpeg)

Respects HF_HOME / TORCH_HOME when configured, or uses standard Hugging Face / PyTorch
cache directories (with optional --models-dir to point HF_HOME/TORCH_HOME to ai-engine/models/).
"""

from __future__ import annotations

import argparse
import os
import shutil
import sys
from pathlib import Path
from typing import Any

from config import BASE_DIR, DEMUCS_MODEL_NAME, DEVICE, MODELS_DIR, RVC_MODELS_DIR, WHISPER_COMPUTE_TYPE, WHISPER_MODEL_SIZE, XTTS_MODEL_NAME

WHISPER_REPO_MAP: dict[str, str] = {
    "tiny": "Systran/faster-whisper-tiny",
    "base": "Systran/faster-whisper-base",
    "small": "Systran/faster-whisper-small",
    "medium": "Systran/faster-whisper-medium",
    "large-v3": "Systran/faster-whisper-large-v3",
}


def resolve_whisper_repo(model_size: str = WHISPER_MODEL_SIZE) -> str:
    size = (model_size or "small").strip()
    if "/" in size:
        return size
    return WHISPER_REPO_MAP.get(size, f"Systran/faster-whisper-{size}")


def get_hf_hub_cache_dir() -> Path:
    if os.getenv("HUGGINGFACE_HUB_CACHE"):
        return Path(os.environ["HUGGINGFACE_HUB_CACHE"])
    if os.getenv("HF_HOME"):
        return Path(os.environ["HF_HOME"]) / "hub"
    return Path.home() / ".cache" / "huggingface" / "hub"


def get_torch_cache_dir() -> Path:
    if os.getenv("TORCH_HOME"):
        return Path(os.environ["TORCH_HOME"]) / "hub" / "checkpoints"
    return Path.home() / ".cache" / "torch" / "hub" / "checkpoints"


def _dir_size_mb(path: Path) -> float:
    if not path.exists():
        return 0.0
    total = sum(f.stat().st_size for f in path.rglob("*") if f.is_file())
    return round(total / (1024 * 1024), 2)


def _has_module(module_name: str) -> bool:
    try:
        import importlib.util

        return importlib.util.find_spec(module_name) is not None
    except Exception:
        return False


def _has_deepfilternet() -> bool:
    return _has_module("df")


def get_cached_models_status() -> dict[str, Any]:
    """Fast, read-only filesystem check of cached models for GET /health (zero model loading)."""
    hf_hub = get_hf_hub_cache_dir()
    torch_ckpt = get_torch_cache_dir()
    whisper_repo = resolve_whisper_repo(WHISPER_MODEL_SIZE)
    whisper_dir = hf_hub / f"models--{whisper_repo.replace('/', '--')}"

    whisper_cached = whisper_dir.exists() and any(whisper_dir.rglob("model.bin"))

    # Demucs 4.1+ caches via HF Hub (e.g. models--*demucs* or htdemucs) or Torch Hub checkpoints
    demucs_hf_dirs = [p for p in hf_hub.glob("models--*demucs*") if p.is_dir()] if hf_hub.exists() else []
    ckpt_dirs: list[Path] = [torch_ckpt]
    try:
        import torch

        hub_ckpt = Path(torch.hub.get_dir()) / "checkpoints"
        if hub_ckpt.resolve() != torch_ckpt.resolve():
            ckpt_dirs.append(hub_ckpt)
    except Exception:
        pass
    seen_ckpts: dict[str, Path] = {}
    for cdir in ckpt_dirs:
        if not cdir.exists():
            continue
        for pat in ("*.th", "*.pt", "*.pth"):
            for f in cdir.glob(pat):
                if f.is_file():
                    seen_ckpts[str(f.resolve())] = f
    demucs_torch_files = list(seen_ckpts.values())
    demucs_cached = bool(demucs_hf_dirs) or bool(demucs_torch_files)

    demucs_size_mb = round(
        sum(_dir_size_mb(d) for d in demucs_hf_dirs)
        + sum(f.stat().st_size for f in demucs_torch_files) / (1024 * 1024),
        2,
    )

    ffmpeg_path = shutil.which("ffmpeg")
    has_df = _has_deepfilternet()
    has_xtts = _has_module("TTS")
    has_rvc = _has_module("rvc_python")
    rvc_pth_count = len(list(RVC_MODELS_DIR.rglob("*.pth"))) if RVC_MODELS_DIR.exists() else 0

    return {
        "whisper": {
            "model": WHISPER_MODEL_SIZE,
            "repo": whisper_repo,
            "cached": whisper_cached,
            "size_mb": _dir_size_mb(whisper_dir) if whisper_cached else 0.0,
            "cache_dir": str(whisper_dir),
            "compute_type": WHISPER_COMPUTE_TYPE,
        },
        "demucs": {
            "model": DEMUCS_MODEL_NAME,
            "cached": demucs_cached,
            "size_mb": demucs_size_mb,
            "cache_dir": str(demucs_hf_dirs[0] if demucs_hf_dirs else torch_ckpt),
        },
        "xtts_v2": {
            "installed": has_xtts,
            "model": XTTS_MODEL_NAME,
        },
        "rvc": {
            "installed": has_rvc,
            "models_dir": str(RVC_MODELS_DIR),
            "models_count": rvc_pth_count,
        },
        "noise_reduction": {
            "backend": "deepfilternet" if has_df else ("demucs+ffmpeg" if ffmpeg_path else "demucs"),
            "deepfilternet_installed": has_df,
            "ffmpeg_available": bool(ffmpeg_path),
        },
        "tts": {
            "mode": "modular-on-demand",
            "backends": ["xtts_v2", "gemini", "qwen3", "local"],
        },
    }


def download_whisper(model_size: str = WHISPER_MODEL_SIZE, force: bool = False) -> Path:
    from huggingface_hub import snapshot_download

    repo_id = resolve_whisper_repo(model_size)
    print(f"[1/4] Checking Faster-Whisper ({repo_id}) | device={DEVICE} | compute_type={WHISPER_COMPUTE_TYPE}")

    if not force:
        try:
            local_path = snapshot_download(repo_id=repo_id, local_files_only=True)
            print(f"  -> Already cached (skipping download): {local_path}")
            return Path(local_path)
        except Exception:
            pass

    print(f"  -> Downloading {repo_id} from Hugging Face Hub...")
    local_path = snapshot_download(repo_id=repo_id)
    print(f"  -> Downloaded Faster-Whisper to: {local_path}")
    return Path(local_path)


def download_demucs(model_name: str = DEMUCS_MODEL_NAME, force: bool = False) -> None:
    print(f"[2/4] Checking Demucs ({model_name})...")
    status = get_cached_models_status()["demucs"]
    if status["cached"] and not force:
        print(f"  -> Already cached ({status['size_mb']} MB, skipping download): {status['cache_dir']}")
        return

    print(f"  -> Downloading Demucs checkpoint '{model_name}'...")
    from demucs.pretrained import get_model

    model = get_model(model_name)
    print(f"  -> Demucs '{model_name}' ready (sources={list(model.sources)}, sr={model.samplerate}Hz)")


def download_xtts_v2() -> None:
    print(f"[3/4] Pre-caching Coqui XTTS v2 ({XTTS_MODEL_NAME})...")
    if not _has_module("TTS"):
        print("  -> 'coqui-tts' not installed (skipping download). Install via ai-engine/requirements-voice-models.txt.")
        return
    os.environ.setdefault("COQUI_TOS_AGREED", "1")
    os.environ.setdefault("TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD", "1")
    from TTS.api import TTS  # type: ignore[import-not-found]

    _ = TTS(XTTS_MODEL_NAME)
    print(f"  -> Coqui XTTS v2 cached cleanly ({XTTS_MODEL_NAME}).")


def check_optional_modules() -> None:
    print("[3/4] Checking modular TTS / Voice Cloning & Conversion backends...")
    has_xtts = _has_module("TTS")
    has_rvc = _has_module("rvc_python")
    rvc_count = len(list(RVC_MODELS_DIR.rglob("*.pth"))) if RVC_MODELS_DIR.exists() else 0
    print(f"  -> XTTS v2 (coqui-tts) : {'installed' if has_xtts else 'not installed (optional GPU extra)'}")
    print(f"  -> RVC (rvc-python)    : {'installed' if has_rvc else 'not installed (optional GPU extra)'} | .pth models={rvc_count}")
    print("  -> Cloud & Local TTS backends (xtts_v2, gemini, qwen3, local) load lazily on demand (0 MB startup VRAM).")

    print("[4/4] Checking lightweight Noise Reduction backend...")
    has_df = _has_deepfilternet()
    ffmpeg_path = shutil.which("ffmpeg")
    if has_df:
        print("  -> DeepFilterNet detected and ready.")
    elif ffmpeg_path:
        print(f"  -> DeepFilterNet not installed; using Demucs vocal isolation + FFmpeg afftdn fallback ({ffmpeg_path}).")
    else:
        print("  -> Using Demucs vocal isolation fallback (install ffmpeg for extra afftdn noise filtering).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Download and cache VoiceForge AI Engine models.")
    parser.add_argument("--whisper-model", default=WHISPER_MODEL_SIZE, help="Whisper model size or HF repo id.")
    parser.add_argument("--demucs-model", default=DEMUCS_MODEL_NAME, help="Demucs checkpoint name (default: htdemucs).")
    parser.add_argument(
        "--with-xtts",
        action="store_true",
        help="Also pre-cache Coqui XTTS v2 weights when coqui-tts is installed.",
    )
    parser.add_argument(
        "--use-local-models-dir",
        action="store_true",
        help="Store HF_HOME and TORCH_HOME inside ai-engine/models/ instead of user cache.",
    )
    parser.add_argument("--force", action="store_true", help="Re-verify/re-download even if cached.")
    args = parser.parse_args()

    os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
    if args.use_local_models_dir:
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        os.environ["HF_HOME"] = str(MODELS_DIR / "huggingface")
        os.environ["TORCH_HOME"] = str(MODELS_DIR / "torch")
        print(f"Using project-local cache: {MODELS_DIR}")

    print(f"VoiceForge AI Engine Model Setup | BASE_DIR={BASE_DIR} | DEVICE={DEVICE}")
    download_whisper(args.whisper_model, force=args.force)
    download_demucs(args.demucs_model, force=args.force)
    if args.with_xtts:
        download_xtts_v2()
    check_optional_modules()

    summary = get_cached_models_status()
    print("\n=== Model Cache Summary ===")
    print(f"  Faster-Whisper : cached={summary['whisper']['cached']} | {summary['whisper']['size_mb']} MB | {summary['whisper']['cache_dir']}")
    print(f"  Demucs         : cached={summary['demucs']['cached']} | {summary['demucs']['size_mb']} MB | {summary['demucs']['cache_dir']}")
    print(f"  Noise Cleanup  : {summary['noise_reduction']['backend']}")
    print("All required models are ready!")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
