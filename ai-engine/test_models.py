import math
import os
import struct
import sys
import wave
from pathlib import Path

import numpy as np
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model
from faster_whisper import WhisperModel


def ensure_sample_wav(path: Path, duration_sec: float = 2.0, sample_rate: int = 44100) -> Path:
    """Create a clean 2-channel WAV file if no input audio path is provided."""
    if path.exists():
        return path
    num_samples = int(duration_sec * sample_rate)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(num_samples):
            t = i / sample_rate
            sample = 0.25 * math.sin(2 * math.pi * 220.0 * t) + 0.15 * math.sin(2 * math.pi * 440.0 * t)
            val = max(-32767, min(32767, int(sample * 32767)))
            frames.extend(struct.pack("<hh", val, val))
        wf.writeframes(bytes(frames))
    return path


def load_wav_as_stereo_tensor(path: Path, target_sr: int) -> torch.Tensor:
    """Load a PCM WAV file into shape (1, 2, samples) float32 tensor."""
    with wave.open(str(path), "rb") as wf:
        channels = wf.getnchannels()
        sr = wf.getframerate()
        n_frames = wf.getnframes()
        raw = wf.readframes(n_frames)
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if channels == 1:
        stereo = np.stack([audio, audio], axis=0)
    else:
        stereo = audio.reshape(-1, channels)[:, :2].T
    tensor = torch.from_numpy(stereo).unsqueeze(0)
    if sr != target_sr:
        import torchaudio.functional as F
        tensor = F.resample(tensor, sr, target_sr)
    return tensor


def save_tensor_as_wav(tensor: torch.Tensor, path: Path, sample_rate: int) -> None:
    """Save a (2, samples) float32 tensor as a 16-bit PCM WAV file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = tensor.detach().cpu().clamp(-1.0, 1.0).numpy()
    interleaved = (clipped.T * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(interleaved.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(interleaved.tobytes())


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    audio_path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ensure_sample_wav(base_dir / "test_sample.wav")
    print(f"Using audio file: {audio_path}")

    # 1. Whisper (small, int8 quantization, cpu, automatic language detection)
    print("\n[1/2] Loading Faster-Whisper (model='small', device='cpu', compute_type='int8')...")
    whisper = WhisperModel("small", device="cpu", compute_type="int8")
    segments, info = whisper.transcribe(str(audio_path), language=None)
    segment_list = list(segments)
    print(
        f"Whisper ready! Detected language: {info.language} "
        f"(probability={info.language_probability:.2f}), segments={len(segment_list)}"
    )
    for seg in segment_list:
        print(f"  [{seg.start:.2f}s -> {seg.end:.2f}s] {seg.text.strip()}")

    # 2. Demucs (htdemucs, two stems: vocals & no_vocals)
    print("\n[2/2] Loading Demucs (model='htdemucs', two stems: vocals & no_vocals)...")
    model = get_model("htdemucs")
    model.cpu()
    model.eval()

    wav = load_wav_as_stereo_tensor(audio_path, model.samplerate)
    with torch.no_grad():
        sources = apply_model(model, wav, device="cpu", progress=False)[0]

    vocals_idx = model.sources.index("vocals")
    vocals = sources[vocals_idx]
    no_vocals = sum(sources[i] for i in range(len(model.sources)) if i != vocals_idx)

    out_dir = base_dir / "separated" / "htdemucs" / audio_path.stem
    vocals_path = out_dir / "vocals.wav"
    no_vocals_path = out_dir / "no_vocals.wav"
    save_tensor_as_wav(vocals, vocals_path, model.samplerate)
    save_tensor_as_wav(no_vocals, no_vocals_path, model.samplerate)

    print(f"Demucs ready! Sources={model.sources}")
    print(f"Saved vocals stem:    {vocals_path} ({os.path.getsize(vocals_path)} bytes)")
    print(f"Saved no_vocals stem: {no_vocals_path} ({os.path.getsize(no_vocals_path)} bytes)")
    print("\nPhase 2 Model Download & Testing Complete!")


if __name__ == "__main__":
    main()
