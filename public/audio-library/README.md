# VoiceForge Offline Music & SFX Library

Yahan aap apne **SFX, Music, Songs, Bass Drops, Memes, aur Ambience** audio files manually daal sakte ho — bina internet ke 100% offline kaam karega!

## Folder Structure
Apni audio files (`.mp3`, `.wav`, `.ogg`, ya `.m4a`) in subfolders mein rakho:

- `public/audio-library/sfx/` — Whoosh, Click, Pop, Glitch, Bell, Transition SFX
- `public/audio-library/music/` — Background Music, Lo-Fi, Cinematic BGM
- `public/audio-library/songs/` — Songs / Tracks
- `public/audio-library/bass/` — 808 Bass Drops, Sub Booms, Risers
- `public/audio-library/memes/` — Viral Meme Audio & Reactions
- `public/audio-library/ambience/` — Rain, Wind, City, Room Tone, Crowd

## File Register Kaise Karein
1. Audio file ko sahi folder mein copy karo (example: `public/audio-library/sfx/whoosh-fast.mp3`).
2. `public/audio-library/manifest.json` mein entry add karo:

```json
{
  "id": "sfx-whoosh-fast",
  "title": "Fast Whoosh",
  "category": "sfx",
  "url": "/audio-library/sfx/whoosh-fast.mp3",
  "durationSec": 1.2,
  "tags": ["transition", "whoosh", "fast"]
}
```

3. Browser refresh karo — file turant **SFX & Music** tab mein Play, Download, aur Search ke saath dikhne lagegi!

> **Direct UI Upload:** Agar folder edit nahi karna ho, to app ke **SFX & Music** tab mein **`+ Add Audio`** dabao — audio seedha browser ke IndexedDB mein offline save ho jayega!
