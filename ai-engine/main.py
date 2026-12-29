"""FastAPI service for Voice & Dub Forge voice cloning and TTS synthesis."""

from __future__ import annotations

import os
from pathlib import Path
import uuid
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import BASE_DIR, DEVICE, MODEL_REGISTRY, OUTPUTS_DIR, SEPARATED_DIR, TARGET_SAMPLE_RATE
from tts_pipeline import extract_speaker_profile, list_voice_profiles, read_wav_bytes, resample_audio, run_tts_pipeline, save_wav_48khz
from voice_agent import process_voice_pipeline, transcribe_audio_bytes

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
        "target_sample_rate": TARGET_SAMPLE_RATE,
        "models": list(MODEL_REGISTRY.keys()),
    }


@app.get("/voices")
def get_voices():
    voices = list_voice_profiles()
    return {"count": len(voices), "voices": voices}


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(..., description="Audio file to transcribe with Faster-Whisper."),
    language: str = Form("", description="Optional language code (blank = auto-detect)."),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    try:
        suffix = Path(file.filename or "audio.wav").suffix or ".wav"
        return transcribe_audio_bytes(audio_bytes, suffix=suffix, language=language or None)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}") from exc


@app.post("/separate")
async def separate_stems(
    request: Request,
    file: UploadFile = File(..., description="WAV audio file to separate into vocals and no_vocals stems."),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    try:
        import numpy as np
        import torch
        from demucs.apply import apply_model
        from demucs.pretrained import get_model

        audio, sr = read_wav_bytes(audio_bytes)
        model = get_model("htdemucs")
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
        out_dir = SEPARATED_DIR / "htdemucs" / stem_id
        save_wav_48khz(resample_audio(vocals, model.samplerate, TARGET_SAMPLE_RATE), out_dir / "vocals.wav", TARGET_SAMPLE_RATE)
        save_wav_48khz(resample_audio(no_vocals, model.samplerate, TARGET_SAMPLE_RATE), out_dir / "no_vocals.wav", TARGET_SAMPLE_RATE)

        base_url = _public_base_url(request)
        return {
            "status": "separated",
            "stem_id": stem_id,
            "vocals_url": f"{base_url}/separated/htdemucs/{stem_id}/vocals.wav",
            "no_vocals_url": f"{base_url}/separated/htdemucs/{stem_id}/no_vocals.wav",
            "no_vocals_path": str(out_dir / "no_vocals.wav"),
            "sample_rate": TARGET_SAMPLE_RATE,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Stem separation failed: {exc}") from exc


@app.post("/clone-voice")
async def clone_voice(
    file: UploadFile = File(..., description="Clean 5-15s reference WAV audio file."),
    voice_name: str = Form("Custom Voice", description="Display name for the cloned voice profile."),
    reference_transcript: str = Form("", description="Exact transcript of the reference WAV for zero-shot cloning."),
):
    if not file.filename or not file.filename.lower().endswith(".wav"):
        raise HTTPException(status_code=400, detail="Only .wav reference files are supported.")
    wav_bytes = await file.read()
    if not wav_bytes:
        raise HTTPException(status_code=400, detail="Uploaded WAV file is empty.")

    try:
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
        result = await process_voice_pipeline(
            audio_bytes=audio_bytes,
            filename=file.filename or "input.wav",
            voice_id=voice_id or None,
            model=model,
            language=language or None,
            bgm_path=bgm_path or None,
            bgm_volume=bgm_volume,
            api_key_override=api_key or None,
            on_progress=_on_progress,
        )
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
