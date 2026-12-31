---
title: VoiceForge AI Engine
emoji: 🎙️
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# VoiceForge AI Engine

FastAPI + WebSocket backend for **Voice & Dub Forge** (`https://voice-forge.in`), providing:
- `GET /health` — Lightweight status, active device (`cuda`/`cpu`), cached models, and storage backend
- `POST /transcribe` — Faster-Whisper (`small`, `fp16` CUDA / `int8` CPU) speech-to-text
- `POST /separate` & `POST /isolate-voice` — Demucs (`htdemucs`) vocal / BGM stem separation + optional lightweight noise cleanup
- `POST /translate-dub` — Whisper STT → Fast LLM translation (Gemini / OpenAI / local Qwen) → optional cloned TTS
- `POST /clone-voice` & `GET /voices` — 5–15s reference speaker profile extraction & storage
- `POST /synthesize` — 48kHz WAV voice synthesis with optional BGM mixing
- `POST /process-voice` — End-to-end Whisper STT → Intent → Cloned TTS
- `POST /export-dub` — Zero-friction FFmpeg video + dubbing + BGM merge, pitch-preserving `atempo` timing sync, SRT subtitle generation, and optional S3/R2/GCS upload
- `WS /ws/process` & `WS /ws/live-dub` — Real-time pipeline progress & 2–5s chunked live dubbing WebSockets
