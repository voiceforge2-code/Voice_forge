"""FastAPI service for Voice & Dub Forge voice cloning and TTS synthesis."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
import uuid
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import (
    BASE_DIR,
    DEMUCS_MODEL_NAME,
    DEVICE,
    MODEL_REGISTRY,
    OUTPUTS_DIR,
    SEPARATED_DIR,
    TARGET_SAMPLE_RATE,
    UPLOADS_DIR,
    WHISPER_COMPUTE_TYPE,
)
from download_models import get_cached_models_status
from export_pipeline import merge_media_with_ffmpeg, write_srt_file
from lipsync_pipeline import get_lipsync_status, run_lipsync_pipeline
from storage import get_storage_status, upload_artifact
from tts_pipeline import extract_speaker_profile, list_voice_profiles, read_wav_bytes, resample_audio, run_tts_pipeline, save_wav_48khz
from voice_agent import process_voice_pipeline, transcribe_audio_bytes, translate_text

app = FastAPI(
    title="Voice & Dub Forge AI Engine",
    version="1.0.0",
    description="Zero-shot voice cloning, prompt formatting, and 48kHz TTS synthesis backend.",
)

_DEFAULT_ALLOWED_ORIGINS = [
    "https://voice-forge.in",
    "https://www.voice-forge.in",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_env_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
ALLOWED_ORIGINS = (
    [origin.strip() for origin in _env_origins.split(",") if origin.strip()]
    if _env_origins
    else _DEFAULT_ALLOWED_ORIGINS
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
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
    ffmpeg_bin = shutil.which("ffmpeg")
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
    model: str = Field(default="auto", description="TTS backend: 'auto', 'gemini', 'qwen3', or 'local'.")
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
        "lipsync": get_lipsync_status(),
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
        await emit_job_progress(active_job_id, "transcribing", 25, "Running Faster-Whisper transcription...")
        suffix = upload_path.suffix or ".wav"
        result = transcribe_audio_bytes(audio_bytes, suffix=suffix, language=language or None)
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
    job_id: str = "",
) -> dict[str, Any]:
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio/video file is empty.")
    active_job_id = job_id.strip()
    try:
        import numpy as np
        import torch
        from demucs.apply import apply_model
        from demucs.pretrained import get_model

        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        await emit_job_progress(active_job_id, "separating", 15, "Preparing audio for Demucs isolation...")
        wav_bytes = _ensure_wav_bytes(upload_path, audio_bytes)

        audio, sr = read_wav_bytes(wav_bytes)
        await emit_job_progress(active_job_id, "separating", 40, f"Running Demucs ({DEMUCS_MODEL_NAME}) on {DEVICE}...")
        model = get_model(DEMUCS_MODEL_NAME)
        model.to(DEVICE)
        model.eval()

        audio_model_sr = resample_audio(audio, sr, model.samplerate)
        stereo = np.stack([audio_model_sr, audio_model_sr], axis=0)
        wav_tensor = torch.from_numpy(stereo).unsqueeze(0).to(DEVICE)

        with torch.no_grad():
            sources = apply_model(model, wav_tensor, device=DEVICE, split=True, overlap=0.25)[0]

        vocals_idx = model.sources.index("vocals")
        vocals = sources[vocals_idx].mean(dim=0).cpu().numpy()
        no_vocals = (sources.sum(dim=0) - sources[vocals_idx]).mean(dim=0).cpu().numpy()

        stem_id = f"sep_{uuid.uuid4().hex[:8]}"
        out_dir = SEPARATED_DIR / DEMUCS_MODEL_NAME / stem_id
        vocals_path = out_dir / "vocals.wav"
        no_vocals_path = out_dir / "no_vocals.wav"
        save_wav_48khz(resample_audio(vocals, model.samplerate, TARGET_SAMPLE_RATE), vocals_path, TARGET_SAMPLE_RATE)
        save_wav_48khz(resample_audio(no_vocals, model.samplerate, TARGET_SAMPLE_RATE), no_vocals_path, TARGET_SAMPLE_RATE)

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
        }

        if denoise:
            await emit_job_progress(active_job_id, "separating", 80, "Applying lightweight vocal noise cleanup...")
            denoised_path = out_dir / "vocals_clean.wav"
            denoise_backend = _apply_noise_reduction(vocals_path, denoised_path)
            response["denoised_url"] = f"{base_url}/separated/{DEMUCS_MODEL_NAME}/{stem_id}/vocals_clean.wav"
            response["denoise_backend"] = denoise_backend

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
    denoise: bool = Form(False, description="Optionally run lightweight noise cleanup on isolated vocals."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    return await _run_stem_separation(request=request, file=file, denoise=denoise, job_id=job_id)


@app.post("/isolate-voice")
async def isolate_voice(
    request: Request,
    file: UploadFile = File(..., description="Audio/video file to isolate clean vocals from BGM/noise."),
    denoise: bool = Form(True, description="Run lightweight noise cleanup on isolated vocals."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    return await _run_stem_separation(request=request, file=file, denoise=denoise, job_id=job_id)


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
        result = await process_voice_pipeline(
            audio_bytes=audio_bytes,
            filename=upload_path.name,
            voice_id=voice_id or None,
            model=model,
            language=language or None,
            bgm_path=bgm_path or None,
            bgm_volume=bgm_volume,
            api_key_override=api_key or None,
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
    engine: str = Form("wav2lip", description="Lip-sync engine: 'wav2lip' (default) or 'sadtalker'."),
    upscale: str = Form("auto", description="Post-processing: 'auto' (Real-ESRGAN or FFmpeg sharpen) or 'none'."),
    enhance_face: bool = Form(True, description="Apply face/lip sharpening post-processing."),
    resize_factor: int = Form(1, description="Wav2Lip resize factor (1=full res, 2=faster)."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """AI Lip-Sync pipeline: Wav2Lip / SadTalker -> Real-ESRGAN / FFmpeg sharpen -> high-bitrate MP4."""
    video_bytes = await video.read()
    audio_bytes = await audio.read()
    if not video_bytes or not audio_bytes:
        raise HTTPException(status_code=400, detail="Both video and audio files are required.")

    active_job_id = job_id.strip() or f"ls_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)

    async def _on_ls_progress(stage: str, progress: int, message: str) -> None:
        await emit_job_progress(active_job_id, stage, progress, message)

    try:
        await emit_job_progress(active_job_id, "lipsync", 10, "Saving source video and dubbed audio...")
        video_path = _save_upload_to_disk(video_bytes, video.filename or "source.mp4")
        audio_path = _save_upload_to_disk(audio_bytes, audio.filename or "dub.wav")

        out_filename = f"lipsync_{uuid.uuid4().hex[:8]}.mp4"
        out_path = OUTPUTS_DIR / out_filename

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
        response: dict[str, Any] = {
            "status": "lip_synced",
            "job_id": active_job_id,
            "video_url": upload["url"],
            "engine_used": ls_result["engine_used"],
            "postprocess_used": ls_result["postprocess_used"],
            "device": ls_result["device"],
            "storage_backend": upload["storage_backend"],
            "sample_rate": ls_result["sample_rate"],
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
    api_key: str = Form("", description="Optional BYOK API key for translation/TTS."),
    job_id: str = Form("", description="Optional job_id for live WebSocket progress streaming."),
):
    """End-to-end live dubbing pipeline: Whisper STT -> Fast LLM Translation -> Optional Cloned TTS."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    active_job_id = job_id.strip() or f"tr_{uuid.uuid4().hex[:10]}"
    base_url = _public_base_url(request)

    try:
        upload_path = _save_upload_to_disk(audio_bytes, file.filename)
        await emit_job_progress(active_job_id, "transcribing", 25, "Transcribing audio with Faster-Whisper...")
        stt = transcribe_audio_bytes(audio_bytes, suffix=upload_path.suffix or ".wav", language=source_language or None)

        await emit_job_progress(active_job_id, "intent", 55, f"Translating dialogue into {target_language}...")
        tr = await translate_text(
            text=stt["transcription"],
            target_language=target_language,
            source_language=stt.get("language") or source_language or "auto",
            api_key=api_key or None,
            provider=provider,
        )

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

        if voice_id.strip() and tr["translated_text"].strip():
            await emit_job_progress(active_job_id, "cloning", 80, f"Synthesizing dubbed voice ({voice_id.strip()})...")
            tts = await run_tts_pipeline(
                text=tr["translated_text"],
                voice_id=voice_id.strip(),
                model=model,
                api_key_override=api_key or None,
            )
            result["audio_url"] = f"{base_url}{tts['wav_url']}"
            result["tts_backend"] = tts["backend_used"]
            result["duration_sec"] = tts["duration_sec"]
            result["sample_rate"] = tts["sample_rate"]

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
