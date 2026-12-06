import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  Film,
  Headphones,
  HelpCircle,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import {Tactile3DButton} from './Studio3DControls';
import {ModeSpatialPanel} from './CosmicSpatialTransition';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';
import {GOOGLE_AI_STUDIO_KEY_URL} from './ByokSettingsModal';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';
import {
  SUPPORTED_LANGUAGES,
  VOICE_GENRES,
  getGenreById,
  type DrillScene,
  type ProgressEntry,
  type ScriptCueLine,
  type VoiceAnalysisReport,
} from '../data/voiceCatalog';
import {
  analyzeVocalPerformanceFrames,
  audioBufferToChannels,
  base64ToBytes,
  bytesToBase64,
  computeRmsDb,
  computeStabilityScore,
  detectLipActivityWindows,
  detectPitchAutocorrelation,
  encodeWavFromChannels,
  type LipActivityWindow,
  type VocalAcousticDiagnostics,
} from '../utils/audioAnalysis';
import {toLocalDateKey, type StoredRecordingEntry} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';
import {localizeDefaultSceneIfKnown} from '../data/offlineLocalizedScenes';
import {
  analyzeVoiceTake,
  detectVideoCues,
  extractMonoWavBase64FromVideo,
  generateAiDrill,
  isMissingByokKeyError,
  translateScriptLines,
} from '../services/geminiClient';
import {buildTimedScriptLines} from '../utils/scriptBuilder';
import {AICoachPanel} from './AICoachPanel';
import {
  LiveTelemetryCanvas,
  createInitialTelemetryStore,
  type TelemetryUiSnapshot,
} from './LiveTelemetryCanvas';
import {ProAudioEditor, type StudioTake} from './ProAudioEditor';

interface DubStudioProps {
  activeScene: DrillScene;
  storedRecordings: StoredRecordingEntry[];
  recordingsLoading: boolean;
  storageWarning: string;
  onDismissStorageWarning: () => void;
  onDeleteRecording: (id: string) => void;
  uiLanguage: string;
  onChangeUiLanguage: (lang: string) => void;
  hasByokKey: boolean;
  onSaveByokKey: (key: string) => void;
  onOpenSettings: () => void;
  onUpdateScene: (scene: DrillScene) => void;
  onSaveRecording: (entry: StoredRecordingEntry) => void;
  onUpdateRecordingAudio: (
    id: string,
    durationSec: number,
    audioBlob: Blob,
    mimeType: string,
  ) => void;
  onSaveProgress: (entry: ProgressEntry) => void;
  onAwardXp?: (amount: number) => void;
}

const MAX_VIDEO_FILE_BYTES = 180 * 1024 * 1024;
const MAX_AUDIO_DECODE_BYTES = 60 * 1024 * 1024;

function analyzeBufferTelemetry(
  buffer: AudioBuffer,
  fallbackPitchHz: number,
  targetPitchMinHz?: number,
  targetPitchMaxHz?: number,
): {
  avgPitchHz: number;
  pitchStability: number;
  peakDb: number;
  pitchSamples: number[];
  dbSamples: number[];
  breakFlags: boolean[];
  previewWaveform: Float32Array;
  diagnostics: VocalAcousticDiagnostics;
} {
  const channel = buffer.getChannelData(0);
  const diagnostics = analyzeVocalPerformanceFrames(channel, buffer.sampleRate, {
    targetPitchMinHz,
    targetPitchMaxHz,
  });

  const windowSize = 2048;
  const step = Math.max(windowSize, Math.floor(channel.length / 48));
  const pitchSamples: number[] = [];
  const dbSamples: number[] = [];
  const breakFlags: boolean[] = [];

  for (let offset = 0; offset + windowSize <= channel.length; offset += step) {
    const tSec = offset / buffer.sampleRate;
    const frame = channel.subarray(offset, offset + windowSize);
    const db = computeRmsDb(frame);
    dbSamples.push(db);
    const pitch = detectPitchAutocorrelation(frame, buffer.sampleRate);
    if (pitch !== null) {
      pitchSamples.push(pitch);
    }
    const nearBreak = diagnostics.breakEvents.some(
      (b) => tSec >= b.startSec - 0.08 && tSec <= b.endSec + 0.08,
    );
    breakFlags.push(nearBreak);
  }

  const avgPitchHz =
    diagnostics.avgPitchHz > 0
      ? diagnostics.avgPitchHz
      : pitchSamples.length > 0
        ? Math.round(pitchSamples.reduce((a, b) => a + b, 0) / pitchSamples.length)
        : fallbackPitchHz;
  const peakDb = diagnostics.peakDb > -60 ? diagnostics.peakDb : dbSamples.length > 0 ? Math.max(...dbSamples) : -18;
  const pitchStability =
    diagnostics.pitchStability > 0
      ? diagnostics.pitchStability
      : pitchSamples.length > 0
        ? computeStabilityScore(pitchSamples)
        : 0;

  return {
    avgPitchHz,
    pitchStability,
    peakDb,
    pitchSamples,
    dbSamples,
    breakFlags,
    previewWaveform: channel.slice(0, 512),
    diagnostics,
  };
}

function formatMicErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  const msg = err instanceof Error ? err.message : 'Microphone access failed.';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission denied. On Android WebView / Chrome: open Settings > Apps > VoiceForge (or browser Site Settings) > Permissions > Microphone > Allow, then try again. You can also import an existing audio file below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No active microphone device detected. Plug in a headset/mic or import an audio recording file below.';
  }
  if (name === 'NotReadableError') {
    return 'Microphone is busy in another app. Close other recording apps and tap Record again.';
  }
  return `${msg} (You can also import an existing audio recording file.)`;
}

export const DubStudio: React.FC<DubStudioProps> = React.memo(({
  activeScene,
  storedRecordings,
  recordingsLoading,
  storageWarning,
  onDismissStorageWarning,
  onDeleteRecording,
  uiLanguage,
  onChangeUiLanguage,
  hasByokKey,
  onSaveByokKey,
  onOpenSettings,
  onUpdateScene,
  onSaveRecording,
  onUpdateRecordingAudio,
  onSaveProgress,
  onAwardXp,
}) => {
  const t = getUiStrings(uiLanguage);
  const [sceneMode, setSceneMode] = useState<'ai-scene' | 'custom-video'>('ai-scene');
  const [selectedLanguage, setSelectedLanguage] = useState(uiLanguage || activeScene.language);
  const [selectedGenreId, setSelectedGenreId] = useState(activeScene.genreId);
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [pendingTargetLanguage, setPendingTargetLanguage] = useState<string | null>(null);
  const [sceneError, setSceneError] = useState('');
  const [sceneNotice, setSceneNotice] = useState('');
  const [showNoticeTutorial, setShowNoticeTutorial] = useState(false);
  const [isEditingScript, setIsEditingScript] = useState(false);
  const [customScriptDraft, setCustomScriptDraft] = useState('');

  // Custom video & backing audio state (Option B)
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(20);
  const [backingAudioBuffer, setBackingAudioBuffer] = useState<AudioBuffer | null>(null);
  const [videoLipWindows, setVideoLipWindows] = useState<LipActivityWindow[]>([]);
  const [originalAudioMixPct, setOriginalAudioMixPct] = useState(25);
  const [isDetectingCues, setIsDetectingCues] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const sceneSim = useCosmicSimulation(
    isGeneratingScene || isDetectingCues || isTranslating,
    true,
    Boolean(sceneError),
  );
  const audioImportRef = useRef<HTMLInputElement | null>(null);

  // Storyboard playback & cue cursor
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlayingScenePreview, setIsPlayingScenePreview] = useState(false);

  // Mic Recording & Non-Re-Rendering Canvas Telemetry Ref + Throttled UI Snapshot (~10fps)
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [micError, setMicError] = useState('');
  const telemetryRef = useRef(createInitialTelemetryStore());
  const [telemetrySnapshot, setTelemetrySnapshot] = useState<TelemetryUiSnapshot>({
    pitchHz: null,
    db: -60,
    stability: 0,
    hasData: false,
    breakCount: 0,
  });

  // Takes & Analysis
  const [takes, setTakes] = useState<StudioTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<VoiceAnalysisReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const recordStartRef = useRef<number>(0);
  const pitchSamplesRef = useRef<number[]>([]);
  const dbSamplesRef = useRef<number[]>([]);
  const liveBreakCountRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const hydratedIdsRef = useRef<Set<string>>(new Set());
  const translationReqIdRef = useRef<number>(0);
  const prevUiLangRef = useRef<string>(uiLanguage);

  const genre = getGenreById(selectedGenreId);
  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) || null,
    [takes, activeTakeId],
  );
  const previousTake = useMemo(
    () => takes.find((t) => t.id !== activeTakeId) || null,
    [takes, activeTakeId],
  );
  const activeDiagnostics = useMemo(() => {
    if (!activeTake) return null;
    if (activeTake.diagnostics) return activeTake.diagnostics;
    return analyzeVocalPerformanceFrames(
      activeTake.audioBuffer.getChannelData(0),
      activeTake.audioBuffer.sampleRate,
      {targetPitchMinHz: genre.targetPitchMinHz, targetPitchMaxHz: genre.targetPitchMaxHz},
    );
  }, [activeTake, genre.targetPitchMinHz, genre.targetPitchMaxHz]);
  const previousDiagnostics = useMemo(() => {
    if (!previousTake) return null;
    if (previousTake.diagnostics) return previousTake.diagnostics;
    return analyzeVocalPerformanceFrames(
      previousTake.audioBuffer.getChannelData(0),
      previousTake.audioBuffer.sampleRate,
      {targetPitchMinHz: genre.targetPitchMinHz, targetPitchMaxHz: genre.targetPitchMaxHz},
    );
  }, [previousTake, genre.targetPitchMinHz, genre.targetPitchMaxHz]);
  const fullScriptText = useMemo(
    () => activeScene.lines.map((l) => l.text).join(' '),
    [activeScene.lines],
  );

  useEffect(() => {
    setSelectedGenreId(activeScene.genreId);
    setPlayheadSec(0);
    setAnalysis(null);
  }, [activeScene.id, activeScene.genreId]);

  // Rehydrate user recordings persisted in IndexedDB across sessions, sync deletions, or clear on Reset
  useEffect(() => {
    const storedIds = new Set(storedRecordings.map((r) => r.id));
    setTakes((prev) => {
      const filtered = prev.filter((item) => storedIds.has(item.id));
      return filtered.length === prev.length ? prev : filtered;
    });

    if (storedRecordings.length === 0) {
      hydratedIdsRef.current.clear();
      setTakes([]);
      setActiveTakeId(null);
      telemetryRef.current = createInitialTelemetryStore();
      setTelemetrySnapshot({pitchHz: null, db: -60, stability: 0, hasData: false});
      setAnalysis(null);
      return;
    }

    setActiveTakeId((prevId) => {
      if (prevId && storedIds.has(prevId)) return prevId;
      return storedRecordings[0]?.id || null;
    });

    const toDecode = storedRecordings.filter(
      (rec) => (rec.audioBlob || rec.audioBase64) && !hydratedIdsRef.current.has(rec.id),
    );
    if (toDecode.length === 0) return;

    let cancelled = false;
    const hydrate = async () => {
      const ctx = new AudioContext();
      try {
        const decodedTakes: StudioTake[] = [];
        for (const rec of toDecode) {
          hydratedIdsRef.current.add(rec.id);
          try {
            const ab = rec.audioBlob
              ? await rec.audioBlob.arrayBuffer()
              : rec.audioBase64
                ? (base64ToBytes(rec.audioBase64).buffer as ArrayBuffer)
                : null;
            if (!ab) continue;
            const buffer = await ctx.decodeAudioData(ab.slice(0));
            const blob = rec.audioBlob || new Blob([ab], {type: rec.mimeType || 'audio/wav'});
            const diag = analyzeVocalPerformanceFrames(buffer.getChannelData(0), buffer.sampleRate);
            decodedTakes.push({
              id: rec.id,
              title: rec.title,
              createdAt: rec.createdAt,
              durationSec: buffer.duration,
              audioBuffer: buffer,
              blob,
              mimeType: rec.mimeType || 'audio/wav',
              avgPitchHz: rec.avgPitchHz,
              pitchStability: rec.pitchStability,
              peakDb: rec.peakDb,
              diagnostics: diag,
            });
          } catch {
            // Skip corrupted audio entry gracefully
          }
          await new Promise((resolve) => window.setTimeout(resolve, 0));
          if (cancelled) break;
        }
        if (!cancelled && decodedTakes.length > 0) {
          setTakes((prev) => {
            const existingIds = new Set(prev.map((t) => t.id));
            return [...prev, ...decodedTakes.filter((t) => !existingIds.has(t.id))];
          });
          setActiveTakeId((prevId) => prevId || decodedTakes[0].id);
        }
      } finally {
        void ctx.close();
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [storedRecordings]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, originalAudioMixPct / 100));
    }
  }, [originalAudioMixPct]);

  useEffect(() => {
    if (!isPlayingScenePreview) return;
    const total = sceneMode === 'custom-video' ? videoDurationSec : activeScene.durationSec;
    const interval = window.setInterval(() => {
      setPlayheadSec((prev) => {
        if (sceneMode === 'custom-video' && videoRef.current) {
          return videoRef.current.currentTime;
        }
        if (prev + 0.1 >= total) {
          setIsPlayingScenePreview(false);
          return 0;
        }
        return Number((prev + 0.1).toFixed(1));
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [isPlayingScenePreview, sceneMode, videoDurationSec, activeScene.durationSec]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  useEffect(() => {
    cosmicAudio.setMicRecordingActive(isRecording);
    return () => {
      cosmicAudio.setMicRecordingActive(false);
    };
  }, [isRecording]);

  const persistAndActivateDecodedAudio = (
    title: string,
    decoded: AudioBuffer,
    blob: Blob,
    mimeType: string,
    measured?: {
      avgPitchHz: number;
      pitchStability: number;
      peakDb: number;
      diagnostics?: VocalAcousticDiagnostics;
    },
  ) => {
    const computedStats = analyzeBufferTelemetry(
      decoded,
      activeScene.targetPitchHz,
      genre.targetPitchMinHz,
      genre.targetPitchMaxHz,
    );
    const diag = measured?.diagnostics || computedStats.diagnostics;
    const avgPitchHz = measured?.avgPitchHz || computedStats.avgPitchHz;
    const pitchStability = measured?.pitchStability || computedStats.pitchStability;
    const peakDb = measured?.peakDb ?? computedStats.peakDb;

    const store = telemetryRef.current;
    store.pitchHistory = computedStats.pitchSamples;
    store.dbHistory = computedStats.dbSamples;
    store.breakFlagsHistory = computedStats.breakFlags;
    store.liveStability = pitchStability;
    store.pitchHz = computedStats.pitchSamples[computedStats.pitchSamples.length - 1] ?? null;
    store.db = peakDb;
    store.waveform = computedStats.previewWaveform;
    store.clipping = diag.clippingCount >= 2;
    store.lastBreakAlert =
      diag.breakEvents.length > 0
        ? diag.breakEvents[0].summary
        : undefined;
    store.dirty = true;
    setTelemetrySnapshot({
      pitchHz: store.pitchHz,
      db: peakDb,
      stability: pitchStability,
      hasData: true,
      breakCount: diag.breakEvents.length,
      lastBreakAlert: store.lastBreakAlert,
      clipping: store.clipping,
    });

    const now = Date.now();
    const takeId = `take-${now}`;
    hydratedIdsRef.current.add(takeId);

    const newTake: StudioTake = {
      id: takeId,
      title,
      createdAt: new Date(now).toLocaleTimeString(),
      durationSec: decoded.duration,
      audioBuffer: decoded,
      blob,
      mimeType,
      avgPitchHz,
      pitchStability,
      peakDb,
      diagnostics: diag,
    };

    setTakes((prev) => [newTake, ...prev]);
    setActiveTakeId(takeId);

    onSaveRecording({
      id: takeId,
      title,
      createdAt: newTake.createdAt,
      timestamp: now,
      dateKey: toLocalDateKey(now),
      durationSec: Number(decoded.duration.toFixed(2)),
      avgPitchHz,
      pitchStability,
      peakDb: Number(peakDb.toFixed(1)),
      mimeType,
      audioBlob: blob,
    });
  };

  const handleTranslateOnLanguageSwitch = async (targetLang: string) => {
    const cleanTarget = targetLang.trim() || 'English';
    const fromLanguage = activeScene.language;
    const tTarget = getUiStrings(cleanTarget);

    setSelectedLanguage(cleanTarget);
    prevUiLangRef.current = cleanTarget;
    onChangeUiLanguage(cleanTarget);
    setSceneError('');
    setSceneNotice('');

    const {scene: offlineScene, translatedOffline} = localizeDefaultSceneIfKnown(
      activeScene,
      cleanTarget,
    );
    if (translatedOffline) {
      onUpdateScene(offlineScene);
    }

    if (fromLanguage.trim().toLowerCase() === cleanTarget.trim().toLowerCase()) {
      translationReqIdRef.current += 1;
      setPendingTargetLanguage(null);
      setIsTranslating(false);
      return;
    }

    // If built-in scene was translated offline cleanly and user has no BYOK key, show calm non-blocking prompt & skip throwing error
    if (translatedOffline && !hasByokKey) {
      translationReqIdRef.current += 1;
      setPendingTargetLanguage(null);
      setIsTranslating(false);
      if (cleanTarget.toLowerCase() !== 'english') {
        setSceneNotice(tTarget.byokOfflineBuiltInApplied);
      }
      return;
    }

    const reqId = ++translationReqIdRef.current;
    setPendingTargetLanguage(cleanTarget);
    setIsTranslating(true);
    try {
      const translated = await translateScriptLines({
        lines: activeScene.lines,
        fromLanguage,
        toLanguage: cleanTarget,
        genreName: genre.name,
        directorBrief: activeScene.directorBrief,
      });

      if (translationReqIdRef.current !== reqId) return;

      onUpdateScene({
        ...(translatedOffline ? offlineScene : activeScene),
        language: cleanTarget,
        directorBrief: translated.directorBrief || offlineScene.directorBrief,
        lines: translated.lines,
      });
      setPendingTargetLanguage(null);
      setSceneNotice('');
    } catch (err) {
      if (translationReqIdRef.current !== reqId) return;
      if (isMissingByokKeyError(err)) {
        setSceneNotice(
          translatedOffline
            ? tTarget.byokOfflineBuiltInApplied
            : tTarget.byokScriptTranslateNotice,
        );
      } else {
        setSceneError(
          err instanceof Error
            ? err.message
            : `Could not translate script into ${cleanTarget}.`,
        );
      }
    } finally {
      if (translationReqIdRef.current === reqId) {
        setIsTranslating(false);
      }
    }
  };

  useEffect(() => {
    const uiLower = uiLanguage.trim().toLowerCase();
    const sceneLower = activeScene.language.trim().toLowerCase();
    if (prevUiLangRef.current.trim().toLowerCase() !== uiLower || uiLower !== sceneLower) {
      prevUiLangRef.current = uiLanguage;
      if (uiLower !== sceneLower) {
        void handleTranslateOnLanguageSwitch(uiLanguage);
      } else {
        setSelectedLanguage(uiLanguage);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uiLanguage]);

  useEffect(() => {
    if (hasByokKey && pendingTargetLanguage) {
      setShowNoticeTutorial(false);
      void handleTranslateOnLanguageSwitch(pendingTargetLanguage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasByokKey]);

  const handleImportAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMicError('');
    setAnalysisError('');

    if (file.size > MAX_AUDIO_DECODE_BYTES) {
      setMicError(
        'Audio file exceeds 60 MB safe decode limit for mobile WebView. Please trim or convert to a smaller WAV/MP3.',
      );
      return;
    }

    const ctx = new AudioContext();
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const telemetry = analyzeBufferTelemetry(decoded, activeScene.targetPitchHz);
      persistAndActivateDecodedAudio(
        `${activeScene.title} · ${file.name}`,
        decoded,
        file,
        file.type || 'audio/wav',
        {
          avgPitchHz: telemetry.avgPitchHz,
          pitchStability: telemetry.pitchStability,
          peakDb: telemetry.peakDb,
          diagnostics: telemetry.diagnostics,
        },
      );
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `Could not decode imported audio file: ${err.message}`
          : 'Unsupported or corrupted audio file.',
      );
    } finally {
      void ctx.close();
    }
  };

  const handleGenerateAiStoryboardScene = async () => {
    setSceneError('');
    setPendingTargetLanguage(null);
    setIsGeneratingScene(true);
    try {
      const data = await generateAiDrill({
        language: selectedLanguage,
        genre: genre.name,
        durationSec: 30,
      });

      onUpdateScene({
        id: `scene-${Date.now()}`,
        title: data.title || `${genre.shortName} Storyboard`,
        language: selectedLanguage,
        genreId: genre.id,
        genreName: genre.name,
        durationSec: data.durationSec || 30,
        sceneSummary: data.sceneSummary || genre.description,
        directorBrief: data.directorBrief || genre.cueStyle,
        targetPitchHz: data.targetPitchHz || genre.targetPitchMinHz + 20,
        targetWpm: data.targetWpm || genre.targetWpm,
        storyboardImage: genre.storyboardImage,
        lines: Array.isArray(data.lines) ? data.lines : activeScene.lines,
      });
    } catch (err) {
      setSceneError(err instanceof Error ? err.message : 'Failed to generate AI scene');
    } finally {
      setIsGeneratingScene(false);
    }
  };

  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSceneError('');

    const allowedExt = /\.(mp4|webm|mov|m4v|mkv)$/i;
    if (file.type && !file.type.startsWith('video/') && !allowedExt.test(file.name)) {
      setSceneError('Unsupported video format. Select an MP4, WebM, or MOV video file.');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      setSceneError(
        'Video file exceeds 180 MB WebView limit. Compress or trim the clip before importing.',
      );
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl(nextUrl);
    setVideoFileName(file.name);
    setSceneMode('custom-video');

    // Safely extract backing audio track for Vocal Remover / Stem Separation & real AI cue timing
    if (file.size <= MAX_AUDIO_DECODE_BYTES) {
      const ctx = new AudioContext();
      try {
        const ab = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        setBackingAudioBuffer(decoded);
        setVideoDurationSec(Math.max(2, Math.round(decoded.duration)));
        const detectedWindows = detectLipActivityWindows(
          decoded.getChannelData(0),
          decoded.sampleRate,
          0.05,
          0.015,
        );
        setVideoLipWindows(detectedWindows);
      } catch {
        setBackingAudioBuffer(null);
        setVideoLipWindows([]);
      } finally {
        void ctx.close();
      }
    } else {
      setBackingAudioBuffer(null);
      setVideoLipWindows([]);
    }
  };

  const handleDetectVideoCues = async () => {
    setSceneError('');
    setPendingTargetLanguage(null);
    setIsDetectingCues(true);
    try {
      const compactAudio = backingAudioBuffer
        ? extractMonoWavBase64FromVideo(backingAudioBuffer, 45)
        : null;

      const data = await detectVideoCues({
        fileName: videoFileName || 'uploaded-video.mp4',
        durationSec: videoDurationSec,
        language: selectedLanguage,
        genre: genre.name,
        audioBase64: compactAudio?.audioBase64,
        audioMimeType: compactAudio?.mimeType,
        detectedLipWindows: videoLipWindows,
      });

      onUpdateScene({
        ...activeScene,
        id: `video-cues-${Date.now()}`,
        title: videoFileName ? `Dub: ${videoFileName}` : activeScene.title,
        language: selectedLanguage,
        genreId: genre.id,
        genreName: genre.name,
        durationSec: videoDurationSec,
        sceneSummary: data.sceneSummary || activeScene.sceneSummary,
        lines: Array.isArray(data.lines) ? (data.lines as ScriptCueLine[]) : activeScene.lines,
      });
    } catch (err) {
      setSceneError(err instanceof Error ? err.message : 'Failed to detect AI script cues');
    } finally {
      setIsDetectingCues(false);
    }
  };

  const startMicRecording = async () => {
    setMicError('');
    setAnalysisError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone recording API is unavailable in this browser context.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      const recorderMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, {mimeType: recorderMime});
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      pitchSamplesRef.current = [];
      dbSamplesRef.current = [];
      liveBreakCountRef.current = 0;

      telemetryRef.current = createInitialTelemetryStore();
      setTelemetrySnapshot({
        pitchHz: null,
        db: -60,
        stability: 0,
        hasData: false,
        breakCount: 0,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        cancelAnimationFrame(rafRef.current);
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(chunksRef.current, {type: recorderMime});
        const arrayBuf = await blob.arrayBuffer();
        const decodeCtx = new AudioContext();
        try {
          const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
          const fullStats = analyzeBufferTelemetry(
            decoded,
            activeScene.targetPitchHz,
            genre.targetPitchMinHz,
            genre.targetPitchMaxHz,
          );
          const validPitches = pitchSamplesRef.current;
          const avgPitch =
            fullStats.avgPitchHz > 0
              ? fullStats.avgPitchHz
              : validPitches.length > 0
                ? Math.round(validPitches.reduce((a, b) => a + b, 0) / validPitches.length)
                : activeScene.targetPitchHz;
          const peakDb =
            fullStats.peakDb > -60
              ? fullStats.peakDb
              : dbSamplesRef.current.length > 0
                ? Math.max(...dbSamplesRef.current)
                : -18;
          const stability =
            fullStats.pitchStability > 0
              ? fullStats.pitchStability
              : validPitches.length > 0
                ? computeStabilityScore(validPitches)
                : 0;

          persistAndActivateDecodedAudio(
            `${activeScene.title} · Take ${storedRecordings.length + 1}`,
            decoded,
            blob,
            recorderMime,
            {
              avgPitchHz: avgPitch,
              pitchStability: stability,
              peakDb,
              diagnostics: fullStats.diagnostics,
            },
          );
        } catch (decodeErr) {
          setMicError(
            decodeErr instanceof Error
              ? `Recorded clip could not be decoded: ${decodeErr.message}`
              : 'Recorded clip could not be decoded.',
          );
        } finally {
          void decodeCtx.close();
          if (audioCtxRef.current) {
            void audioCtxRef.current.close();
            audioCtxRef.current = null;
          }
        }
      };

      const timeDomain = new Float32Array(analyser.fftSize);
      const waveformBuf = new Float32Array(512);
      telemetryRef.current.waveform = waveformBuf;
      recordStartRef.current = performance.now();
      setRecordElapsedSec(0);
      setIsRecording(true);
      recorder.start(150);

      if (sceneMode === 'custom-video' && videoRef.current) {
        videoRef.current.currentTime = 0;
        videoRef.current.volume = Math.max(0, Math.min(1, originalAudioMixPct / 100));
        void videoRef.current.play().catch(() => {});
      }
      setIsPlayingScenePreview(true);
      setPlayheadSec(0);

      let lastPitchTs = 0;
      let lastUiTs = 0;
      let cachedPitch: number | null = null;
      let lastValidPitch: number | null = null;

      const pumpTelemetry = () => {
        const nowTs = performance.now();
        analyser.getFloatTimeDomainData(timeDomain);
        const db = computeRmsDb(timeDomain);
        let peakAbs = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const a = Math.abs(timeDomain[i]);
          if (a > peakAbs) peakAbs = a;
        }
        const isClipping = peakAbs >= 0.97;

        // Throttle pitch autocorrelation to ~80ms (~12fps) for smooth WebView perf
        if (nowTs - lastPitchTs >= 80) {
          lastPitchTs = nowTs;
          const prevPitch = cachedPitch;
          cachedPitch = detectPitchAutocorrelation(timeDomain, ctx.sampleRate);
          let frameBreak = isClipping;
          if (cachedPitch !== null) {
            if (lastValidPitch !== null && lastValidPitch > 0) {
              const jumpSt = Math.abs(12 * Math.log2(cachedPitch / lastValidPitch));
              if (jumpSt >= 4.5 && db > -40) {
                frameBreak = true;
                liveBreakCountRef.current += 1;
                telemetryRef.current.lastBreakAlert = `Pitch crack (${jumpSt.toFixed(1)} st) — steady your airflow.`;
              }
            }
            lastValidPitch = cachedPitch;
            pitchSamplesRef.current.push(cachedPitch);
          } else if (prevPitch !== null && db > -24) {
            frameBreak = true;
            liveBreakCountRef.current += 1;
            telemetryRef.current.lastBreakAlert =
              'Vocal dropout under energy — support breath through the peak.';
          }
          if (isClipping) {
            telemetryRef.current.clipping = true;
            telemetryRef.current.lastBreakAlert = 'Mic clipping (> -1 dB) — step 4–6 in back.';
          }

          dbSamplesRef.current.push(db);
          const store = telemetryRef.current;
          store.pitchHistory.push(cachedPitch);
          if (store.pitchHistory.length > 80) store.pitchHistory.shift();
          store.dbHistory.push(db);
          if (store.dbHistory.length > 80) store.dbHistory.shift();
          store.breakFlagsHistory.push(frameBreak);
          if (store.breakFlagsHistory.length > 80) store.breakFlagsHistory.shift();
          store.pitchHz = cachedPitch;
          if (pitchSamplesRef.current.length > 0) {
            store.liveStability = computeStabilityScore(pitchSamplesRef.current.slice(-30));
          }
        }

        // Reuse preallocated waveform buffer without allocating on every animation frame
        waveformBuf.set(timeDomain.subarray(0, 512));
        telemetryRef.current.db = db;
        telemetryRef.current.dirty = true;

        // Throttle React UI telemetry badges & timer to ~100ms (~10fps)
        if (nowTs - lastUiTs >= 100) {
          lastUiTs = nowTs;
          const elapsed = (nowTs - recordStartRef.current) / 1000;
          setRecordElapsedSec(elapsed);
          setPlayheadSec(elapsed);
          setTelemetrySnapshot({
            pitchHz: telemetryRef.current.pitchHz,
            db,
            stability: telemetryRef.current.liveStability,
            hasData: true,
            breakCount: liveBreakCountRef.current,
            lastBreakAlert: telemetryRef.current.lastBreakAlert,
            clipping: telemetryRef.current.clipping,
          });
        }

        rafRef.current = requestAnimationFrame(pumpTelemetry);
      };

      rafRef.current = requestAnimationFrame(pumpTelemetry);
    } catch (err) {
      setIsRecording(false);
      setMicError(formatMicErrorMessage(err));
    }
  };

  const stopMicRecording = () => {
    setIsRecording(false);
    setIsPlayingScenePreview(false);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const executeAiAnalysis = useCallback(async () => {
    if (!activeTake) return;
    setAnalysisError('');
    setIsAnalyzing(true);
    try {
      const buf = await activeTake.blob.arrayBuffer();
      const base64 = bytesToBase64(new Uint8Array(buf));
      const compactWav = extractMonoWavBase64FromVideo(activeTake.audioBuffer, 45);
      const report = await analyzeVoiceTake({
        audioBase64: base64,
        mimeType: activeTake.mimeType,
        audioWavBase64: compactWav.audioBase64,
        script: fullScriptText,
        language: selectedLanguage,
        genre: genre.name,
        mimicTarget: activeScene.mimicTarget,
        telemetrySummary: {
          avgPitchHz: activeTake.avgPitchHz,
          pitchStability: activeTake.pitchStability,
          peakDb: activeTake.peakDb,
          durationSec: Number(activeTake.durationSec.toFixed(1)),
        },
        acousticDiagnostics: activeDiagnostics || undefined,
        previousDiagnostics: previousDiagnostics || undefined,
      });
      setAnalysis(report);

      const now = Date.now();
      onSaveProgress({
        id: `prog-${now}`,
        dateLabel: new Date(now).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}),
        dateKey: toLocalDateKey(now),
        timestamp: now,
        title: activeScene.title,
        genreName: genre.name,
        language: selectedLanguage,
        score: Math.round(report.overallScore || 0),
        wpm: Math.round(report.estimatedWpm || report.userMetrics?.wpm || 0),
        pitchStability: Math.round(
          report.userMetrics?.pitchStability || activeTake.pitchStability,
        ),
      });
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  }, [
    activeTake,
    fullScriptText,
    selectedLanguage,
    genre.name,
    activeScene.mimicTarget,
    activeScene.title,
    activeDiagnostics,
    previousDiagnostics,
    onSaveProgress,
  ]);

  const handleTriggerAiAnalysis = useCallback(() => {
    void executeAiAnalysis();
  }, [executeAiAnalysis]);

  const handleUpdateTakeBuffer = useCallback(
    (takeId: string, updatedBuffer: AudioBuffer) => {
      const wavBytes = encodeWavFromChannels(audioBufferToChannels(updatedBuffer), updatedBuffer.sampleRate);
      const ab = wavBytes.buffer as ArrayBuffer;
      const nextBlob = new Blob([ab], {type: 'audio/wav'});
      const updatedStats = analyzeBufferTelemetry(
        updatedBuffer,
        activeScene.targetPitchHz,
        genre.targetPitchMinHz,
        genre.targetPitchMaxHz,
      );

      setTakes((prev) =>
        prev.map((t) =>
          t.id === takeId
            ? {
                ...t,
                audioBuffer: updatedBuffer,
                durationSec: updatedBuffer.duration,
                blob: nextBlob,
                mimeType: 'audio/wav',
                avgPitchHz: updatedStats.avgPitchHz,
                pitchStability: updatedStats.pitchStability,
                peakDb: updatedStats.peakDb,
                diagnostics: updatedStats.diagnostics,
              }
            : t,
        ),
      );
      onUpdateRecordingAudio(takeId, Number(updatedBuffer.duration.toFixed(2)), nextBlob, 'audio/wav');
    },
    [activeScene.targetPitchHz, genre.targetPitchMinHz, genre.targetPitchMaxHz, onUpdateRecordingAudio],
  );

  const totalSceneDuration =
    sceneMode === 'custom-video' ? videoDurationSec : activeScene.durationSec;

  return (
    <div className="space-y-8">
      {/* Studio Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <div className="text-xs text-amber-400 font-medium">
            {t.studioSubheading} · {activeScene.title}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100 mt-0.5">
            {t.studioHeading}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label htmlFor="dub-practice-language" className="sr-only">
              Dubbing practice language
            </label>
            <select
              id="dub-practice-language"
              name="dubPracticeLanguage"
              aria-label="Dubbing practice language"
              disabled={isTranslating}
              value={selectedLanguage}
              onChange={(e) => void handleTranslateOnLanguageSwitch(e.target.value)}
              className="w-full sm:w-auto max-w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#11151E] px-3 text-sm text-slate-100 disabled:opacity-60"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.name}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
            {isTranslating && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-400 whitespace-nowrap">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.translatingLabel}</span>
              </span>
            )}
          </div>

          <label htmlFor="dub-vocal-genre" className="sr-only">
            Vocal genre and mimicry mode
          </label>
          <select
            id="dub-vocal-genre"
            name="dubVocalGenre"
            aria-label="Vocal genre and mimicry mode"
            value={selectedGenreId}
            onChange={(e) => {
              const gId = e.target.value;
              const nextG = getGenreById(gId);
              setSelectedGenreId(gId);
              onUpdateScene({
                ...activeScene,
                genreId: nextG.id,
                genreName: nextG.name,
                storyboardImage: nextG.storyboardImage,
              });
            }}
            className="w-full sm:w-auto max-w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#11151E] px-3 text-sm text-slate-100"
          >
            {VOICE_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {storageWarning && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          <span>{storageWarning}</span>
          <button
            type="button"
            onClick={onDismissStorageWarning}
            className="rounded border border-amber-400/40 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/20"
          >
            {t.dismissBtn}
          </button>
        </div>
      )}

      {/* Headphones Recommendation Banner */}
      <div data-cosmic-theme="cyan-wave" className="flex items-center gap-2.5 rounded-lg border border-white/[0.08] vf-cosmic-subcard px-4 py-2.5 text-xs text-slate-300">
        <CosmicSceneBackdrop variant="studio_headphone_field" />
        <Headphones className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>
          <strong className="text-slate-100">{t.headphonesTitle}</strong> {t.headphonesBody}
        </span>
      </div>

      {/* Dual Scene Mode: AI Scene Storyboard vs Custom Video Upload */}
      <section aria-label="Dual scene mode" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          data-cosmic-theme={sceneMode === 'ai-scene' ? 'sapphire-prism' : 'violet-void'}
          className="lg:col-span-7 vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 sm:p-5 space-y-4"
        >
          <CosmicSceneBackdrop variant={sceneMode === 'ai-scene' ? 'studio_storyboard' : 'studio_video_stage'} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:inline-flex gap-1.5 w-full sm:w-auto">
              <Tactile3DButton
                type="button"
                icon="studio"
                iconSize="xs"
                variant={sceneMode === 'ai-scene' ? 'amber' : 'dark'}
                vfxTone="ice"
                onClick={() => setSceneMode('ai-scene')}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                <span>{t.optionAScene}</span>
              </Tactile3DButton>
              <Tactile3DButton
                type="button"
                icon="film"
                iconSize="xs"
                variant={sceneMode === 'custom-video' ? 'amber' : 'dark'}
                onClick={() => setSceneMode('custom-video')}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
              >
                <span>{t.optionBVideo}</span>
              </Tactile3DButton>
            </div>

            {sceneMode === 'ai-scene' ? (
              <Tactile3DButton
                type="button"
                icon={isGeneratingScene ? undefined : 'custom'}
                iconSize="xs"
                variant="dark"
                vfxTone="cyan"
                disabled={isGeneratingScene}
                onClick={() => void handleGenerateAiStoryboardScene()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {isGeneratingScene && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t.newStoryboardScene}</span>
              </Tactile3DButton>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  ref={videoInputRef}
                  id="dub-video-upload"
                  name="dubVideoUpload"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  onChange={(e) => void handleVideoFileSelected(e)}
                  className="hidden"
                  aria-label="Select local video clip"
                />
                <Tactile3DButton
                  type="button"
                  icon="film"
                  iconSize="xs"
                  variant="amber"
                  onClick={() => videoInputRef.current?.click()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs whitespace-nowrap"
                >
                  <span>{videoFileName ? t.replaceVideoBtn : t.uploadVideoBtn}</span>
                </Tactile3DButton>
              </div>
            )}
          </div>

          <ModeSpatialPanel
            modeKey={sceneMode}
            signature={sceneMode === 'ai-scene' ? 'singularity' : 'gates'}
          >
            {sceneMode === 'ai-scene' ? (
              <div className={`relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.07] bg-[#090C12] ${sceneSim.revealClass}`}>
                <img
                  src={activeScene.storyboardImage || genre.storyboardImage}
                  alt={`Storyboard backdrop for ${activeScene.title}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700"
                  style={{
                    transform: isPlayingScenePreview ? 'scale(1.04)' : 'scale(1)',
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-5">
                  <div className="text-xs font-medium text-amber-400">
                    {activeScene.genreName} · {activeScene.language}
                  </div>
                  <p className="mt-1 text-sm sm:text-base font-medium text-slate-100">
                    {activeScene.lines.find(
                      (l) => playheadSec >= l.startSec && playheadSec <= l.endSec,
                    )?.text || activeScene.lines[0]?.text}
                  </p>
                </div>
              </div>
            ) : (
              <div className={`space-y-3 ${sceneSim.revealClass}`}>
                {videoUrl ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.07] bg-black">
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      controls
                      playsInline
                      onLoadedMetadata={(e) => {
                        const d = e.currentTarget.duration;
                        if (Number.isFinite(d) && d > 1) {
                          setVideoDurationSec(Math.round(d));
                        }
                      }}
                      className="h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="aspect-video w-full rounded-lg border border-dashed border-sky-400/25 vf-cosmic-subcard flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Film className="w-10 h-10 text-slate-500" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-slate-200">
                        {t.uploadVideoPrompt}
                      </p>
                      <p className="text-xs text-slate-400">
                        {t.uploadVideoHint}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 items-center">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="mix-orig-audio-top" className="text-slate-300">
                        {t.origAudioMixer}
                      </label>
                      <span className="font-mono text-amber-400 tabular-nums">
                        {originalAudioMixPct}%
                      </span>
                    </div>
                    <input
                      id="mix-orig-audio-top"
                      name="originalAudioMixPct"
                      type="range"
                      dir="ltr"
                      min={0}
                      max={100}
                      step={5}
                      value={originalAudioMixPct}
                      onChange={(e) => setOriginalAudioMixPct(Number(e.target.value))}
                      className="w-full studio-slider"
                      aria-label={t.origAudioMixer}
                    />
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>{t.muteVoiceLbl}</span>
                      <span>{t.keepBgLbl}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Tactile3DButton
                      type="button"
                      icon={isDetectingCues ? undefined : 'lipsync'}
                      iconSize="xs"
                      variant="dark"
                      vfxTone="cyan"
                      disabled={isDetectingCues}
                      onClick={() => void handleDetectVideoCues()}
                      className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                    >
                      {isDetectingCues && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {backingAudioBuffer
                          ? t.transcribeCuesBtn
                          : t.detectCuesBtn}
                      </span>
                    </Tactile3DButton>
                    {videoLipWindows.length > 0 && (
                      <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                        {videoLipWindows.length} speech windows detected
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </ModeSpatialPanel>

          <CosmicProcessSimulation
            active={isGeneratingScene || isDetectingCues || isTranslating}
            phase={sceneSim.phase}
            theme={isDetectingCues ? 'star_ignite' : 'planet_coalesce'}
            compact
            label={
              isTranslating
                ? `Adapting Dialogue Script to ${selectedLanguage}...`
                : isDetectingCues
                  ? 'Scanning Video Frames & Audio Cues...'
                  : 'Generating AI Storyboard Scene...'
            }
            sublabel="Aligning timed dialogue beats, pitch curves & vocal intent"
          />

          {/* Voice-Over Timing Cue Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <button
                type="button"
                onClick={() => {
                  if (isPlayingScenePreview) {
                    setIsPlayingScenePreview(false);
                    videoRef.current?.pause();
                  } else {
                    setPlayheadSec(0);
                    setIsPlayingScenePreview(true);
                    if (videoRef.current && sceneMode === 'custom-video') {
                      videoRef.current.currentTime = 0;
                      void videoRef.current.play().catch(() => {});
                    }
                  }
                }}
                className="inline-flex items-center gap-1.5 font-medium text-amber-400 hover:underline"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isPlayingScenePreview ? t.pauseCueTimeline : t.previewCueTimeline}</span>
              </button>
              <span className="font-mono tabular-nums" dir="ltr">
                {playheadSec.toFixed(1)}s / {totalSceneDuration}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-[width] duration-100"
                style={{
                  width: `${Math.min(100, (playheadSec / Math.max(1, totalSceneDuration)) * 100)}%`,
                }}
              />
            </div>
          </div>

          {sceneNotice && !sceneError && (
            <div
              role="status"
              data-testid="studio-nonblocking-notice"
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{sceneNotice}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {!hasByokKey && (
                    <>
                      <a
                        href={GOOGLE_AI_STUDIO_KEY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-950/60 hover:bg-amber-900/70 px-2.5 py-1 text-[11px] font-semibold text-amber-100"
                      >
                        <span>{t.getAiApiKeyBtn}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950"
                      >
                        <span>{t.addByokKeyBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNoticeTutorial((v) => !v)}
                        aria-expanded={showNoticeTutorial}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/35 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/15"
                      >
                        <HelpCircle className="w-3 h-3" />
                        <span>{t.howToGetKeyToggle}</span>
                      </button>
                    </>
                  )}
                  {pendingTargetLanguage && (
                    <button
                      type="button"
                      disabled={isTranslating}
                      onClick={() => void handleTranslateOnLanguageSwitch(pendingTargetLanguage)}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-950/50 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/60"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t.retryBtn}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSceneNotice('')}
                    className="text-[11px] text-amber-300/80 hover:text-amber-100 px-1.5"
                  >
                    {t.dismissBtn}
                  </button>
                </div>
              </div>
              {!hasByokKey && showNoticeTutorial && (
                <div className="pt-1">
                  <AiApiKeyGuideSection
                    uiLanguage={uiLanguage}
                    onSelectProvider={() => onOpenSettings()}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {sceneError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              <span>{sceneError}</span>
              <div className="flex flex-wrap items-center gap-2">
                {!hasByokKey && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950"
                  >
                    <span>{t.addByokKeyBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isGeneratingScene || isDetectingCues || isTranslating}
                  onClick={() =>
                    void (pendingTargetLanguage
                      ? handleTranslateOnLanguageSwitch(pendingTargetLanguage)
                      : sceneMode === 'ai-scene'
                        ? handleGenerateAiStoryboardScene()
                        : handleDetectVideoCues())
                  }
                  className="inline-flex items-center gap-1 rounded border border-red-400/40 bg-red-950/60 px-2.5 py-1 text-[11px] font-semibold text-red-100 hover:bg-red-900/70"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t.retryBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Timed Script Cue Cards + Recording Controls */}
        <div
          data-cosmic-theme="solar-flare"
          className="lg:col-span-5 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 flex flex-col justify-between gap-5"
        >
          <CosmicSceneBackdrop variant="studio_cue_deck" />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-100">
                {t.scriptCuesHeading}
              </h2>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {activeScene.targetPitchHz} Hz · {activeScene.targetWpm} WPM
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!isEditingScript) {
                      setCustomScriptDraft(
                        activeScene.lines.map((l) => `${l.speaker}: ${l.text}`).join('\n'),
                      );
                    }
                    setIsEditingScript((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-amber-300"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isEditingScript ? t.closeEditorBtn : t.pasteEditScript}</span>
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-400">{activeScene.directorBrief}</p>

            {isEditingScript ? (
              <div className="rounded-lg border border-amber-500/40 vf-cosmic-subcard p-3 space-y-2.5">
                <label htmlFor="studio-inline-script" className="block text-xs font-medium text-slate-300">
                  {t.pasteCustomLinesLabel}
                </label>
                <textarea
                  id="studio-inline-script"
                  name="studioInlineScript"
                  rows={6}
                  value={customScriptDraft}
                  onChange={(e) => setCustomScriptDraft(e.target.value)}
                  placeholder="HERO: Stand back. I will hold the gate until dawn.&#10;RIVAL: You still think conviction alone can stop the storm?"
                  className="w-full rounded-md border border-slate-700 bg-[#11151E] p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateScene({
                        ...activeScene,
                        title: 'Freestyle Audio Check',
                        sceneSummary:
                          'Freestyle vocal delivery and break coaching without a fixed script.',
                        directorBrief:
                          'Speak or emote freely at full character intensity — Voice Coach checks pitch stability, breath support, cracks, and projection.',
                        lines: [],
                      });
                      setPlayheadSec(0);
                      setIsEditingScript(false);
                    }}
                    className="rounded-md border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-300"
                  >
                    Freestyle Mode (Clear Script)
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingScript(false)}
                      className="rounded-md px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100"
                    >
                      {t.cancelBtn}
                    </button>
                    <button
                      type="button"
                      disabled={!customScriptDraft.trim()}
                      onClick={() => {
                        const {lines, totalDurationSec} = buildTimedScriptLines(
                          customScriptDraft,
                          activeScene.targetWpm,
                          genre.shortName.toUpperCase(),
                        );
                        if (lines.length > 0) {
                          onUpdateScene({
                            ...activeScene,
                            title: 'Custom Script Session',
                            language: selectedLanguage,
                            durationSec: totalDurationSec,
                            sceneSummary: 'Custom dialogue loaded in Dubbing Studio.',
                            lines,
                          });
                          setPlayheadSec(0);
                          setIsEditingScript(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-40"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.applyScriptBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : activeScene.lines.length === 0 ? (
              <div
                data-cosmic-theme="plasma-fusion"
                className="rounded-lg border border-dashed border-fuchsia-400/35 vf-cosmic-subcard p-4 text-xs text-slate-300 space-y-2"
              >
                <CosmicSceneBackdrop variant="studio_freestyle_flux" />
                <div className="font-semibold text-fuchsia-300">Freestyle Audio Mode Active</div>
                <p className="text-slate-300 leading-relaxed">
                  No script required. Record freestyle acting, projection, or dialogue — VoiceForge measures pitch stability, cracks, throat strain, breath support, and dynamic range directly from your voice.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {activeScene.lines.map((line) => {
                  const active = playheadSec >= line.startSec && playheadSec <= line.endSec;
                  return (
                    <div
                      key={line.id}
                      className={`rounded-lg border p-3 transition-colors vf-cosmic-subcard ${
                        active
                          ? 'border-amber-400/80 bg-amber-500/12'
                          : 'border-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span className="font-semibold text-amber-400">{line.speaker}</span>
                        <span className="font-mono tabular-nums" dir="ltr">
                          {line.startSec.toFixed(1)}s – {line.endSec.toFixed(1)}s
                        </span>
                      </div>
                      <p className="text-sm text-slate-100 leading-relaxed">{line.text}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {t.cuePrefix}: {line.emotionCue}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recording & Take Selector Controls */}
          <div className="border-t border-white/[0.07] pt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <Tactile3DButton
                  type="button"
                  icon="mic"
                  iconSize="sm"
                  variant="dark"
                  vfxTone="amber"
                  onClick={() => void startMicRecording()}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg !border-red-500/60 !text-red-100 hover:!border-red-400 px-4 py-2.5 text-sm font-semibold whitespace-nowrap"
                >
                  <span>{t.recordVocalTake}</span>
                </Tactile3DButton>
              ) : (
                <Tactile3DButton
                  type="button"
                  variant="amber"
                  onClick={stopMicRecording}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm whitespace-nowrap"
                >
                  <Square className="w-4 h-4 fill-current text-red-700" />
                  <span className="font-mono tabular-nums">
                    {t.stopRecording} ({recordElapsedSec.toFixed(1)}s)
                  </span>
                </Tactile3DButton>
              )}

              <input
                ref={audioImportRef}
                id="dub-audio-import"
                name="dubAudioImport"
                type="file"
                accept="audio/*,.wav,.mp3,.webm,.m4a,.ogg"
                onChange={(e) => void handleImportAudioFile(e)}
                className="hidden"
                aria-label="Import local audio recording file"
              />
              <Tactile3DButton
                type="button"
                icon="audio"
                iconSize="xs"
                variant="dark"
                vfxTone="cyan"
                onClick={() => audioImportRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap"
              >
                <span>{t.importAudioFile}</span>
              </Tactile3DButton>
            </div>

            {micError && (
              <p role="alert" className="text-xs text-amber-300 leading-relaxed">
                {micError}
              </p>
            )}

            {recordingsLoading && takes.length === 0 && (
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                <span>{t.loadingTakesLbl}</span>
              </p>
            )}

            {takes.length > 0 && (
              <div className="space-y-1.5">
                <label htmlFor="take-select" className="block text-xs font-medium text-slate-400">
                  {t.savedTakesLbl} ({takes.length})
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="take-select"
                    name="selectedTakeId"
                    value={activeTakeId || ''}
                    onChange={(e) => setActiveTakeId(e.target.value)}
                    className="flex-1 min-w-0 min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs text-slate-100"
                  >
                    {takes.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} ({item.durationSec.toFixed(1)}s · {item.avgPitchHz} Hz)
                      </option>
                    ))}
                  </select>
                  {activeTake && (
                    <button
                      type="button"
                      onClick={() => onDeleteRecording(activeTake.id)}
                      aria-label={`Delete saved take: ${activeTake.title}`}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-3 text-xs font-medium text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.deleteBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Real-Time Pitch, Frequency & Waveform Graph */}
      <LiveTelemetryCanvas
        uiLanguage={uiLanguage}
        isRecording={isRecording}
        telemetryRef={telemetryRef}
        uiSnapshot={telemetrySnapshot}
        targetPitchMinHz={genre.targetPitchMinHz}
        targetPitchMaxHz={genre.targetPitchMaxHz}
      />

      {/* Built-in Pro Voice & Audio Editing Studio + CapCut-style Stem Separator */}
      <ProAudioEditor
        uiLanguage={uiLanguage}
        take={activeTake}
        defaultPresetId={genre.defaultFxPreset}
        videoElement={videoRef.current}
        hasCustomVideo={sceneMode === 'custom-video' && Boolean(videoUrl)}
        backingAudioBuffer={backingAudioBuffer}
        originalVideoMixPct={originalAudioMixPct}
        onChangeOriginalVideoMix={setOriginalAudioMixPct}
        onUpdateTakeBuffer={handleUpdateTakeBuffer}
        onAwardXp={onAwardXp}
      />

      {/* Personal AI Coach + AI Voice Demonstration Mode */}
      <AICoachPanel
        uiLanguage={uiLanguage}
        scriptText={fullScriptText}
        language={selectedLanguage}
        genreId={selectedGenreId}
        analysis={analysis}
        isAnalyzing={isAnalyzing}
        analysisError={analysisError}
        onRunAnalysis={handleTriggerAiAnalysis}
        onRetryAnalysis={handleTriggerAiAnalysis}
        hasRecordedTake={Boolean(activeTake)}
        activeTake={activeTake}
        previousTake={previousTake}
        acousticDiagnostics={activeDiagnostics}
        previousDiagnostics={previousDiagnostics}
        hasByokKey={hasByokKey}
        onSaveByokKey={onSaveByokKey}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
});
