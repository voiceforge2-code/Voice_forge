"""FastAPI service for Voice & Dub Forge voice cloning and TTS synthesis."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import hmac
import json
import logging
import os
import re
import shutil
import subprocess
import time
from pathlib import Path
import uuid
from typing import Any, AsyncIterator

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import (
    BASE_DIR,
    DEMUCS_MODEL_NAME,
    DEVICE,
    MAX_RVC_AUDIO_MB,
    MAX_RVC_INDEX_MB,
    MAX_RVC_PTH_MB,
    MODEL_REGISTRY,
    OUTPUTS_DIR,
    RVC_MODELS_DIR,
    SEPARATED_DIR,
    TARGET_SAMPLE_RATE,
    UPLOADS_DIR,
    WHISPER_COMPUTE_TYPE,
    get_ai_engine_api_token,
)
from download_models import get_cached_models_status
from audio_gen_pipeline import enhance_speech_sync, generate_music_sync, get_audio_ai_status
from export_pipeline import _find_ffmpeg, merge_media_with_ffmpeg, write_srt_file
from lipsync_pipeline import get_lipsync_status, run_lipsync_pipeline
from rvc_pipeline import convert_voice_rvc_sync, get_rvc_status, list_rvc_models, save_rvc_model
from storage import get_storage_status, upload_artifact
from video_ai_pipeline import detect_scene_cuts_sync, get_video_ai_status, recognize_video_scenes_sync
from tts_pipeline import (
    extract_speaker_profile,
    get_xtts_status,
    list_voice_profiles,
    read_wav_bytes,
    resample_audio,
    run_tts_pipeline,
    save_wav_48khz,
    stream_sentence_tts,
)
from voice_agent import (
    preload_all_models,
    process_voice_pipeline,
    separate_stems_sync,
    transcribe_audio_bytes,
    translate_text,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("voiceforge.ai_engine")

# Concurrency semaphore protects 15-16 GB Colab T4 GPU VRAM from OOM under concurrent jobs
MAX_CONCURRENT_GPU_JOBS = max(1, int(os.getenv("MAX_CONCURRENT_GPU_JOBS", "2")))
_INFERENCE_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_GPU_JOBS)
_PRELOAD_STATE: dict[str, Any] = {"status": "idle", "timings_ms": {}}


async def _background_preload() -> None:
    _PRELOAD_STATE["status"] = "warming"
    try:
        timings = await asyncio.to_thread(preload_all_models)
        _PRELOAD_STATE["status"] = "ready"
        _PRELOAD_STATE["timings_ms"] = timings
        logger.info("[timing] Startup warm preload complete: %s", timings)
    except Exception as exc:
        _PRELOAD_STATE["status"] = "degraded"
        _PRELOAD_STATE["error"] = str(exc)
        logger.warning("Startup preload skipped/degraded: %s", exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Preload Faster-Whisper (fp16 CUDA / int8 CPU) & Demucs at startup without blocking /health."""
    preload_task: asyncio.Task[None] | None = None
    if os.getenv("PRELOAD_MODELS", "1").strip() != "0":
        preload_task = asyncio.create_task(_background_preload())
    else:
        _PRELOAD_STATE["status"] = "skipped"
    try:
        yield
    finally:
        if preload_task is not None and not preload_task.done():
            preload_task.cancel()


app = FastAPI(
    title="Voice & Dub Forge AI Engine",
    version="1.1.0",
    description="Accelerated Whisper STT, Demucs isolation, zero-shot voice cloning, streaming TTS, and Lip-Sync backend.",
    lifespan=lifespan,
)

_DEFAULT_ALLOWED_ORIGINS = [
    "https://voice-forge.in",
    "https://www.voice-forge.in",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_DEFAULT_ALLOWED_ORIGIN_REGEX = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"
_env_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
# Filter out literal "*" so allow_credentials=True never hits a wildcard credential conflict
ALLOWED_ORIGINS = (
    [origin.strip().rstrip("/") for origin in _env_origins.split(",") if origin.strip() and origin.strip() != "*"]
    if _env_origins
    else _DEFAULT_ALLOWED_ORIGINS
)
if not ALLOWED_ORIGINS:
    ALLOWED_ORIGINS = _DEFAULT_ALLOWED_ORIGINS
ALLOWED_ORIGIN_REGEX = os.getenv("ALLOWED_ORIGIN_REGEX", _DEFAULT_ALLOWED_ORIGIN_REGEX).strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=ALLOWED_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _public_base_url(request: Request) -> str:
    """Resolve external https:// base URL behind reverse proxies like Hugging Face Spaces."""
    proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    if proto and host:
        return f"{proto}://{host}".rstrip("/")
    return str(request.base_url).rstrip("/")

app.mount("/outputs", StaticFiles(directory=str(OUTPUTS_DIR)), name="outputs")
SEPARATED_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/separated", StaticFiles(directory=str(SEPARATED_DIR)), name="separated")
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

_SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def _verify_ai_engine_auth(request: Request) -> None:
    """Verify X-API-Key or Authorization: Bearer token for RVC upload/conversion routes."""
    expected = get_ai_engine_api_token()
    require_auth = os.getenv("REQUIRE_RVC_AUTH", "0").strip() == "1"
    if require_auth and not expected:
        raise HTTPException(
            status_code=503,
            detail="RVC endpoint authentication is required but AI_ENGINE_API_TOKEN is not configured.",
        )
    if not expected:
        return

    provided = request.headers.get("x-api-key", "").strip()
    if not provided:
        auth_header = request.headers.get("authorization", "").strip()
        if auth_header.lower().startswith("bearer "):
            provided = auth_header[7:].strip()

    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: valid X-API-Key or Authorization Bearer token is required.",
        )


async def _read_upload_with_limit(upload: UploadFile, max_mb: int, label: str) -> bytes:
    """Stream-read an UploadFile in 1 MB chunks and abort immediately with HTTP 413 if oversized."""
    max_bytes = max_mb * 1024 * 1024
    chunk_size = 1024 * 1024
    buf = bytearray()
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"{label} exceeds the {max_mb} MB upload limit.",
            )
    return bytes(buf)


def _save_upload_to_disk(raw_bytes: bytes, original_filename: str | None) -> Path:
    """Persist an uploaded audio/video blob safely inside ai-engine/uploads/."""
    clean_name = _SAFE_NAME_RE.sub("_", Path(original_filename or "upload.wav").name)
    suffix = Path(clean_name).suffix.lower() or ".wav"
    upload_path = UPLOADS_DIR / f"up_{uuid.uuid4().hex[:10]}{suffix}"
    upload_path.write_bytes(raw_bytes)
    return upload_path


def _ensure_wav_bytes(input_path: Path, raw_bytes: bytes) -> bytes:
    """Convert non-WAV audio/video uploads to 48kHz PCM WAV via ffmpeg when needed."""
    if input_path.suffix.lower() == ".wav" and raw_bytes[:4] == b"RIFF":
        return raw_bytes
    ffmpeg_bin = _find_ffmpeg()
    if not ffmpeg_bin:
        if input_path.suffix.lower() == ".wav":
            return raw_bytes
        raise RuntimeError("ffmpeg is required to process non-WAV audio/video uploads.")
    wav_path = input_path.with_suffix(".converted.wav")
    proc = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-i",
            str(input_path),
            "-vn",
            "-acodec",
            "pcm_s16le",
            "-ar",
            str(TARGET_SAMPLE_RATE),
            "-ac",
            "1",
            str(wav_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not wav_path.exists():
        raise RuntimeError(f"ffmpeg audio extraction failed: {proc.stderr.strip()[:300]}")
    try:
        return wav_path.read_bytes()
    finally:
        wav_path.unlink(missing_ok=True)


def _apply_noise_reduction(input_wav: Path, output_wav: Path) -> str:
    """Lightweight noise reduction: uses DeepFilterNet if installed, else ffmpeg afftdn, else copy."""
    try:
        import importlib.util

        if importlib.util.find_spec("df") is not None:
            from df.enhance import enhance, init_df, load_audio, save_audio  # type: ignore[import-not-found]

            model, df_state, _ = init_df()
            audio, _ = load_audio(str(input_wav), sr=df_state.sr())
            enhanced = enhance(model, df_state, audio)
            save_audio(str(output_wav), enhanced, df_state.sr())
            return "deepfilternet"
    except Exception:
        pass

    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-i",
                str(input_wav),
                "-af",
                "highpass=f=80,lowpass=f=12000,afftdn=nf=-25",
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
            return "ffmpeg-afftdn"

    shutil.copyfile(input_wav, output_wav)
    return "demucs-only"


class JobConnectionManager:
    """Tracks WebSocket subscribers per job_id for real-time pipeline progress."""

    def __init__(self) -> None:
        self._jobs: dict[str, set[WebSocket]] = {}

    def connect(self, job_id: str, websocket: WebSocket) -> None:
        self._jobs.setdefault(job_id, set()).add(websocket)

    def disconnect_socket(self, websocket: WebSocket) -> None:
        empty_keys: list[str] = []
        for jid, sockets in self._jobs.items():
            sockets.discard(websocket)
            if not sockets:
                empty_keys.append(jid)
        for jid in empty_keys:
            self._jobs.pop(jid, None)

    async def send_to_job(self, job_id: str, payload: dict[str, Any]) -> None:
        sockets = list(self._jobs.get(job_id, ()))
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect_socket(ws)


ws_manager = JobConnectionManager()


async def emit_job_progress(
    job_id: str,
    stage: str,
    progress: int,
    message: str,
    extra: dict[str, Any] | None = None,
) -> None:
    """Helper to broadcast a structured progress update to any WebSocket watching job_id."""
    if not job_id:
        return
    payload: dict[str, Any] = {
        "job_id": job_id,
        "stage": stage,
        "progress": progress,
        "message": message,
    }
    if extra:
        payload.update(extra)
    await ws_manager.send_to_job(job_id, payload)


class SynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Dialogue text or Whisper transcript to synthesize.")
    voice_id: str = Field(..., min_length=1, description="Saved speaker voice_id from /clone-voice.")
    model: str = Field(default="auto", description="TTS backend: 'auto', 'xtts_v2', 'gemini', 'qwen3', or 'local'.")
    language: str = Field(default="en", description="Target synthesis language for XTTS v2 (e.g. 'en', 'hi', 'ja').")
    style_prompt: str = Field(default="", description="Emotion/style guidance (e.g. 'warm cinematic narrator').")
    tone: str = Field(default="", description="Optional tone override (e.g. 'calm', 'energetic').")
    pacing: str = Field(default="", description="Optional pacing guidance (e.g. 'slow', 'medium', 'fast').")
    pauses: str = Field(default="", description="Optional pause guidance (e.g. '0.4s between sentences').")
    bgm_path: str | None = Field(default=None, description="Optional path to Demucs no_vocals.wav stem.")
    bgm_volume: float = Field(default=0.25, ge=0.0, le=1.0, description="BGM mix level (0.0 to 1.0).")
    api_key: str | None = Field(default=None, description="Optional BYOK API key for cloud backends.")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "device": DEVICE,
        "compute_type": WHISPER_COMPUTE_TYPE,
        "target_sample_rate": TARGET_SAMPLE_RATE,
        "models": list(MODEL_REGISTRY.keys()),
        "cached_models": get_cached_models_status(),
        "preload": _PRELOAD_STATE,
        "max_concurrent_gpu_jobs": MAX_CONCURRENT_GPU_JOBS,
        "xtts_v2": get_xtts_status(),
        "rvc": get_rvc_status(),
        "rvc_security": {
            "auth_enabled": bool(get_ai_engine_api_token()),
            "require_auth": os.getenv("REQUIRE_RVC_AUTH", "0").strip() == "1",
            "rvc_models_dir": str(RVC_MODELS_DIR),
            "max_pth_mb": MAX_RVC_PTH_MB,
            "max_index_mb": MAX_RVC_INDEX_MB,
            "max_audio_mb": MAX_RVC_AUDIO_MB,
        },
        "lipsync": get_lipsync_status(),
        "audio_ai": get_audio_ai_status(),
        "video_ai": get_video_ai_status(),
        "storage": get_storage_status(),
    }


@app.get("/voices")
def get_voices():
    voices = list_voice_profiles()
    return {"count": len(voices), "voices": voices}


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(..., description="Audio or video file to transcribe with Faster-Whisper."),
    language: str = Form("", description="Optional language code (blank = auto-detect)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    active_job_id = job_id.strip()
    try:
        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        await emit_job_progress(active_job_id, "transcribing", 25, "Running Faster-Whisper (VAD enabled)...")
        suffix = upload_path.suffix or ".wav"
        async with _INFERENCE_SEMAPHORE:
            result = await asyncio.to_thread(transcribe_audio_bytes, audio_bytes, suffix, language or None)
        result["upload_file"] = upload_path.name
        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "Transcription complete.",
            extra={"transcription": result["transcription"]},
        )
        return result
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Transcription failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}") from exc


async def _run_stem_separation(
    request: Request,
    file: UploadFile,
    denoise: bool = False,
    multi_stem: bool = True,
    job_id: str = "",
) -> dict[str, Any]:
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio/video file is empty.")
    active_job_id = job_id.strip()
    t_start = time.perf_counter()
    try:
        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        await emit_job_progress(active_job_id, "separating", 15, "Preparing audio for cached Demucs isolation...")
        wav_bytes = await asyncio.to_thread(_ensure_wav_bytes, upload_path, audio_bytes)

        stem_id = f"sep_{uuid.uuid4().hex[:8]}"
        await emit_job_progress(
            active_job_id,
            "separating",
            40,
            f"Running Demucs ({DEMUCS_MODEL_NAME}, {'4-stem' if multi_stem else '2-stem'}) on {DEVICE}...",
        )
        async with _INFERENCE_SEMAPHORE:
            sep_info = await asyncio.to_thread(separate_stems_sync, wav_bytes, stem_id, multi_stem)

        vocals_path: Path = sep_info["vocals_path"]
        no_vocals_path: Path = sep_info["no_vocals_path"]
        stem_paths: dict[str, Path] = sep_info.get("stem_paths", {})
        out_dir = vocals_path.parent

        base_url = _public_base_url(request)
        response: dict[str, Any] = {
            "status": "separated",
            "stem_id": stem_id,
            "device": DEVICE,
            "upload_file": upload_path.name,
            "vocals_url": f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/vocals.wav",
            "no_vocals_url": f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/no_vocals.wav",
            "no_vocals_path": str(no_vocals_path),
            "sample_rate": TARGET_SAMPLE_RATE,
            "timings_ms": {
                "demucs_ms": sep_info["demucs_ms"],
                "total_ms": round((time.perf_counter() - t_start) * 1000, 1),
            },
        }
        for stem_name in ("drums", "bass", "other"):
            if stem_name in stem_paths:
                response[f"{stem_name}_url"] = f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/{stem_name}.wav"

        if denoise:
            await emit_job_progress(active_job_id, "separating", 80, "Enhancing vocals (DeepFilterNet / VoiceFixer / FFmpeg)...")
            denoised_path = out_dir / "vocals_clean.wav"
            dn_info = await asyncio.to_thread(enhance_speech_sync, vocals_path, denoised_path, "auto")
            response["denoised_url"] = f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/vocals_clean.wav"
            response["denoise_backend"] = dn_info["backend_used"]
            response["timings_ms"]["denoise_ms"] = dn_info["denoise_ms"]
            response["timings_ms"]["total_ms"] = round((time.perf_counter() - t_start) * 1000, 1)

        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "Vocal & BGM isolation complete.",
            extra={"audio_url": response.get("denoised_url") or response["vocals_url"]},
        )
        return response
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Stem separation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Stem separation failed: {exc}") from exc


@app.post("/separate")
async def separate_stems(
    request: Request,
    file: UploadFile = File(..., description="Audio/video file to separate into vocals and no_vocals stems."),
    denoise: bool = Form(False, description="Optionally run noise cancellation/enhancement on isolated vocals."),
    multi_stem: bool = Form(True, description="Also export 4 Demucs v4 stems (drums, bass, other)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    return await _run_stem_separation(request=request, file=file, denoise=denoise, multi_stem=multi_stem, job_id=job_id)


@app.post("/isolate-voice")
async def isolate_voice(
    request: Request,
    file: UploadFile = File(..., description="Audio/video file to isolate clean vocals from BGM/noise."),
    denoise: bool = Form(True, description="Run noise cancellation/enhancement on isolated vocals."),
    multi_stem: bool = Form(True, description="Also export 4 Demucs v4 stems (drums, bass, other)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    return await _run_stem_separation(request=request, file=file, denoise=denoise, multi_stem=multi_stem, job_id=job_id)


@app.post("/denoise")
async def denoise_audio(
    request: Request,
    file: UploadFile = File(..., description="Audio or video file to remove background noise from."),
    mode: str = Form("auto", description="Enhancement backend: 'auto', 'deepfilternet', 'voicefixer', or 'ffmpeg'."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Noise cancellation & speech enhancement (DeepFilterNet / VoiceFixer / FFmpeg afftdn)."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio/video file is empty.")
    active_job_id = job_id.strip() or f"dn_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    try:
        await emit_job_progress(active_job_id, "separating", 20, "Preparing audio for noise cancellation...")
        upload_path = _save_upload_to_disk(raw_bytes, file.filename)
        wav_bytes = await asyncio.to_thread(_ensure_wav_bytes, upload_path, raw_bytes)
        tmp_in = UPLOADS_DIR / f"dn_in_{uuid.uuid4().hex[:8]}.wav"
        tmp_in.write_bytes(wav_bytes)
        out_name = f"denoised_{uuid.uuid4().hex[:8]}.wav"
        out_path = OUTPUTS_DIR / out_name
        try:
            await emit_job_progress(active_job_id, "separating", 60, f"Running speech enhancement ({mode})...")
            async with _INFERENCE_SEMAPHORE:
                info = await asyncio.to_thread(enhance_speech_sync, tmp_in, out_path, mode)
        finally:
            tmp_in.unlink(missing_ok=True)
        upload = upload_artifact(out_path, f"denoised/{out_name}", f"{base_url}/outputs/{out_name}")
        await emit_job_progress(active_job_id, "done", 100, "Noise cleanup complete.", extra={"audio_url": upload["url"]})
        return {
            "status": "denoised",
            "job_id": active_job_id,
            "audio_url": upload["url"],
            "backend_used": info["backend_used"],
            "denoise_ms": info["denoise_ms"],
            "storage_backend": upload["storage_backend"],
            "sample_rate": TARGET_SAMPLE_RATE,
        }
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Denoise failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Denoise failed: {exc}") from exc


@app.post("/generate-music")
async def generate_music(
    request: Request,
    prompt: str = Form(..., description="Text prompt describing music (e.g. 'Sad piano music for 10 seconds')."),
    duration_sec: float = Form(10.0, description="Duration in seconds (2 to 30)."),
    backend: str = Form("auto", description="Music generation backend: 'auto', 'musicgen', or 'synth'."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Prompt-based AI background music generation (Meta MusicGen on GPU or mood-matched synth fallback)."""
    clean_prompt = prompt.strip()
    if not clean_prompt:
        raise HTTPException(status_code=400, detail="Music prompt cannot be empty.")
    active_job_id = job_id.strip() or f"mg_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    try:
        await emit_job_progress(active_job_id, "cloning", 35, "Generating AI background music...")
        out_name = f"music_{uuid.uuid4().hex[:8]}.wav"
        out_path = OUTPUTS_DIR / out_name
        async with _INFERENCE_SEMAPHORE:
            info = await asyncio.to_thread(generate_music_sync, clean_prompt, out_path, duration_sec, backend)
        upload = upload_artifact(out_path, f"music/{out_name}", f"{base_url}/outputs/{out_name}")
        response: dict[str, Any] = {
            "status": "generated",
            "job_id": active_job_id,
            "audio_url": upload["url"],
            "prompt": clean_prompt,
            "backend_used": info["backend_used"],
            "duration_sec": info["duration_sec"],
            "sample_rate": info["sample_rate"],
            "music_ms": info["music_ms"],
            "storage_backend": upload["storage_backend"],
        }
        if info.get("note"):
            response["note"] = info["note"]
        await emit_job_progress(active_job_id, "done", 100, "AI music ready.", extra={"audio_url": upload["url"]})
        return response
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Music generation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Music generation failed: {exc}") from exc


@app.post("/replace-audio")
async def replace_audio(
    request: Request,
    file: UploadFile = File(..., description="Source audio or video file."),
    music_prompt: str = Form("", description="Optional prompt for new AI BGM (e.g. 'Sad piano music for 10 seconds')."),
    replacement_text: str = Form("", description="Optional new dialogue text to synthesize and replace vocals."),
    voice_id: str = Form("", description="Optional voice_id for replacement_text TTS."),
    denoise_vocals: bool = Form(True, description="Enhance isolated vocals with DeepFilterNet/VoiceFixer/FFmpeg."),
    bgm_volume: float = Form(0.28, description="Final BGM mix volume (0.0 to 1.5)."),
    music_duration_sec: float = Form(10.0, description="Duration for generated AI BGM in seconds."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """5-step integrated pipeline: Upload -> Demucs 4-stem Isolate -> Enhance Vocals -> Prompt AI Music/TTS -> FFmpeg Mix."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio/video file is empty.")
    active_job_id = job_id.strip() or f"ra_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    t_total = time.perf_counter()
    timings_ms: dict[str, float] = {}

    video_exts = {".mp4", ".mov", ".mkv", ".webm", ".avi"}
    try:
        # 1. Upload
        await emit_job_progress(active_job_id, "separating", 10, "Step 1/5: Saving uploaded media...")
        upload_path = _save_upload_to_disk(raw_bytes, file.filename)
        is_video = upload_path.suffix.lower() in video_exts
        wav_bytes = await asyncio.to_thread(_ensure_wav_bytes, upload_path, raw_bytes)

        # 2. Isolate (Demucs 4-stem)
        stem_id = f"ra_{uuid.uuid4().hex[:8]}"
        await emit_job_progress(active_job_id, "separating", 30, "Step 2/5: Isolating 4 stems with Demucs v4...")
        async with _INFERENCE_SEMAPHORE:
            sep_info = await asyncio.to_thread(separate_stems_sync, wav_bytes, stem_id, True)
        timings_ms["demucs_ms"] = float(sep_info["demucs_ms"])

        vocals_path: Path = sep_info["vocals_path"]
        bgm_path: Path = sep_info["no_vocals_path"]
        stem_paths: dict[str, Path] = sep_info.get("stem_paths", {})
        stems_urls: dict[str, str] = {
            name: f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/{path.name}"
            for name, path in stem_paths.items()
        }

        # 3. Enhance Vocals
        final_vocals_path = vocals_path
        denoise_backend = "skipped"
        if denoise_vocals:
            await emit_job_progress(active_job_id, "separating", 50, "Step 3/5: Cleaning vocals (noise cancellation)...")
            clean_path = vocals_path.parent / "vocals_clean.wav"
            dn_info = await asyncio.to_thread(enhance_speech_sync, vocals_path, clean_path, "auto")
            denoise_backend = dn_info["backend_used"]
            timings_ms["denoise_ms"] = float(dn_info["denoise_ms"])
            final_vocals_path = clean_path
            stems_urls["vocals_clean"] = f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/vocals_clean.wav"

        # 4. Process / Prompt (AI Music replacement and/or Voice TTS replacement)
        music_backend: str | None = None
        tts_backend: str | None = None
        if music_prompt.strip():
            await emit_job_progress(active_job_id, "cloning", 65, "Step 4/5: Generating replacement AI music...")
            gen_music_path = OUTPUTS_DIR / f"ra_bgm_{uuid.uuid4().hex[:8]}.wav"
            async with _INFERENCE_SEMAPHORE:
                m_info = await asyncio.to_thread(generate_music_sync, music_prompt.strip(), gen_music_path, music_duration_sec, "auto")
            music_backend = m_info["backend_used"]
            timings_ms["music_ms"] = float(m_info["music_ms"])
            bgm_path = gen_music_path
            stems_urls["generated_bgm"] = f"{base_url}/outputs/{gen_music_path.name}"

        if replacement_text.strip() and voice_id.strip():
            await emit_job_progress(active_job_id, "cloning", 75, "Step 4/5: Synthesizing replacement vocals...")
            t_tts = time.perf_counter()
            tts_res = await run_tts_pipeline(text=replacement_text.strip(), voice_id=voice_id.strip(), model="auto")
            timings_ms["tts_ms"] = round((time.perf_counter() - t_tts) * 1000, 1)
            tts_backend = tts_res["backend_used"]
            final_vocals_path = Path(tts_res["output_path"])
            stems_urls["replaced_vocals"] = f"{base_url}{tts_res['wav_url']}"

        # 5. Mix via FFmpeg
        await emit_job_progress(active_job_id, "exporting", 88, "Step 5/5: Mixing final vocals, BGM & media via FFmpeg...")
        out_ext = ".mp4" if is_video else ".wav"
        out_name = f"replaced_{uuid.uuid4().hex[:8]}{out_ext}"
        out_path = OUTPUTS_DIR / out_name
        await asyncio.to_thread(
            merge_media_with_ffmpeg,
            final_vocals_path,
            out_path,
            upload_path if is_video else None,
            bgm_path,
            bgm_volume,
            1.0,
        )
        upload = upload_artifact(out_path, f"replaced/{out_name}", f"{base_url}/outputs/{out_name}")
        timings_ms["total_ms"] = round((time.perf_counter() - t_total) * 1000, 1)

        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "5-step AI audio replacement complete.",
            extra={"audio_url": upload["url"]},
        )
        return {
            "status": "replaced",
            "job_id": active_job_id,
            "output_url": upload["url"],
            "media_type": "video/mp4" if is_video else "audio/wav",
            "stems": stems_urls,
            "denoise_backend": denoise_backend,
            "music_backend": music_backend,
            "tts_backend": tts_backend,
            "storage_backend": upload["storage_backend"],
            "sample_rate": TARGET_SAMPLE_RATE,
            "timings_ms": timings_ms,
        }
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Replace-audio pipeline failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Replace-audio pipeline failed: {exc}") from exc


@app.post("/detect-scenes")
async def detect_scenes(
    file: UploadFile = File(..., description="Video file for PySceneDetect / FFmpeg scene-cut detection."),
    threshold: float = Form(27.0, description="Scene change sensitivity threshold (lower = more cuts)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Detect scene cuts via PySceneDetect (ContentDetector) or FFmpeg scene filter fallback."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded video file is empty.")
    active_job_id = job_id.strip() or f"sc_{uuid.uuid4().hex[:10]}"
    try:
        await emit_job_progress(active_job_id, "separating", 25, "Scanning video for scene cuts...")
        upload_path = _save_upload_to_disk(raw_bytes, file.filename or "video.mp4")
        async with _INFERENCE_SEMAPHORE:
            result = await asyncio.to_thread(detect_scene_cuts_sync, upload_path, threshold)
        result["status"] = "detected"
        result["job_id"] = active_job_id
        await emit_job_progress(active_job_id, "done", 100, f"Detected {len(result['scenes'])} scenes.")
        return result
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Scene detection failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Scene detection failed: {exc}") from exc


@app.post("/analyze-video")
async def analyze_video(
    file: UploadFile = File(..., description="Video file for Florence-2-base visual recognition / captioning."),
    task: str = Form("<MORE_DETAILED_CAPTION>", description="Florence-2 vision prompt task."),
    max_frames: int = Form(4, description="Maximum evenly spaced frames to analyze (1 to 8)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Video recognition & frame captioning via Florence-2-base (Colab T4 GPU ready stub fallback)."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded video file is empty.")
    active_job_id = job_id.strip() or f"va_{uuid.uuid4().hex[:10]}"
    try:
        await emit_job_progress(active_job_id, "intent", 25, "Extracting keyframes for Florence-2 analysis...")
        upload_path = _save_upload_to_disk(raw_bytes, file.filename or "video.mp4")
        async with _INFERENCE_SEMAPHORE:
            result = await asyncio.to_thread(recognize_video_scenes_sync, upload_path, task, max_frames)
        result["status"] = "analyzed"
        result["job_id"] = active_job_id
        await emit_job_progress(active_job_id, "done", 100, f"Analyzed {result['frames_analyzed']} frame(s).")
        return result
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Video analysis failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Video analysis failed: {exc}") from exc


@app.post("/clone-voice")
async def clone_voice(
    file: UploadFile = File(..., description="Clean 5-15s reference audio/video file."),
    voice_name: str = Form("Custom Voice", description="Display name for the cloned voice profile."),
    reference_transcript: str = Form("", description="Exact transcript of the reference audio for zero-shot cloning."),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded reference file is empty.")

    try:
        upload_path = _save_upload_to_disk(raw_bytes, file.filename)
        wav_bytes = _ensure_wav_bytes(upload_path, raw_bytes)
        profile = extract_speaker_profile(
            wav_bytes=wav_bytes,
            voice_name=voice_name,
            reference_transcript=reference_transcript,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to process reference audio: {exc}") from exc

    return {"status": "cloned", "profile": profile}


@app.get("/rvc/models")
def get_rvc_models():
    """List installed RVC .pth voice conversion models and runtime status."""
    models = list_rvc_models()
    return {"count": len(models), "models": models, "status": get_rvc_status()}


@app.post("/rvc/upload-model")
async def upload_rvc_model(
    request: Request,
    pth_file: UploadFile = File(..., description="Trained RVC .pth voice model file."),
    index_file: UploadFile | None = File(None, description="Optional matching RVC .index retrieval file."),
    model_name: str = Form("Custom RVC Voice", description="Display name for the uploaded RVC model."),
):
    """Upload a custom RVC .pth (and optional .index) model into RVC_MODELS_DIR with auth & size limits."""
    _verify_ai_engine_auth(request)
    pth_bytes = await _read_upload_with_limit(pth_file, MAX_RVC_PTH_MB, "RVC .pth model")
    index_bytes = (
        await _read_upload_with_limit(index_file, MAX_RVC_INDEX_MB, "RVC .index file")
        if index_file is not None
        else None
    )
    try:
        meta = save_rvc_model(
            pth_bytes=pth_bytes,
            pth_filename=pth_file.filename or "voice.pth",
            model_name=model_name,
            index_bytes=index_bytes if index_bytes else None,
            index_filename=index_file.filename if index_file is not None else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save RVC model: {exc}") from exc
    return {"status": "uploaded", "model": meta}


@app.post("/convert-voice")
async def convert_voice(
    request: Request,
    file: UploadFile = File(..., description="Source vocal audio/video file to convert."),
    model_id: str = Form("", description="Optional RVC model_id from GET /rvc/models."),
    pitch_shift: int = Form(0, description="Pitch shift in semitones (-12 to +12)."),
    f0_method: str = Form("rmvpe", description="F0 extraction method: rmvpe, crepe, harvest, or pm."),
    index_rate: float = Form(0.65, description="Retrieval index influence (0.0 to 1.0)."),
    protect: float = Form(0.33, description="Consonant/breath protection (0.0 to 0.5)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Convert vocals into a target RVC voice model (with auth, size limits & FFmpeg fallback)."""
    _verify_ai_engine_auth(request)
    raw_bytes = await _read_upload_with_limit(file, MAX_RVC_AUDIO_MB, "Audio/video file")
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio/video file is empty.")
    active_job_id = job_id.strip() or f"rvc_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    try:
        await emit_job_progress(active_job_id, "cloning", 20, "Preparing audio for RVC voice conversion...")
        upload_path = _save_upload_to_disk(raw_bytes, file.filename)
        wav_bytes = await asyncio.to_thread(_ensure_wav_bytes, upload_path, raw_bytes)
        tmp_in = UPLOADS_DIR / f"rvc_in_{uuid.uuid4().hex[:8]}.wav"
        tmp_in.write_bytes(wav_bytes)
        out_name = f"rvc_{uuid.uuid4().hex[:8]}.wav"
        out_path = OUTPUTS_DIR / out_name
        try:
            await emit_job_progress(active_job_id, "cloning", 55, f"Running RVC conversion ({f0_method}, pitch {pitch_shift:+d}st)...")
            async with _INFERENCE_SEMAPHORE:
                info = await asyncio.to_thread(
                    convert_voice_rvc_sync,
                    tmp_in,
                    out_path,
                    model_id or None,
                    pitch_shift,
                    f0_method,
                    index_rate,
                    protect,
                )
        finally:
            tmp_in.unlink(missing_ok=True)
        upload = upload_artifact(out_path, f"rvc/{out_name}", f"{base_url}/outputs/{out_name}")
        await emit_job_progress(active_job_id, "done", 100, "RVC voice conversion complete.", extra={"audio_url": upload["url"]})
        return {
            "status": "converted",
            "job_id": active_job_id,
            "audio_url": upload["url"],
            "backend_used": info["backend_used"],
            "model_id": info["model_id"],
            "pitch_shift": info["pitch_shift"],
            "f0_method": info["f0_method"],
            "rvc_ms": info["rvc_ms"],
            "storage_backend": upload["storage_backend"],
            "sample_rate": info["sample_rate"],
            "note": info.get("note"),
        }
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"RVC conversion failed: {exc}")
        raise HTTPException(status_code=500, detail=f"RVC conversion failed: {exc}") from exc


@app.post("/synthesize")
async def synthesize(payload: SynthesizeRequest, request: Request):
    try:
        result = await run_tts_pipeline(
            text=payload.text,
            voice_id=payload.voice_id,
            model=payload.model,
            style_prompt=payload.style_prompt,
            tone=payload.tone,
            pacing=payload.pacing,
            pauses=payload.pauses,
            bgm_path=payload.bgm_path,
            bgm_volume=payload.bgm_volume,
            api_key_override=payload.api_key,
            language=payload.language,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Synthesis failed: {exc}") from exc

    base_url = _public_base_url(request)
    result["wav_url"] = f"{base_url}{result['wav_url']}"
    return result


@app.post("/process-voice")
async def process_voice(
    request: Request,
    file: UploadFile = File(..., description="Audio recording to transcribe, understand, and respond to."),
    voice_id: str = Form("", description="Optional voice_id from ai-engine/voices/ (defaults to first saved voice)."),
    model: str = Form("auto", description="TTS backend: 'auto', 'gemini', 'qwen3', or 'local'."),
    language: str = Form("", description="Optional language hint for Whisper (blank = auto-detect)."),
    bgm_path: str = Form("", description="Optional path to Demucs no_vocals.wav stem."),
    bgm_volume: float = Form(0.25, description="BGM mix level (0.0 to 1.0)."),
    separate_bgm: bool = Form(False, description="Run Demucs BGM separation in parallel with Whisper STT."),
    api_key: str = Form("", description="Optional BYOK API key for cloud TTS."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    active_job_id = job_id.strip() or f"job_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)

    async def _on_progress(stage: str, progress: int, message: str) -> None:
        if stage != "done":
            await emit_job_progress(active_job_id, stage, progress, message)

    try:
        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        async with _INFERENCE_SEMAPHORE:
            result = await process_voice_pipeline(
                audio_bytes=audio_bytes,
                filename=upload_path.name,
                voice_id=voice_id or None,
                model=model,
                language=language or None,
                bgm_path=bgm_path or None,
                bgm_volume=bgm_volume,
                api_key_override=api_key or None,
                separate_bgm=separate_bgm,
                on_progress=_on_progress,
            )
        result["upload_file"] = upload_path.name
    except FileNotFoundError as exc:
        await emit_job_progress(active_job_id, "error", 0, str(exc))
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        await emit_job_progress(active_job_id, "error", 0, str(exc))
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Voice processing failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Voice processing failed: {exc}") from exc

    result["audio_url"] = f"{base_url}{result['audio_url']}"
    result["job_id"] = active_job_id
    await emit_job_progress(
        active_job_id,
        "done",
        100,
        "48kHz voice output ready.",
        extra={
            "audio_url": result["audio_url"],
            "transcription": result["transcription"],
            "intent": result["intent"],
            "voice_id": result["voice_id"],
        },
    )
    return result


@app.post("/export-dub")
async def export_dub(
    request: Request,
    dub_audio: UploadFile = File(..., description="Dubbed voice audio file (WAV/MP3/WebM/etc.)."),
    video: UploadFile | None = File(None, description="Optional original video file to merge dubbed audio onto."),
    bgm_audio: UploadFile | None = File(None, description="Optional background music stem (e.g. Demucs no_vocals.wav)."),
    bgm_path: str = Form("", description="Optional server-side path to Demucs no_vocals.wav stem."),
    bgm_volume: float = Form(0.25, description="BGM mix volume (0.0 to 1.5)."),
    dub_volume: float = Form(1.0, description="Dubbed voice volume (0.0 to 2.0)."),
    target_duration_sec: float = Form(0.0, description="Optional target duration in seconds for pitch-preserving time-stretch sync."),
    segments_json: str = Form("", description="Optional JSON array of {start, end, text} subtitle segments."),
    auto_subtitles: bool = Form(True, description="Auto-generate SRT subtitles via Faster-Whisper if segments_json is blank."),
    language: str = Form("", description="Optional Whisper language hint for auto_subtitles."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """Zero-friction export: merge video + dubbing + BGM stem via FFmpeg, generate SRT, and upload to storage."""
    dub_bytes = await dub_audio.read()
    if not dub_bytes:
        raise HTTPException(status_code=400, detail="Uploaded dub_audio file is empty.")

    active_job_id = job_id.strip() or f"exp_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)

    try:
        await emit_job_progress(active_job_id, "exporting", 10, "Saving uploaded media for export...")
        dub_path = _save_upload_to_disk(dub_bytes, dub_audio.filename)

        video_path: Path | None = None
        if video is not None:
            video_bytes = await video.read()
            if video_bytes:
                video_path = _save_upload_to_disk(video_bytes, video.filename)

        resolved_bgm_path: Path | None = None
        if bgm_audio is not None:
            bgm_bytes = await bgm_audio.read()
            if bgm_bytes:
                resolved_bgm_path = _save_upload_to_disk(bgm_bytes, bgm_audio.filename)
        elif bgm_path.strip():
            candidate = Path(bgm_path.strip())
            if candidate.exists() and candidate.is_file():
                resolved_bgm_path = candidate

        # 1. Build or transcribe SRT subtitles
        segments: list[dict[str, Any]] = []
        if segments_json.strip():
            parsed = json.loads(segments_json)
            if isinstance(parsed, list):
                segments = parsed
        elif auto_subtitles:
            await emit_job_progress(active_job_id, "transcribing", 35, "Generating SRT subtitles with Faster-Whisper...")
            stt = transcribe_audio_bytes(dub_bytes, suffix=dub_path.suffix or ".wav", language=language or None)
            segments = stt.get("segments") or []

        export_id = uuid.uuid4().hex[:8]
        srt_filename = f"export_{export_id}.srt"
        srt_path = OUTPUTS_DIR / srt_filename
        srt_content = write_srt_file(segments, srt_path)

        # 2. FFmpeg merge (video + dub + BGM stem -> MP4, or audio-only -> 48kHz WAV)
        await emit_job_progress(active_job_id, "exporting", 65, "Merging dubbing, BGM stem, and media with FFmpeg...")
        out_ext = ".mp4" if video_path is not None else ".wav"
        media_filename = f"export_{export_id}{out_ext}"
        media_path = OUTPUTS_DIR / media_filename
        merge_media_with_ffmpeg(
            dub_audio_path=dub_path,
            output_path=media_path,
            video_path=video_path,
            bgm_path=resolved_bgm_path,
            bgm_volume=bgm_volume,
            dub_volume=dub_volume,
            target_duration_sec=target_duration_sec if target_duration_sec > 0 else None,
        )

        # 3. Upload to Object Storage (S3/R2/GCS) if configured, else serve locally
        await emit_job_progress(active_job_id, "exporting", 90, "Finalizing export URLs...")
        media_upload = upload_artifact(media_path, f"exports/{media_filename}", f"{base_url}/outputs/{media_filename}")
        srt_upload = upload_artifact(srt_path, f"exports/{srt_filename}", f"{base_url}/outputs/{srt_filename}")

        response: dict[str, Any] = {
            "status": "exported",
            "job_id": active_job_id,
            "media_type": "video/mp4" if video_path is not None else "audio/wav",
            "output_url": media_upload["url"],
            "srt_url": srt_upload["url"],
            "srt_content": srt_content,
            "subtitle_count": len([s for s in segments if str(s.get("text", "")).strip()]),
            "storage_backend": media_upload["storage_backend"],
            "sample_rate": TARGET_SAMPLE_RATE,
        }
        if media_upload.get("storage_warning"):
            response["storage_warning"] = media_upload["storage_warning"]

        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "Export ready with SRT subtitles.",
            extra={"audio_url": response["output_url"]},
        )
        return response
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Export failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Export failed: {exc}") from exc


@app.post("/lip-sync")
async def lip_sync(
    request: Request,
    video: UploadFile = File(..., description="Source video file (MP4/WebM/MOV) whose lips should sync to audio."),
    audio: UploadFile = File(..., description="Target dubbed/cloned voice audio file (WAV/MP3/WebM)."),
    engine: str = Form("wav2lip", description="Lip-sync engine: 'wav2lip', 'liveportrait', or 'sadtalker'."),
    upscale: str = Form("auto", description="Post-processing: 'auto', 'realesrgan', 'codeformer', or 'none'."),
    enhance_face: bool = Form(True, description="Apply face/lip sharpening post-processing."),
    resize_factor: int = Form(2, description="Wav2Lip resize factor (2=3x faster GPU render, 1=full res)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """AI Lip-Sync pipeline: Wav2Lip / LivePortrait / SadTalker -> Real-ESRGAN / CodeFormer -> fast high-bitrate MP4."""
    video_bytes = await video.read()
    audio_bytes = await audio.read()
    if not video_bytes or not audio_bytes:
        raise HTTPException(status_code=400, detail="Both video and audio files are required.")

    active_job_id = job_id.strip() or f"ls_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    t_start = time.perf_counter()

    async def _on_ls_progress(stage: str, progress: int, message: str) -> None:
        await emit_job_progress(active_job_id, stage, progress, message)

    try:
        await emit_job_progress(active_job_id, "lipsync", 10, "Saving source video and dubbed audio...")
        video_path = _save_upload_to_disk(video_bytes, video.filename or "source.mp4")
        audio_path = _save_upload_to_disk(audio_bytes, audio.filename or "dub.wav")

        out_filename = f"lipsync_{uuid.uuid4().hex[:8]}.mp4"
        out_path = OUTPUTS_DIR / out_filename

        async with _INFERENCE_SEMAPHORE:
            ls_result = await run_lipsync_pipeline(
                video_path=video_path,
                audio_path=audio_path,
                output_mp4=out_path,
                engine=engine,
                upscale=upscale,
                enhance_face=enhance_face,
                resize_factor=resize_factor,
                on_progress=_on_ls_progress,
            )

        upload = upload_artifact(out_path, f"lipsync/{out_filename}", f"{base_url}/outputs/{out_filename}")
        total_ms = round((time.perf_counter() - t_start) * 1000, 1)
        logger.info(
            "[timing] POST /lip-sync engine=%s encoder=%s total_ms=%.1f",
            ls_result["engine_used"],
            ls_result.get("encoder_used"),
            total_ms,
        )
        response: dict[str, Any] = {
            "status": "lip_synced",
            "job_id": active_job_id,
            "video_url": upload["url"],
            "engine_used": ls_result["engine_used"],
            "postprocess_used": ls_result["postprocess_used"],
            "encoder_used": ls_result.get("encoder_used", "libx264-veryfast"),
            "device": ls_result["device"],
            "storage_backend": upload["storage_backend"],
            "sample_rate": ls_result["sample_rate"],
            "timings_ms": {"total_ms": total_ms},
        }
        if ls_result.get("note"):
            response["note"] = ls_result["note"]

        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "High-bitrate lip-synced MP4 ready.",
            extra={"audio_url": response["video_url"]},
        )
        return response
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Lip-sync failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lip-sync failed: {exc}") from exc


@app.post("/translate-dub")
async def translate_dub(
    request: Request,
    file: UploadFile = File(..., description="Audio/video file or 2-5s chunk to transcribe and translate."),
    target_language: str = Form("Hindi", description="Target dubbing language (e.g. Hindi, English, Spanish, Japanese)."),
    source_language: str = Form("", description="Optional source language code (blank = auto-detect)."),
    voice_id: str = Form("", description="Optional saved voice_id to also synthesize dubbed 48kHz audio."),
    model: str = Form("auto", description="TTS backend: 'auto', 'gemini', 'qwen3', or 'local'."),
    provider: str = Form("auto", description="Translation LLM provider: 'auto', 'gemini', 'openai', or 'local'."),
    separate_bgm: bool = Form(False, description="Run Demucs BGM separation in parallel with Whisper STT."),
    api_key: str = Form("", description="Optional BYOK API key for translation/TTS."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """End-to-end live dubbing pipeline: parallel Whisper STT (+ optional Demucs) -> LLM Translation -> Cloned TTS."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    active_job_id = job_id.strip() or f"tr_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)
    t_total = time.perf_counter()
    timings_ms: dict[str, float] = {}

    try:
        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        suffix = upload_path.suffix or ".wav"
        no_vocals_url: str | None = None
        no_vocals_path: str | None = None

        async with _INFERENCE_SEMAPHORE:
            if separate_bgm:
                await emit_job_progress(
                    active_job_id,
                    "transcribing",
                    25,
                    "Running Faster-Whisper STT & Demucs BGM separation in parallel...",
                )
                wav_bytes = await asyncio.to_thread(_ensure_wav_bytes, upload_path, audio_bytes)
                stem_id = f"tr_{uuid.uuid4().hex[:8]}"
                stt, sep_info = await asyncio.gather(
                    asyncio.to_thread(transcribe_audio_bytes, audio_bytes, suffix, source_language or None),
                    asyncio.to_thread(separate_stems_sync, wav_bytes, stem_id),
                )
                timings_ms["whisper_ms"] = float(stt.get("whisper_ms", 0.0))
                timings_ms["demucs_ms"] = float(sep_info.get("demucs_ms", 0.0))
                no_vocals_path = str(sep_info["no_vocals_path"])
                no_vocals_url = f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/no_vocals.wav"
            else:
                await emit_job_progress(active_job_id, "transcribing", 25, "Transcribing audio with Faster-Whisper (VAD)...")
                stt = await asyncio.to_thread(transcribe_audio_bytes, audio_bytes, suffix, source_language or None)
                timings_ms["whisper_ms"] = float(stt.get("whisper_ms", 0.0))

        await emit_job_progress(active_job_id, "intent", 55, f"Translating dialogue into {target_language}...")
        t_tr = time.perf_counter()
        tr = await translate_text(
            text=stt["transcription"],
            target_language=target_language,
            source_language=stt.get("language") or source_language or "auto",
            api_key=api_key or None,
            provider=provider,
        )
        timings_ms["translate_ms"] = round((time.perf_counter() - t_tr) * 1000, 1)

        result: dict[str, Any] = {
            "status": "translated",
            "job_id": active_job_id,
            "transcription": stt["transcription"],
            "source_language": stt.get("language") or source_language or "auto",
            "target_language": target_language,
            "translated_text": tr["translated_text"],
            "translator_backend": tr["translator_backend"],
            "segments": stt.get("segments", []),
        }
        if no_vocals_url:
            result["no_vocals_url"] = no_vocals_url
            result["no_vocals_path"] = no_vocals_path

        if voice_id.strip() and tr["translated_text"].strip():
            await emit_job_progress(active_job_id, "cloning", 80, f"Synthesizing dubbed voice ({voice_id.strip()})...")
            t_tts = time.perf_counter()
            tts = await run_tts_pipeline(
                text=tr["translated_text"],
                voice_id=voice_id.strip(),
                model=model,
                bgm_path=no_vocals_path,
                api_key_override=api_key or None,
                language=target_language,
            )
            timings_ms["tts_ms"] = round((time.perf_counter() - t_tts) * 1000, 1)
            result["audio_url"] = f"{base_url}{tts['wav_url']}"
            result["tts_backend"] = tts["backend_used"]
            result["duration_sec"] = tts["duration_sec"]
            result["sample_rate"] = tts["sample_rate"]

        timings_ms["total_ms"] = round((time.perf_counter() - t_total) * 1000, 1)
        result["timings_ms"] = timings_ms
        logger.info("[timing] POST /translate-dub timings_ms=%s", timings_ms)

        await emit_job_progress(
            active_job_id,
            "done",
            100,
            "Translation & dubbing complete.",
            extra={
                "transcription": result["transcription"],
                "audio_url": result.get("audio_url"),
            },
        )
        return result
    except Exception as exc:
        await emit_job_progress(active_job_id, "error", 0, f"Translate-dub failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Translate-dub failed: {exc}") from exc


@app.post("/translate-dub/stream")
async def translate_dub_stream(
    request: Request,
    text: str = Form("", description="Optional script text to translate & stream sentence-by-sentence TTS."),
    file: UploadFile | None = File(None, description="Optional audio/video file to transcribe before streaming TTS."),
    target_language: str = Form("Hindi", description="Target dubbing language."),
    source_language: str = Form("", description="Optional source language code."),
    voice_id: str = Form("", description="Voice profile ID (defaults to first saved voice)."),
    model: str = Form("auto", description="TTS backend: 'auto', 'gemini', 'qwen3', or 'local'."),
    provider: str = Form("auto", description="Translation LLM provider."),
    api_key: str = Form("", description="Optional BYOK API key."),
):
    """Streaming NDJSON endpoint: emits each translated sentence's 48kHz WAV URL as soon as synthesized."""
    raw_bytes = await file.read() if file is not None else b""
    source_suffix = Path(file.filename or "audio.wav").suffix if file is not None else ".wav"
    base_url = _public_base_url(request)

    async def _event_stream() -> AsyncIterator[str]:
        t_start = time.perf_counter()
        script = text.strip()
        detected_lang = source_language or "auto"

        if not script and raw_bytes:
            async with _INFERENCE_SEMAPHORE:
                stt = await asyncio.to_thread(transcribe_audio_bytes, raw_bytes, source_suffix, source_language or None)
            script = stt["transcription"]
            detected_lang = stt.get("language") or detected_lang
            yield json.dumps({"type": "transcription", "text": script, "whisper_ms": stt.get("whisper_ms", 0)}) + "\n"

        if not script:
            yield json.dumps({"type": "error", "message": "No text or audible speech provided."}) + "\n"
            return

        t_tr = time.perf_counter()
        tr = await translate_text(
            text=script,
            target_language=target_language,
            source_language=detected_lang,
            api_key=api_key or None,
            provider=provider,
        )
        tr_ms = round((time.perf_counter() - t_tr) * 1000, 1)
        yield json.dumps({
            "type": "translation",
            "translated_text": tr["translated_text"],
            "translator_backend": tr["translator_backend"],
            "translate_ms": tr_ms,
        }) + "\n"

        selected_voice = voice_id.strip()
        if not selected_voice:
            profiles = list_voice_profiles()
            if profiles:
                selected_voice = profiles[0]["voice_id"]

        if selected_voice and tr["translated_text"].strip():
            async for chunk in stream_sentence_tts(
                text=tr["translated_text"],
                voice_id=selected_voice,
                model=model,
                api_key_override=api_key or None,
                language=target_language,
            ):
                chunk["wav_url"] = f"{base_url}{chunk['wav_url']}"
                yield json.dumps({"type": "sentence_audio", **chunk}) + "\n"

        yield json.dumps({
            "type": "done",
            "total_ms": round((time.perf_counter() - t_start) * 1000, 1),
        }) + "\n"

    return StreamingResponse(_event_stream(), media_type="application/x-ndjson")


@app.websocket("/ws/live-dub")
async def ws_live_dub(websocket: WebSocket):
    """Stream 2-5s MediaRecorder audio chunks for real-time Whisper transcription & LLM translation."""
    import base64

    await websocket.accept()
    target_language = "Hindi"
    source_language: str | None = None
    api_key: str | None = None
    provider = "auto"

    try:
        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                break

            raw_bytes: bytes | None = None
            suffix = ".webm"

            if message.get("text"):
                payload = json.loads(message["text"])
                if not isinstance(payload, dict):
                    continue
                if payload.get("target_language"):
                    target_language = str(payload["target_language"]).strip()
                if "source_language" in payload:
                    source_language = str(payload.get("source_language") or "").strip() or None
                if "api_key" in payload:
                    api_key = str(payload.get("api_key") or "").strip() or None
                if payload.get("provider"):
                    provider = str(payload["provider"]).strip()
                if payload.get("suffix"):
                    suffix = str(payload["suffix"]).strip() or ".webm"

                audio_b64 = payload.get("audio_b64")
                if not audio_b64:
                    await websocket.send_json({
                        "type": "configured",
                        "target_language": target_language,
                        "source_language": source_language or "auto",
                    })
                    continue
                raw_bytes = base64.b64decode(audio_b64)
            elif message.get("bytes"):
                raw_bytes = message["bytes"]

            if not raw_bytes:
                continue

            try:
                stt = transcribe_audio_bytes(raw_bytes, suffix=suffix, language=source_language)
                tr = await translate_text(
                    text=stt["transcription"],
                    target_language=target_language,
                    source_language=stt.get("language") or source_language or "auto",
                    api_key=api_key,
                    provider=provider,
                )
                await websocket.send_json({
                    "type": "chunk_result",
                    "transcription": stt["transcription"],
                    "translated_text": tr["translated_text"],
                    "source_language": stt.get("language") or "auto",
                    "target_language": target_language,
                    "translator_backend": tr["translator_backend"],
                })
            except Exception as exc:
                await websocket.send_json({"type": "error", "message": f"Chunk processing failed: {exc}"})
    except WebSocketDisconnect:
        return
    except Exception:
        return


@app.websocket("/ws/process")
async def ws_process(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            if not isinstance(payload, dict):
                await websocket.send_json({"stage": "error", "progress": 0, "message": "Invalid JSON payload."})
                continue

            job_id = str(payload.get("job_id") or f"job_{uuid.uuid4().hex[:10]}").strip()
            ws_manager.connect(job_id, websocket)

            audio_path_raw = str(payload.get("audio_path") or "").strip()
            if not audio_path_raw:
                await emit_job_progress(job_id, "connected", 0, f"Subscribed to job {job_id}")
                continue

            resolved_path = Path(audio_path_raw)
            if not resolved_path.is_absolute():
                resolved_path = (BASE_DIR / resolved_path).resolve()
            if not resolved_path.exists() or not resolved_path.is_file():
                await emit_job_progress(job_id, "error", 0, f"Audio file not found: {audio_path_raw}")
                continue

            async def _on_ws_progress(stage: str, progress: int, message: str) -> None:
                if stage != "done":
                    await emit_job_progress(job_id, stage, progress, message)

            try:
                result = await process_voice_pipeline(
                    audio_bytes=resolved_path.read_bytes(),
                    filename=resolved_path.name,
                    voice_id=str(payload.get("voice_id") or "") or None,
                    model=str(payload.get("model") or "auto"),
                    language=str(payload.get("language") or "") or None,
                    bgm_path=str(payload.get("bgm_path") or "") or None,
                    bgm_volume=float(payload.get("bgm_volume", 0.25)),
                    api_key_override=str(payload.get("api_key") or "") or None,
                    on_progress=_on_ws_progress,
                )
                host = websocket.headers.get("x-forwarded-host") or websocket.headers.get("host", "127.0.0.1:7860")
                fwd_proto = websocket.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
                scheme = "https" if (websocket.url.scheme == "wss" or fwd_proto == "https") else "http"
                full_audio_url = f"{scheme}://{host}{result['audio_url']}"
                await emit_job_progress(
                    job_id,
                    "done",
                    100,
                    "48kHz voice output ready.",
                    extra={
                        "audio_url": full_audio_url,
                        "transcription": result["transcription"],
                        "intent": result["intent"],
                        "voice_id": result["voice_id"],
                    },
                )
            except Exception as exc:
                await emit_job_progress(job_id, "error", 0, f"Processing failed: {exc}")
    except WebSocketDisconnect:
        ws_manager.disconnect_socket(websocket)
    except Exception:
        ws_manager.disconnect_socket(websocket)
