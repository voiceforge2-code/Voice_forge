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
- `POST /transcribe` — Faster-Whisper (`small`, `int8`, CPU) speech-to-text
- `POST /separate` — Demucs (`htdemucs`) vocal / BGM stem separation
- `POST /clone-voice` & `GET /voices` — Speaker profile extraction & storage
- `POST /synthesize` — 48kHz WAV voice synthesis with optional BGM mixing
- `POST /process-voice` — End-to-end Whisper STT → Intent → Cloned TTS
- `WS /ws/process` — Real-time pipeline progress streaming
