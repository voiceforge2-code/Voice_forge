# VoiceForge — User Manual (आसान गाइड)

Welcome to **VoiceForge**! Ye ek all-in-one browser-based **Dubbing, Voice Editing, Stem Separation, aur Video Editing Studio** hai — taaki aapko alag-alag apps na kholne padein.

---

## 1. Two Language Selectors (Header)
Upar header mein **do alag language dropdown** hain:
- **UI Language (Globe icon):** Poore app ka menu, buttons, labels, aur guides aapki samajhne wali bhasha mein badal deta hai (45 languages, RTL support ke saath).
- **Dub / Practice Language (Mic icon):** Ye sirf us language ko badalta hai jismein aap **dubbing, practice, ya script** bolna chahte ho.
> Dono independent hain — aap Hindi UI rakh kar Japanese ya English dubbing practice kar sakte ho!

---

## 2. Home Dashboard
- **Quick Studio Launcher:** Ek click mein **Dubbing Studio**, **Voice Editor**, **Video Editor**, **AI Practice**, **Arena**, **Progress**, aur **Guides** khol sakte ho.
- Aapka streak, XP rank, aur saved takes aapke device par safely local storage / IndexedDB mein rehte hain.

---

## 3. Dubbing Studio
1. Genre ya archetype choose karo (ya apna **Custom Script / Freestyle** mode on karo).
2. **Dub Language** set karo aur Mic button se apna take record karo.
3. Recording save hote hi ek click mein **Send to Voice Editor** ya **Video Editor** bhej sakte ho.

---

## 4. Voice Editor (Pro Audio Editor & Stem Separator)
1. **Import Audio:** `.WAV` / `.MP3` / audio file upload karo ya Dubbing Studio se take load karo.
2. **Trim & Cut Tools:**
   - **Auto-Trim Silence:** Shuru aur aakhir ki chuppi automatically detect karta hai → phir **Apply Trim** dabao.
   - **Cut Selection:** Beeech ka unwanted hissa kaat do (`Undo` / `Redo` har edit pe kaam karta hai).
   - **Normalize `-1dB`:** Awaaz ka volume balanced aur loud banata hai bina clipping ke.
3. **Voice FX Presets & 13 Sliders:**
   - Presets: *Natural (Clean)*, *Deep Villain / Monster*, *Radio / Walkie-Talkie*, *Cinematic Hall*, etc.
   - Sliders: Pitch (OLA), Pace, Formant, Wet/Dry Blend, Studio Clarity EQ, Warm Bass EQ, Noise Gate, Compressor, Reverb, De-Esser, Fade In/Out, aur Gain.
   - **A/B Toggle:** Original dry voice aur edited FX voice mein turant compare karo.
4. **Stem Separation (Vocal Remover):**
   - **Split Stems** dabao → **Isolate Vocals**, **Remove Vocals (Instrumental)**, ya **Balanced Mix** use karo (Mute/Solo buttons ke saath).
5. **Export:** **Lossless `.WAV`** ya **Compressed `.MP3`** directly download karo.

---

## 5. Video Editor (CapCut-Style Timeline & Export)
1. **Upload Video Clip:** `.MP4` / `.WebM` upload karo.
2. **Timeline Editing:**
   - `Split`, `Duplicate`, `Move Left/Right`, `Delete`, `Undo/Redo`, aur `Aspect Ratio` (`16:9`, `9:16`, `1:1`, etc. + Fit/Fill).
   - **13 Transitions + Stacked Secondary FX:** Ek hi clip par Primary aur Secondary transition dono laga sakte ho!
3. **Effects & Color Grading:**
   - 6 Color Presets (*Teal & Orange*, *Moody Noir*, *Golden Hour*, *Cyberpunk*, *Vintage*, *Clean*) + Glow, Shake, Chromatic Flash, Vignette, Blur.
4. **Lip-Sync & Timing:**
   - **Detect Lip / Motion Cues** se video ke audio ki speech windows detect hoti hain taaki dubbed voice ki timing sync ho sake.
5. **Stems & 3-Bus Mixer:**
   - Original video audio, dubbed voice take, aur background music ka alag-alag volume mix karo.
6. **Captions & Thumbnail Studio:**
   - Timed captions add karo (color presets: Amber / White / Cyan, position: Top / Center / Bottom).
   - **Export `.SRT`** (standard subtitles), **Export `.VTT`** (Web/YouTube players), aur **`.PNG` Thumbnail Grabber** (live video frame + color grade + captions ke saath instant PNG!).
7. **Save Project & Export Video:**
   - **Save Project** se aapka kaam browser ke IndexedDB mein save hota hai.
   - **Export Video (`.WebM`)** se final mixed video download hota hai.

---

## 6. BYOK (Bring Your Own Key) — AI Features
VoiceForge mein **koi developer API key nahi** hai. AI coaching, script translation, ya scene cue recognition ke liye:
1. **Settings → AI Provider Vault** kholo.
2. Apna provider chuno (**Google Gemini, Anthropic Claude, OpenAI, OpenRouter, Groq, ya Custom OpenAI-compatible**).
3. Apni personal API key paste karo. Key sirf aapke browser mein rehti hai aur seedha provider ke HTTPS server par jaati hai.

---

## 7. Privacy & Account Deletion
- Sign-up ke time **Terms**, **Privacy**, aur optional **Marketing** checkboxes default **unchecked** rehte hain.
- **Profile → Delete Account** mein `DELETE` type karke confirm karne par aapka session end hota hai, Supabase account delete RPC call hota hai, aur **saare local recordings/projects/BYOK keys device se wipe** ho jaate hain.

---

## 8. Quick Troubleshooting
- **Mic record nahi ho raha:** Browser URL bar mein microphone permission Allow karo (HTTPS ya `localhost` zaroori hai).
- **Video preview black dikh raha hai `0.00s` par:** Timeline ko thoda aage (`1.0s`) seek karo.
- **Export slow lag raha hai low-end phone par:** Extra tabs band rakho aur heavy blur/shake FX kam karke export karo.
- **AI button kaam nahi kar raha:** Check karo ki Settings → BYOK mein valid personal API key saved hai aur internet active hai.
