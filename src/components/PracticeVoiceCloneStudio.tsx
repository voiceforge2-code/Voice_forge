import React, {useMemo, useRef, useState} from 'react';
import {
  Film,
  Globe2,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Wand2,
} from 'lucide-react';
import {
  COUNTRY_VOICE_MODELS,
  clearUserVoiceProfile,
  loadUserVoiceProfile,
  saveUserVoiceProfile,
  type CountryVoiceModel,
  type UserVoiceCloneProfile,
  type VoiceModelGender,
} from '../data/countryVoiceModels';
import {
  analyzeVocalPerformanceFrames,
  applyFormantTiltChannel,
  encodeWavFromChannels,
  inspectAudioBufferAudibility,
  pickSupportedRecordingMimeType,
  processPitchAndPaceChannel,
} from '../utils/audioAnalysis';
import {
  saveStoredRecordingItemToIdb,
  toLocalDateKey,
  type StoredRecordingEntry,
} from '../utils/gateAndStorage';
import {generateAiDrill, generateAiVoiceDemo} from '../services/geminiClient';
import {useAiEngineProgress} from '../hooks/useAiEngineProgress';
import {processVoiceViaRest} from '../services/aiEngineWs';
import {AiEngineProgressBar} from './AiEngineProgressBar';

interface PracticeVoiceCloneStudioProps {
  dubLanguage: string;
  hasByokKey: boolean;
  onSaveRecording: (rec: StoredRecordingEntry) => void;
  onAutoDubVideoReady: (takeId: string, videoFile?: File | null) => void;
  onOpenSettings: () => void;
}

export const PracticeVoiceCloneStudio: React.FC<PracticeVoiceCloneStudioProps> = ({
  dubLanguage,
  hasByokKey,
  onSaveRecording,
  onAutoDubVideoReady,
  onOpenSettings,
}) => {
  const [voiceProfile, setVoiceProfile] = useState<UserVoiceCloneProfile | null>(() =>
    loadUserVoiceProfile(),
  );
  const [usePersonalClone, setUsePersonalClone] = useState<boolean>(() =>
    Boolean(loadUserVoiceProfile()),
  );
  const [genderFilter, setGenderFilter] = useState<'all' | VoiceModelGender>('all');
  const [selectedModelId, setSelectedModelId] = useState<string>(COUNTRY_VOICE_MODELS[0].id);

  const [promptText, setPromptText] = useState('');
  const [generatedScript, setGeneratedScript] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);

  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const sampleUploadRef = useRef<HTMLInputElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);
  const aiEngineWs = useAiEngineProgress();

  const selectedModel: CountryVoiceModel = useMemo(
    () => COUNTRY_VOICE_MODELS.find((m) => m.id === selectedModelId) || COUNTRY_VOICE_MODELS[0],
    [selectedModelId],
  );

  const filteredModels = useMemo(
    () =>
      genderFilter === 'all'
        ? COUNTRY_VOICE_MODELS
        : COUNTRY_VOICE_MODELS.filter((m) => m.gender === genderFilter),
    [genderFilter],
  );

  const analyzeAndSaveVoiceSample = async (buf: ArrayBuffer, label: string) => {
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(buf.slice(0));
      const mono = decoded.getChannelData(0);
      const aud = inspectAudioBufferAudibility(mono, decoded.sampleRate);
      if (!aud.isUsable) {
        setErrorMsg('Voice sample is too quiet or too short. Record at least 2 seconds of clear speech.');
        return;
      }
      const diag = analyzeVocalPerformanceFrames(mono, decoded.sampleRate);
      const profile: UserVoiceCloneProfile = {
        name: label,
        avgPitchHz: Math.round(diag.avgPitchHz || 150),
        stabilityScore: Math.round(diag.constancyScore || 80),
        preferredLanguage: dubLanguage || 'Hindi',
        sampleDurationSec: Number(decoded.duration.toFixed(1)),
        updatedAt: new Date().toISOString(),
      };
      saveUserVoiceProfile(profile);
      setVoiceProfile(profile);
      setUsePersonalClone(true);
      setStatusMsg(
        `Saved your Voice Profile (${profile.avgPitchHz} Hz avg pitch, ${profile.stabilityScore}% stability). Prompt-to-Voice will match this vocal timbre.`,
      );
    } catch {
      setErrorMsg('Could not decode this audio sample. Try .WAV or .MP3.');
    } finally {
      void ctx.close();
    }
  };

  const handleToggleSampleRecord = async () => {
    setErrorMsg('');
    if (isRecordingSample && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecordingSample(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = pickSupportedRecordingMimeType();
      const rec = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        await analyzeAndSaveVoiceSample(await blob.arrayBuffer(), 'My Recorded Voice Profile');
      };
      rec.start();
      setIsRecordingSample(true);
      setStatusMsg('Recording your 3–8 second voice sample... Speak naturally, then tap Stop.');
    } catch {
      setErrorMsg('Microphone permission denied or unavailable.');
    }
  };

  const handleRunAiEngineSampleTest = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setIsWorking(true);
    const jobId = `e2e_${Date.now().toString(36)}`;
    aiEngineWs.connectAndSubscribe(jobId);
    try {
      const sr = 16000;
      const samples = new Float32Array(sr * 2);
      for (let i = 0; i < samples.length; i += 1) {
        samples[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sr);
      }
      const wavBytes = encodeWavFromChannels([samples], sr);
      const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
      const res = await processVoiceViaRest({
        file: wavBlob,
        filename: 'sample_test.wav',
        model: 'auto',
        jobId,
      });
      setStatusMsg(`AI Engine complete (${res.intent}) — 48kHz audio ready for playback.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI Engine REST/WS request failed.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleGeneratePromptVoice = async (autoSendToVideo: boolean) => {
    setErrorMsg('');
    setStatusMsg('');
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt) {
      setErrorMsg('Enter a prompt or dialogue idea first (no speaking needed).');
      return;
    }
    if (autoSendToVideo && !videoFile) {
      setErrorMsg('Select a video file first so AI can auto-insert the generated voice into it.');
      return;
    }

    setIsWorking(true);
    const jobId = `clone_${Date.now().toString(36)}`;
    aiEngineWs.connectAndSubscribe(jobId, voiceProfile?.name);
    try {
      let spokenLine = cleanPrompt;
      const targetLanguage = usePersonalClone
        ? voiceProfile?.preferredLanguage || dubLanguage || 'Hindi'
        : selectedModel.languageName;

      // 1. Expand short prompt into spoken dialogue if BYOK AI is configured
      if (hasByokKey) {
        try {
          const drill = await generateAiDrill({
            language: targetLanguage,
            genre: selectedModel.accentStyle,
            durationSec: 15,
            customPrompt: `Write natural spoken voiceover dialogue (no stage brackets) for: ${cleanPrompt}`,
          });
          const joined = drill.lines.map((l) => l.text).filter(Boolean).join(' ');
          if (joined.trim()) spokenLine = joined.trim();
        } catch {
          // Fall back cleanly to direct prompt text
        }
      }
      setGeneratedScript(spokenLine);

      // 2. Synthesize audio via BYOK Gemini/OpenAI TTS if configured
      if (!hasByokKey) {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(spokenLine);
          utter.lang = selectedModel.langCode;
          utter.pitch = usePersonalClone && voiceProfile
            ? Math.max(0.6, Math.min(1.6, voiceProfile.avgPitchHz / 155))
            : Math.max(0.7, Math.min(1.4, 1 + selectedModel.pitchOffsetSt * 0.04));
          window.speechSynthesis.speak(utter);
        }
        setStatusMsg(
          'Previewed via device SpeechSynthesis. Add your own Gemini/OpenAI key in Settings to synthesize downloadable .WAV AI voice audio and auto-insert it into Video Editor.',
        );
        return;
      }

      const targetVoice = usePersonalClone
        ? voiceProfile && voiceProfile.avgPitchHz >= 180
          ? 'Kore'
          : 'Charon'
        : selectedModel.geminiVoiceName;

      const tts = await generateAiVoiceDemo({
        text: spokenLine,
        voiceName: targetVoice,
        styleCue: usePersonalClone
          ? `Speak in ${targetLanguage}, matching natural tone around ${voiceProfile?.avgPitchHz || 150}Hz`
          : `Speak in ${targetLanguage} (${selectedModel.country}, ${selectedModel.continent}): ${selectedModel.accentStyle}`,
      });

      // 3. Apply sample-matched or country pitch/formant profile via Web Audio DSP
      const rawBytes = Uint8Array.from(atob(tts.audioBase64), (c) => c.charCodeAt(0)).buffer;
      const ctx = new AudioContext();
      let finalBlob: Blob;
      let durSec = 4;
      let avgHz = 150;
      try {
        const decoded = await ctx.decodeAudioData(rawBytes.slice(0));
        durSec = decoded.duration;
        const pitchSt = usePersonalClone && voiceProfile
          ? Math.max(-6, Math.min(6, Math.round(12 * Math.log2(voiceProfile.avgPitchHz / 155))))
          : selectedModel.pitchOffsetSt;
        const formant = usePersonalClone ? 0 : selectedModel.formantTilt;
        const mono = decoded.getChannelData(0);
        const pitched = processPitchAndPaceChannel(mono, decoded.sampleRate, pitchSt, 1.0);
        const shaped = applyFormantTiltChannel(pitched, decoded.sampleRate, formant);
        const wavBytes = encodeWavFromChannels([shaped], decoded.sampleRate);
        finalBlob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
        avgHz = analyzeVocalPerformanceFrames(shaped, decoded.sampleRate).avgPitchHz || 150;
      } finally {
        void ctx.close();
      }

      // 4. Save generated AI voice as a real StoredRecordingEntry (shared across Practice & Pro!)
      const now = Date.now();
      const entry: StoredRecordingEntry = {
        id: `ai-voice-${now}`,
        title: usePersonalClone
          ? `AI Clone · ${cleanPrompt.slice(0, 28)}`
          : `${selectedModel.country} (${selectedModel.gender}) · ${cleanPrompt.slice(0, 24)}`,
        createdAt: new Date(now).toISOString(),
        timestamp: now,
        dateKey: toLocalDateKey(now),
        durationSec: Number(durSec.toFixed(1)),
        avgPitchHz: Math.round(avgHz),
        pitchStability: 90,
        peakDb: -2,
        mimeType: 'audio/wav',
        audioBlob: finalBlob,
      };
      await saveStoredRecordingItemToIdb(entry);
      onSaveRecording(entry);

      if (autoSendToVideo && videoFile) {
        setStatusMsg('AI voice generated & saved! Opening Video Editor with your video & synced audio...');
        onAutoDubVideoReady(entry.id, videoFile);
      } else {
        setStatusMsg(`Saved AI voice "${entry.title}" (${entry.durationSec}s) to your studio takes!`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Prompt-to-Voice generation failed.');
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <section className="rounded-2xl border border-violet-400/35 bg-[#0A0F1E]/95 p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
            <Wand2 className="w-3.5 h-3.5" />
            <span>Practice AI Voice Clone &amp; 15-Country Prompt Dubber</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Prompt-to-Voice &amp; 1-Click Auto Video Dubbing
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl">
            Save a short sample of your own voice (acoustic pitch/timbre profile) or choose from 15 global country models (7 Male · 7 Female · 1 Universal), enter a text prompt without speaking, and auto-dub it into your video.
          </p>
        </div>

        {!hasByokKey && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-200"
          >
            Add AI Key for .WAV Synthesis
          </button>
        )}
      </div>

      {/* Step 1: Choose Voice Source (Personal Clone Profile vs 15 Country Models) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Personal Voice Sample Profile */}
        <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" />
              <span>Your Voice Profile</span>
            </span>
            {voiceProfile && (
              <button
                type="button"
                onClick={() => {
                  clearUserVoiceProfile();
                  setVoiceProfile(null);
                  setUsePersonalClone(false);
                }}
                aria-label="Clear saved voice profile"
                className="text-rose-300 hover:text-rose-200 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {voiceProfile ? (
            <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 p-2.5 text-xs space-y-1">
              <div className="font-bold text-emerald-200">{voiceProfile.name}</div>
              <div className="text-[11px] text-slate-300 font-mono">
                {voiceProfile.avgPitchHz} Hz · {voiceProfile.stabilityScore}% stability · {voiceProfile.sampleDurationSec}s
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px] text-white font-semibold">
                <input
                  type="checkbox"
                  checked={usePersonalClone}
                  onChange={(e) => setUsePersonalClone(e.target.checked)}
                />
                <span>Use my Voice Profile for Prompt-to-Voice</span>
              </label>
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">
              Record 3–8 seconds or upload a voice clip to match your pitch &amp; tone profile.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleToggleSampleRecord()}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                isRecordingSample
                  ? 'bg-rose-500 text-white'
                  : 'border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100'
              }`}
            >
              {isRecordingSample ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isRecordingSample ? 'Stop Sample' : 'Record Sample'}</span>
            </button>
            <input
              ref={sampleUploadRef}
              type="file"
              accept="audio/*,.wav,.mp3,.ogg,.m4a"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void f.arrayBuffer().then((ab) => analyzeAndSaveVoiceSample(ab, f.name));
              }}
            />
            <button
              type="button"
              onClick={() => sampleUploadRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </div>

        {/* Right: 15 Country & Continent AI Voice Models */}
        <div className="lg:col-span-8 rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Globe2 className="w-4 h-4" />
              <span>15 Global Country Voice Models (7 Male · 7 Female · 1 Universal)</span>
            </span>
            <div className="flex gap-1">
              {(
                [
                  {id: 'all', label: 'All (15)'},
                  {id: 'male', label: 'Male (7)'},
                  {id: 'female', label: 'Female (7)'},
                  {id: 'neutral', label: 'Universal (1)'},
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenderFilter(g.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                    genderFilter === g.id
                      ? 'border-amber-400 bg-amber-400 text-[#05070E]'
                      : 'border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
            {filteredModels.map((m) => {
              const active = !usePersonalClone && selectedModel.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedModelId(m.id);
                    setUsePersonalClone(false);
                  }}
                  className={`rounded-lg border p-2 text-left transition ${
                    active
                      ? 'border-amber-400 bg-amber-400/15'
                      : 'border-white/10 bg-[#0B1120] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-white">
                    <span>{m.country} · {m.continent}</span>
                    <span className="uppercase text-[9px] text-cyan-300">{m.gender}</span>
                  </div>
                  <div className="text-[11px] text-amber-200 truncate">{m.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">{m.accentStyle}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step 2: Prompt Input + Video Upload + Generate / Auto-Dub */}
      <div className="rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
        <label htmlFor="clone-prompt-input" className="block text-xs font-bold text-slate-200">
          Voice Prompt (Type what the AI should say or describe the scene — no mic speaking needed)
        </label>
        <textarea
          id="clone-prompt-input"
          rows={2}
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          placeholder="e.g., Energetic 15-second Hindi intro explaining why this anime scene changed everything..."
          className="w-full rounded-lg border border-white/15 bg-[#0B1120] p-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={videoUploadRef}
              type="file"
              accept="video/*,.mp4,.webm,.mov"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) setVideoFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => videoUploadRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-semibold text-slate-200"
            >
              <Film className="w-3.5 h-3.5 text-cyan-300" />
              <span>{videoFile ? videoFile.name : 'Optional: Pick Video for Auto-Dub'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isWorking}
              onClick={() => void handleGeneratePromptVoice(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/20 hover:bg-violet-500/30 px-3.5 py-2 text-xs font-bold text-violet-100 disabled:opacity-50"
            >
              {isWorking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Generate Voice from Prompt</span>
            </button>
            <button
              type="button"
              disabled={isWorking || !videoFile}
              onClick={() => void handleGeneratePromptVoice(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-extrabold text-[#05070E] disabled:opacity-40"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Auto-Dub into Video</span>
            </button>
            <button
              type="button"
              disabled={isWorking}
              onClick={() => void handleRunAiEngineSampleTest()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-3.5 py-2 text-xs font-bold text-cyan-200 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Test AI Engine (REST + WS)</span>
            </button>
          </div>
        </div>

        {generatedScript && (
          <div className="rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 text-xs text-slate-200">
            <strong className="text-violet-300">Generated Script:</strong> {generatedScript}
          </div>
        )}
        <AiEngineProgressBar state={aiEngineWs} onDismiss={aiEngineWs.reset} />
        {statusMsg && <p className="text-xs text-emerald-300">{statusMsg}</p>}
        {errorMsg && <p className="text-xs text-rose-300">{errorMsg}</p>}
      </div>
    </section>
  );
};
