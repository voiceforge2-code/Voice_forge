"""Model selection, hardware tuning, and path configuration for VoiceForge AI Engine."""

from __future__ import annotations

import importlib.util
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
VOICES_DIR = BASE_DIR / "voices"
OUTPUTS_DIR = BASE_DIR / "outputs"
SEPARATED_DIR = BASE_DIR / "separated"
MODELS_DIR = BASE_DIR / "models"
_env_rvc_dir = os.getenv("RVC_MODELS_DIR", "").strip()
RVC_MODELS_DIR = Path(_env_rvc_dir).expanduser() if _env_rvc_dir else (MODELS_DIR / "rvc")

# Upload size limits (MB) and optional API token for RVC endpoints
MAX_RVC_PTH_MB = max(1, int(os.getenv("MAX_RVC_PTH_MB", "150")))
MAX_RVC_INDEX_MB = max(1, int(os.getenv("MAX_RVC_INDEX_MB", "100")))
MAX_RVC_AUDIO_MB = max(1, int(os.getenv("MAX_RVC_AUDIO_MB", "25")))


def get_ai_engine_api_token() -> str:
    """Return optional bearer / X-API-Key token protecting RVC upload & conversion routes."""
    return os.getenv("AI_ENGINE_API_TOKEN", "").strip()

for _d in (UPLOADS_DIR, VOICES_DIR, OUTPUTS_DIR, SEPARATED_DIR, RVC_MODELS_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def _detect_device() -> str:
    env_dev = os.getenv("AI_ENGINE_DEVICE", "auto").strip().lower()
    if env_dev in ("cuda", "cpu", "mps"):
        return env_dev
    try:
        import torch

        if torch.cuda.is_available():
            return "cuda"
    except Exception:
        pass
    return "cpu"


# Hardware profile: auto-select CUDA (fp16) on Colab T4 / GPU, fallback to CPU (int8) on low-VRAM PCs.
DEVICE = _detect_device()

# Whisper & Local Intent LLM (e.g., Qwen-3-Instruct via Ollama / llama.cpp / LM Studio)
WHISPER_MODEL_SIZE = os.getenv("WHISPER_MODEL_SIZE", "small")
WHISPER_COMPUTE_TYPE = os.getenv(
    "WHISPER_COMPUTE_TYPE",
    "float16" if DEVICE == "cuda" else "int8",
)
DEMUCS_MODEL_NAME = os.getenv("DEMUCS_MODEL_NAME", "htdemucs")
LOCAL_LLM_ENDPOINT = os.getenv("LOCAL_LLM_ENDPOINT", "http://127.0.0.1:11434/v1/chat/completions")
LOCAL_LLM_MODEL = os.getenv("LOCAL_LLM_MODEL", "qwen3:1.7b-instruct")
XTTS_MODEL_NAME = os.getenv("XTTS_MODEL_NAME", "tts_models/multilingual/multi-dataset/xtts_v2")

BackendName = Literal["auto", "xtts_v2", "gemini", "qwen3", "local"]
DEFAULT_TTS_BACKEND: BackendName = os.getenv("TTS_BACKEND", "auto")  # type: ignore[assignment]

# Audio output pipeline defaults
TARGET_SAMPLE_RATE = 48000
TARGET_PEAK_DBFS = -1.0
SILENCE_THRESHOLD_DB = -45.0
MIN_CLONE_SECONDS = 5.0
MAX_CLONE_SECONDS = 15.0


@dataclass(frozen=True)
class TTSModelSpec:
    id: str
    label: str
    provider: str
    mode: Literal["cloud", "local"]
    supports_zero_shot: bool
    env_key: str | None
    endpoint: str | None
    description: str


MODEL_REGISTRY: dict[str, TTSModelSpec] = {
    "xtts_v2": TTSModelSpec(
        id=XTTS_MODEL_NAME,
        label="Coqui XTTS v2 (Zero-Shot Multilingual Clone)",
        provider="coqui-xtts-v2",
        mode="local",
        supports_zero_shot=True,
        env_key=None,
        endpoint=None,
        description="Open-source zero-shot voice cloning across 17 languages (Hindi, English, Japanese, etc.) from a 6s reference sample.",
    ),
    "gemini": TTSModelSpec(
        id=os.getenv("GEMINI_TTS_MODEL", "gemini-3.8-tts"),
        label="Gemini 3.8 TTS (Voice Replication)",
        provider="google-gemini",
        mode="cloud",
        supports_zero_shot=True,
        env_key="GEMINI_API_KEY",
        endpoint=os.getenv(
            "GEMINI_TTS_ENDPOINT",
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        ),
        description="Cloud zero-shot voice replication optimized for low-VRAM PCs (GTX 750 4GB).",
    ),
    "qwen3": TTSModelSpec(
        id=os.getenv("QWEN_TTS_MODEL", "qwen3-tts-1.7b-clone"),
        label="Qwen3-TTS 1.7B Clone Voice",
        provider="qwen-dashscope",
        mode="cloud",
        supports_zero_shot=True,
        env_key="QWEN_TTS_API_KEY",
        endpoint=os.getenv(
            "QWEN_TTS_ENDPOINT",
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
        ),
        description="Cloud Qwen3-TTS 1.7B zero-shot cloning with multilingual emotion control.",
    ),
    "local": TTSModelSpec(
        id="local-cpu-fallback",
        label="Local CPU Fallback Synthesizer",
        provider="local-cpu",
        mode="local",
        supports_zero_shot=True,
        env_key=None,
        endpoint=None,
        description="Pluggable offline CPU fallback using speaker F0 profile and cadence synthesis.",
    ),
}


def get_api_key(backend: str, override_key: str | None = None) -> str | None:
    """Resolve BYOK or environment API key for a cloud backend (never hardcoded)."""
    if override_key and override_key.strip():
        return override_key.strip()
    if backend == "gemini":
        return os.getenv("GEMINI_API_KEY") or None
    if backend == "qwen3":
        return os.getenv("QWEN_TTS_API_KEY") or os.getenv("DASHSCOPE_API_KEY") or None
    return None


def resolve_backend(requested: str = "auto", override_key: str | None = None) -> str:
    """Pick the active TTS backend based on preference, API keys, and installed local packages."""
    req = (requested or DEFAULT_TTS_BACKEND or "auto").strip().lower()
    if req == "xtts":
        req = "xtts_v2"
    if req in ("xtts_v2", "gemini", "qwen3", "local"):
        return req
    if get_api_key("gemini", override_key):
        return "gemini"
    if get_api_key("qwen3", override_key):
        return "qwen3"
    if importlib.util.find_spec("TTS") is not None:
        return "xtts_v2"
    return "local"
