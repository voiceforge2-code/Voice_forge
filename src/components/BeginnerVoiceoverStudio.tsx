import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpen,
  Download,
  FileText,
  Film,
  Languages,
  Loader2,
  Mic,
  Play,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {exportDubViaRest, getAiEngineHttpBaseUrl} from '../services/aiEngineWs';

interface BeginnerVoiceoverStudioProps {
  dubLanguage: string;
}

interface DefaultVoicePreset {
  id: string;
  name: string;
  gender: 'male' | 'female';
  role: string;
  pitch: number;
  rate: number;
  tone: string;
  stylePrompt: string;
}

const VOICEOVER_LANGUAGES: Array<{label: string; bcp47: string}> = [
  {label: 'Hindi', bcp47: 'hi-IN'},
  {label: 'Hinglish', bcp47: 'hi-IN'},
  {label: 'English', bcp47: 'en-US'},
  {label: 'Tamil', bcp47: 'ta-IN'},
  {label: 'Telugu', bcp47: 'te-IN'},
  {label: 'Bengali', bcp47: 'bn-IN'},
  {label: 'Marathi', bcp47: 'mr-IN'},
  {label: 'Gujarati', bcp47: 'gu-IN'},
  {label: 'Punjabi', bcp47: 'pa-IN'},
  {label: 'Urdu', bcp47: 'ur-PK'},
  {label: 'Spanish', bcp47: 'es-ES'},
  {label: 'Japanese', bcp47: 'ja-JP'},
  {label: 'French', bcp47: 'fr-FR'},
  {label: 'German', bcp47: 'de-DE'},
  {label: 'Arabic', bcp47: 'ar-SA'},
];

const DEFAULT_AI_VOICES: DefaultVoicePreset[] = [
  {
    id: 'male-doc',
    name: 'Aarav',
    gender: 'male',
    role: 'Deep Documentary',
    pitch: 0.85,
    rate: 0.95,
    tone: 'deep, authoritative',
    stylePrompt: 'Deep cinematic documentary narrator with warm gravitas',
  },
  {
    id: 'male-yt',
    name: 'Rohan',
    gender: 'male',
    role: 'Energetic YouTuber',
    pitch: 1.05,
    rate: 1.08,
    tone: 'energetic, engaging',
    stylePrompt: 'Upbeat modern YouTube storyteller with crisp hooks',
  },
  {
    id: 'male-calm',
    name: 'Kabir',
    gender: 'male',
    role: 'Calm Storyteller',
    pitch: 0.92,
    rate: 0.92,
    tone: 'calm, warm',
    stylePrompt: 'Gentle bedtime and emotional story narrator',
  },
  {
    id: 'male-action',
    name: 'Vikram',
    gender: 'male',
    role: 'Dramatic / Action',
    pitch: 0.82,
    rate: 1.04,
    tone: 'intense, bold',
    stylePrompt: 'High-stakes action trailer and heroic narrator',
  },
  {
    id: 'female-warm',
    name: 'Ananya',
    gender: 'female',
    role: 'Warm Narrator',
    pitch: 1.12,
    rate: 0.97,
    tone: 'warm, expressive',
    stylePrompt: 'Warm expressive female storyteller with natural pauses',
  },
  {
    id: 'female-news',
    name: 'Meera',
    gender: 'female',
    role: 'Explainer / News',
    pitch: 1.05,
    rate: 1.02,
    tone: 'clear, confident',
    stylePrompt: 'Crisp documentary and explainer presenter',
  },
  {
    id: 'female-creator',
    name: 'Diya',
    gender: 'female',
    role: 'Friendly Creator',
    pitch: 1.18,
    rate: 1.06,
    tone: 'cheerful, lively',
    stylePrompt: 'Friendly social video and reel narrator',
  },
  {
    id: 'female-suspense',
    name: 'Tara',
    gender: 'female',
    role: 'Suspense / Thriller',
    pitch: 0.96,
    rate: 0.9,
    tone: 'mysterious, tense',
    stylePrompt: 'Suspenseful mystery storyteller with dramatic pauses',
  },
];

const NARRATION_STYLES = [
  {id: 'storytelling', label: 'Storytelling', prompt: 'Natural cinematic storytelling cadence'},
  {id: 'documentary', label: 'Documentary', prompt: 'Informative documentary narration'},
  {id: 'action', label: 'Action / Excited', prompt: 'High-energy exciting action commentary'},
  {id: 'suspense', label: 'Suspense / Horror', prompt: 'Slow tense mysterious whisper-drama'},
  {id: 'emotional', label: 'Calm / Emotional', prompt: 'Heartfelt emotional narration with soft pauses'},
  {id: 'comedy', label: 'Comedy / Fun', prompt: 'Playful lighthearted witty narration'},
];

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const BeginnerVoiceoverStudio: React.FC<BeginnerVoiceoverStudioProps> = ({dubLanguage}) => {
  const [storyText, setStoryText] = useState('');
  const [language, setLanguage] = useState(
    VOICEOVER_LANGUAGES.some((l) => l.label.toLowerCase() === (dubLanguage || '').toLowerCase())
      ? dubLanguage
      : 'Hindi',
  );
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(DEFAULT_AI_VOICES[0].id);
  const [selectedStyle, setSelectedStyle] = useState<string>(NARRATION_STYLES[0].id);
  const [pacing, setPacing] = useState<'slow' | 'medium' | 'fast'>('medium');

  // Mic-to-Story capture state
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [micStatus, setMicStatus] = useState('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Optional Video for timing-synced voiceover
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(0);

  // Playback / Studio TTS / Export state
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [isGeneratingStudio, setIsGeneratingStudio] = useState(false);
  const [studioAudioUrl, setStudioAudioUrl] = useState('');
  const [studioAudioBlob, setStudioAudioBlob] = useState<Blob | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportOutput, setExportOutput] = useState<{output_url: string; srt_url: string} | null>(null);
  const [statusError, setStatusError] = useState('');

  const filteredVoices = useMemo(
    () =>
      genderFilter === 'all'
        ? DEFAULT_AI_VOICES
        : DEFAULT_AI_VOICES.filter((v) => v.gender === genderFilter),
    [genderFilter],
  );

  const activeVoice = useMemo(
    () => DEFAULT_AI_VOICES.find((v) => v.id === selectedVoiceId) || DEFAULT_AI_VOICES[0],
    [selectedVoiceId],
  );

  const activeLangMeta = useMemo(
    () => VOICEOVER_LANGUAGES.find((l) => l.label === language) || VOICEOVER_LANGUAGES[0],
    [language],
  );

  const activeStyleMeta = useMemo(
    () => NARRATION_STYLES.find((s) => s.id === selectedStyle) || NARRATION_STYLES[0],
    [selectedStyle],
  );

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [videoUrl]);

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(file);
    setVideoDurationSec(0);
    setExportOutput(null);
    if (file) {
      setVideoUrl(URL.createObjectURL(file));
    } else {
      setVideoUrl('');
    }
  };

  const handleToggleMicStory = async () => {
    setStatusError('');
    if (isListeningMic) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsListeningMic(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = activeLangMeta.bcp47;
        rec.continuous = true;
        rec.interimResults = false;
        rec.onresult = (ev) => {
          const parts: string[] = [];
          for (let i = 0; i < ev.results.length; i += 1) {
            const seg = ev.results[i]?.[0]?.transcript?.trim();
            if (seg) parts.push(seg);
          }
          if (parts.length > 0) {
            setStoryText((prev) => (prev.trim() ? `${prev.trim()} ${parts[parts.length - 1]}` : parts[parts.length - 1]));
          }
        };
        rec.onerror = (ev) => {
          setMicStatus(`Mic note: ${ev.error}`);
          setIsListeningMic(false);
        };
        rec.onend = () => {
          setIsListeningMic(false);
          setMicStatus('');
        };
        recognitionRef.current = rec;
        rec.start();
        setIsListeningMic(true);
        setMicStatus(`Listening in ${language}... apni kahani boliye`);
        return;
      } catch {
        // Fall back to MediaRecorder + /transcribe
      }
    }

    // Fallback: record audio and transcribe via AI Engine /transcribe
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {type: 'audio/webm'});
        setMicStatus('Transcribing your spoken story via Whisper...');
        try {
          const form = new FormData();
          form.append('file', blob, 'story.webm');
          const res = await fetch(`${getAiEngineHttpBaseUrl()}/transcribe`, {method: 'POST', body: form});
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = (await res.json()) as {transcription?: string};
          if (data.transcription) {
            setStoryText((prev) => (prev.trim() ? `${prev.trim()} ${data.transcription}` : data.transcription || ''));
          }
          setMicStatus('');
        } catch (err) {
          setStatusError(err instanceof Error ? err.message : 'Whisper transcription unavailable.');
          setMicStatus('');
        }
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setIsListeningMic(true);
      setMicStatus('Recording your story... bolne ke baad Stop dabayein');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Microphone access denied.');
    }
  };

  const handleBrowserPreview = () => {
    setStatusError('');
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setStatusError('Browser speech preview is not supported here.');
      return;
    }
    if (isSpeakingPreview) {
      window.speechSynthesis.cancel();
      setIsSpeakingPreview(false);
      return;
    }
    const clean = storyText.trim();
    if (!clean) return;

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = activeLangMeta.bcp47;
    const pacingMult = pacing === 'slow' ? 0.85 : pacing === 'fast' ? 1.18 : 1.0;
    utter.rate = Math.max(0.6, Math.min(1.6, activeVoice.rate * pacingMult));
    utter.pitch = activeVoice.pitch;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = activeLangMeta.bcp47.split('-')[0].toLowerCase();
    const matchingLang = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (matchingLang.length > 0) {
      const genderHint = activeVoice.gender === 'female' ? /female|woman|heera|kalpana|swara|zira|samantha/i : /male|man|hemant|madhur|david|alex|ravi/i;
      utter.voice = matchingLang.find((v) => genderHint.test(v.name)) || matchingLang[0];
    }

    utter.onend = () => setIsSpeakingPreview(false);
    utter.onerror = () => setIsSpeakingPreview(false);
    setIsSpeakingPreview(true);
    window.speechSynthesis.speak(utter);
  };

  const handleGenerateStudioVoiceover = async () => {
    const clean = storyText.trim();
    if (!clean) return;
    setIsGeneratingStudio(true);
    setStatusError('');
    setStudioAudioUrl('');
    setStudioAudioBlob(null);
    setExportOutput(null);

    try {
      const base = getAiEngineHttpBaseUrl();
      const voicesRes = await fetch(`${base}/voices`);
      if (!voicesRes.ok) throw new Error('AI Engine backend offline — use Instant Preview or start AI Engine.');
      const voicesData = (await voicesRes.json()) as {voices?: Array<{voice_id: string}>};
      const voiceId = voicesData.voices?.[0]?.voice_id;
      if (!voiceId) {
        throw new Error('No saved voice profile on AI Engine yet. Use Instant Preview or save a 5–15s voice sample first.');
      }

      const synthRes = await fetch(`${base}/synthesize`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          text: clean,
          voice_id: voiceId,
          model: 'auto',
          style_prompt: `${activeVoice.stylePrompt}. ${activeStyleMeta.prompt}. Language: ${language}.`,
          tone: activeVoice.tone,
          pacing,
        }),
      });
      if (!synthRes.ok) {
        const txt = await synthRes.text();
        throw new Error(`Synthesis error (${synthRes.status}): ${txt}`);
      }
      const data = (await synthRes.json()) as {wav_url: string};
      setStudioAudioUrl(data.wav_url);
      try {
        const audioFetch = await fetch(data.wav_url);
        if (audioFetch.ok) setStudioAudioBlob(await audioFetch.blob());
      } catch {
        // Playback URL still works directly
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to generate studio voiceover.');
    } finally {
      setIsGeneratingStudio(false);
    }
  };

  const handleExportSyncedVideo = async () => {
    if (!videoFile || !studioAudioBlob) return;
    setIsExportingVideo(true);
    setStatusError('');
    try {
      const res = await exportDubViaRest({
        dubAudio: studioAudioBlob,
        dubFilename: 'voiceover.wav',
        video: videoFile,
        videoFilename: videoFile.name,
        targetDurationSec: videoDurationSec > 0 ? videoDurationSec : undefined,
        autoSubtitles: true,
      });
      setExportOutput({output_url: res.output_url, srt_url: res.srt_url});
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Video merge failed.');
    } finally {
      setIsExportingVideo(false);
    }
  };

  return (
    <section
      aria-labelledby="practice-voiceover-heading"
      className="rounded-2xl border border-amber-500/30 bg-slate-900/80 backdrop-blur-md p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-2">
              <h2 id="practice-voiceover-heading" className="text-base sm:text-lg font-bold text-white">
                AI Voiceover &amp; Storytelling Studio
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Practice Voiceover
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Video ki kahani likho ya mic khol kar bolo — AI multi-language Male/Female voices me sahi timing ke saath narrate aur video par sync karega.
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: Story Input (Type or Speak via Mic) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="vf-vo-story" className="text-xs font-semibold text-slate-200">
            1. Video ki Kahani (Likho ya Mic se Bolo)
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setStoryText(
                  'Ek chhote se gaon me ek ladka rehta tha jo har roz aasman ki taraf dekh kar apna sapna dekhta tha. Ek din uski zindagi badal gayi...',
                )
              }
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              Sample Story
            </button>
            <button
              type="button"
              onClick={() => void handleToggleMicStory()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                isListeningMic
                  ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {isListeningMic ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isListeningMic ? 'Stop Mic' : 'Mic se Kahani Bolo'}</span>
            </button>
          </div>
        </div>
        <textarea
          id="vf-vo-story"
          rows={3}
          value={storyText}
          onChange={(e) => setStoryText(e.target.value)}
          placeholder="Yahan apni video ki kahani likhein ya upar 'Mic se Kahani Bolo' dabakar bol dein..."
          className="w-full rounded-xl bg-slate-950/90 border border-slate-700 focus:border-amber-400 focus:outline-none p-3 text-sm text-slate-100 placeholder:text-slate-500"
        />
        {micStatus && <p className="text-xs text-amber-300">{micStatus}</p>}
      </div>

      {/* Step 2: Language, Gender, Default AI Voice & Style */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-xs text-slate-300 space-y-1">
          <span className="inline-flex items-center gap-1 font-medium">
            <Languages className="w-3.5 h-3.5 text-amber-400" /> Language
          </span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
          >
            {VOICEOVER_LANGUAGES.map((l) => (
              <option key={l.label} value={l.label}>
                {l.label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-slate-300 space-y-1">
          <span className="font-medium">Speaking Style / Emotion</span>
          <select
            value={selectedStyle}
            onChange={(e) => setSelectedStyle(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
          >
            {NARRATION_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-slate-300 space-y-1">
          <span className="font-medium">Timing / Pacing</span>
          <select
            value={pacing}
            onChange={(e) => setPacing(e.target.value as 'slow' | 'medium' | 'fast')}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
          >
            <option value="slow">Slow &amp; Dramatic (0.85x)</option>
            <option value="medium">Natural Storytelling (1.0x)</option>
            <option value="fast">Fast Creator Hook (1.18x)</option>
          </select>
        </label>
      </div>

      {/* Default Male / Female Voice Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">2. Default AI Narrator Voice (Male / Female)</span>
          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
            {(['all', 'male', 'female'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`px-2.5 py-0.5 rounded-md capitalize transition-colors ${
                  genderFilter === g ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {filteredVoices.map((v) => {
            const active = v.id === selectedVoiceId;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoiceId(v.id)}
                className={`text-left rounded-xl p-2.5 border transition-all ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{v.name}</span>
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    {v.gender}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{v.role}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Optional Video Upload for Timing Sync */}
      <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            <span>3. Optional Video (AI Timing Sync ke liye)</span>
          </label>
          {videoDurationSec > 0 && (
            <span className="text-[11px] font-mono text-emerald-300">
              Detected Duration: {videoDurationSec.toFixed(1)}s (Auto Timing Sync Ready)
            </span>
          )}
        </div>
        <input
          type="file"
          accept="video/*"
          onChange={handleVideoPick}
          className="w-full text-xs text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200"
        />
        {videoUrl && (
          <video
            src={videoUrl}
            controls
            onLoadedMetadata={(e) => setVideoDurationSec(e.currentTarget.duration || 0)}
            className="w-full max-h-44 rounded-lg bg-black"
          />
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={!storyText.trim()}
          onClick={handleBrowserPreview}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-bold text-slate-950"
        >
          {isSpeakingPreview ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{isSpeakingPreview ? 'Stop Preview' : 'Instant AI Voiceover Preview'}</span>
        </button>

        <button
          type="button"
          disabled={!storyText.trim() || isGeneratingStudio}
          onClick={() => void handleGenerateStudioVoiceover()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
        >
          {isGeneratingStudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{isGeneratingStudio ? 'Generating 48kHz WAV...' : 'Generate Studio 48kHz WAV'}</span>
        </button>

        {videoFile && studioAudioBlob && (
          <button
            type="button"
            disabled={isExportingVideo}
            onClick={() => void handleExportSyncedVideo()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
          >
            {isExportingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
            <span>{isExportingVideo ? 'Syncing & Merging MP4...' : 'Merge Voiceover + Video + SRT'}</span>
          </button>
        )}
      </div>

      {statusError && <p className="text-xs text-rose-400">{statusError}</p>}

      {studioAudioUrl && (
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 flex flex-wrap items-center gap-3">
          <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
          <audio controls src={studioAudioUrl} className="h-8 flex-1 min-w-[200px]" />
          <a
            href={studioAudioUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            <span>WAV</span>
          </a>
        </div>
      )}

      {exportOutput && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-3 flex flex-wrap items-center gap-2 text-xs">
          <a
            href={exportOutput.output_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Synced Video (MP4)</span>
          </a>
          <a
            href={exportOutput.srt_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download .SRT Subtitles</span>
          </a>
        </div>
      )}
    </section>
  );
};
