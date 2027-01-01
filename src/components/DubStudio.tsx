import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  Film,
  Headphones,
  HelpCircle,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {useAiEngineProgress} from '../hooks/useAiEngineProgress';
import {AiEngineProgressBar} from './AiEngineProgressBar';
import {LiveAiDubPipelinePanel} from './LiveAiDubPipelinePanel';
import {SharedDubbingToolkit} from './SharedDubbingToolkit';
import {SimpleDisclosureSection, SimpleStepStrip} from './SimplePageGuide';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';
import {GOOGLE_AI_STUDIO_KEY_URL} from './ByokSettingsModal';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';
import {
  SUPPORTED_LANGUAGES,
  VOICE_GENRES,
  getGenreById,
  getLocalizedGenreById,
  getLocalizedVoiceGenres,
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
  classifyMicExceptionToStudioError,
  computeMicInputMeterPercent,
  computeRmsDb,
  computeStabilityScore,
  computeStudioTakeTelemetryFromChannel,
  detectLipActivityWindows,
  detectPitchAutocorrelation,
  encodeMp3FromChannels,
  encodeWavFromChannels,
  formatLocalizedStudioError,
  hasAudibleMicInputSignal,
  inspectAndNormalizeMicStream,
  inspectAudioBufferAudibility,
  pickSupportedRecordingMimeType,
  prepareAudioElementForPlayback,
  sanitizeUserFacingStudioError,
  triggerBlobDownload,
  type FxChainSettings,
  type LipActivityWindow,
  type VocalAcousticDiagnostics,
} from '../utils/audioAnalysis';
import {toLocalDateKey, type StoredRecordingEntry, type WorkspaceMode} from '../utils/gateAndStorage';
import {
  formatLocaleNumber,
  getUiStrings,
  tKey,
} from '../utils/i18n';
import {localizeDefaultSceneIfKnown} from '../data/offlineLocalizedScenes';
import {
  adaptScriptAndRecommendFx,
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
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';

interface DubStudioProps {
  workspaceMode?: WorkspaceMode;
  activeScene: DrillScene;
  storedRecordings: StoredRecordingEntry[];
  recordingsLoading: boolean;
  storageWarning: string;
  onDismissStorageWarning: () => void;
  onDeleteRecording: (id: string) => void;
  selectedTakeId?: string | null;
  onSelectTakeId?: (takeId: string) => void;
  uiLanguage: string;
  onChangeUiLanguage: (lang: string) => void;
  dubLanguage?: string;
  onChangeDubLanguage?: (lang: string) => void;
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
  onSendToVoiceEditor?: (takeId: string) => void;
  onSendToVideoEditor?: (takeId: string) => void;
}

const MAX_VIDEO_FILE_BYTES = 180 * 1024 * 1024;
const MAX_AUDIO_DECODE_BYTES = 60 * 1024 * 1024;

function analyzeBufferTelemetry(
  buffer: AudioBuffer,
  fallbackPitchHz: number,
  targetPitchMinHz?: number,
  targetPitchMaxHz?: number,
) {
  return computeStudioTakeTelemetryFromChannel(
    buffer.getChannelData(0),
    buffer.sampleRate,
    fallbackPitchHz,
    targetPitchMinHz,
    targetPitchMaxHz,
  );
}

function formatMicErrorMessage(err: unknown, uiLanguage = 'English'): string {
  const code = classifyMicExceptionToStudioError(err);
  return formatLocalizedStudioError(code, uiLanguage);
}

export const DubStudio: React.FC<DubStudioProps> = React.memo(({
  workspaceMode = 'practice',
  activeScene,
  storedRecordings,
  recordingsLoading,
  storageWarning,
  onDismissStorageWarning,
  onDeleteRecording,
  selectedTakeId = null,
  onSelectTakeId,
  uiLanguage,
  onChangeUiLanguage,
  dubLanguage,
  onChangeDubLanguage,
  hasByokKey,
  onSaveByokKey,
  onOpenSettings,
  onUpdateScene,
  onSaveRecording,
  onUpdateRecordingAudio,
  onSaveProgress,
  onAwardXp,
  onSendToVoiceEditor,
  onSendToVideoEditor,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const {studioPageTypo, headTypo, stageTypo, mixerTypo, cueDeckTypo, freestyleTypo} = useMemo(
    () => ({
      studioPageTypo: getPageTypography('studio'),
      headTypo: getCardTypography('studio', 0),
      stageTypo: getCardTypography('studio', 1),
      mixerTypo: getCardTypography('studio', 2),
      cueDeckTypo: getCardTypography('studio', 4),
      freestyleTypo: getCardTypography('studio', 5),
    }),
    [],
  );
  const languageOptions = useMemo(
    () =>
      SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.name}>
          {lang.name} ({lang.nativeName})
        </option>
      )),
    [],
  );
  const localizedGenres = useMemo(() => getLocalizedVoiceGenres(uiLanguage), [uiLanguage]);
  const genreOptions = useMemo(
    () =>
      localizedGenres.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      )),
    [localizedGenres],
  );
  const [sceneMode, setSceneMode] = useState<'ai-scene' | 'custom-video'>('ai-scene');
  const [selectedLanguage, setSelectedLanguage] = useState(
    dubLanguage || activeScene.language || uiLanguage,
  );
  const [selectedGenreId, setSelectedGenreId] = useState(activeScene.genreId);
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isTailoringFx, setIsTailoringFx] = useState(false);
  const [recommendedFxUpdate, setRecommendedFxUpdate] = useState<{
    seq: number;
    fx: Partial<FxChainSettings>;
    rationale?: string;
  } | null>(null);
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
  const aiEngineWs = useAiEngineProgress();
  const audioImportRef = useRef<HTMLInputElement | null>(null);

  // Storyboard playback & cue cursor
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlayingScenePreview, setIsPlayingScenePreview] = useState(false);

  // Mic Recording, Live Input Check & Non-Re-Rendering Canvas Telemetry Ref
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [micError, setMicError] = useState('');
  const [micDeviceLabel, setMicDeviceLabel] = useState('');
  const [isTestingMic, setIsTestingMic] = useState(false);
  const isStartingMicTestRef = useRef(false);
  const isStartingRecordingRef = useRef(false);
  const isUnmountedRef = useRef(false);
  const activeTakeIdRef = useRef<string | null>(selectedTakeId || null);
  const activeSceneRef = useRef<DrillScene>(activeScene);
  activeSceneRef.current = activeScene;
  const [micInputLevelPct, setMicInputLevelPct] = useState(0);
  const [micSignalDetected, setMicSignalDetected] = useState(false);
  const [micSilenceHint, setMicSilenceHint] = useState('');
  const telemetryRef = useRef(createInitialTelemetryStore());
  const [telemetrySnapshot, setTelemetrySnapshot] = useState<TelemetryUiSnapshot>({
    pitchHz: null,
    db: -60,
    stability: 0,
    hasData: false,
    breakCount: 0,
  });

  // Takes, Preview Playback & Analysis
  const [takes, setTakes] = useState<StudioTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(() => selectedTakeId || null);
  activeTakeIdRef.current = activeTakeId;
  const [playingTakeId, setPlayingTakeId] = useState<string | null>(null);
  const [isTakePlaybackPaused, setIsTakePlaybackPaused] = useState(false);
  const [takeExportFormat, setTakeExportFormat] = useState<'wav' | 'mp3' | 'webm'>('wav');
  const [isExportingTake, setIsExportingTake] = useState(false);
  const [takeExportNotice, setTakeExportNotice] = useState('');
  const [analysis, setAnalysis] = useState<VoiceAnalysisReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const silentSinkGainRef = useRef<GainNode | null>(null);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestCtxRef = useRef<AudioContext | null>(null);
  const micTestRafRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const recordStartRef = useRef<number>(0);
  const accumulatedRecordMsRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  const discardRecordingRef = useRef<boolean>(false);
  const pitchSamplesRef = useRef<number[]>([]);
  const dbSamplesRef = useRef<number[]>([]);
  const liveBreakCountRef = useRef<number>(0);
  const chunksRef = useRef<BlobPart[]>([]);
  const hydratedSigMapRef = useRef<Map<string, string>>(new Map());
  const translationReqIdRef = useRef<number>(0);
  const prevUiLangRef = useRef<string>(uiLanguage);
  const takePreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const takePreviewUrlRef = useRef<string | null>(null);
  const takePreviewCtxRef = useRef<AudioContext | null>(null);
  const takePreviewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const takePreviewGainRef = useRef<GainNode | null>(null);
  const analysisByTakeIdRef = useRef<Record<string, VoiceAnalysisReport>>({});

  const genre = useMemo(
    () => getLocalizedGenreById(selectedGenreId, uiLanguage),
    [selectedGenreId, uiLanguage],
  );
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

  // Sync local active take when shared App selectedTakeId updates
  useEffect(() => {
    if (!selectedTakeId) return;
    if (storedRecordings.some((r) => r.id === selectedTakeId)) {
      setActiveTakeId(selectedTakeId);
    }
  }, [selectedTakeId, storedRecordings]);

  // Rehydrate user recordings persisted in IndexedDB across sessions, sync updates/deletions, or clear on Reset
  useEffect(() => {
    const storedIds = new Set(storedRecordings.map((r) => r.id));
    for (const cachedId of hydratedSigMapRef.current.keys()) {
      if (!storedIds.has(cachedId)) {
        hydratedSigMapRef.current.delete(cachedId);
      }
    }
    setTakes((prev) => {
      const filtered = prev.filter((item) => storedIds.has(item.id));
      return filtered.length === prev.length ? prev : filtered;
    });

    if (storedRecordings.length === 0) {
      hydratedSigMapRef.current.clear();
      setTakes([]);
      setActiveTakeId(null);
      telemetryRef.current = createInitialTelemetryStore();
      setTelemetrySnapshot({pitchHz: null, db: -60, stability: 0, hasData: false});
      setAnalysis(null);
      return;
    }

    setActiveTakeId((prevId) => {
      if (selectedTakeId && storedIds.has(selectedTakeId)) return selectedTakeId;
      if (prevId && storedIds.has(prevId)) return prevId;
      return storedRecordings[0]?.id || null;
    });

    const getRecSig = (rec: StoredRecordingEntry) =>
      `${rec.id}|${rec.durationSec}|${rec.mimeType}|${rec.title}|${rec.audioBlob?.size || 0}`;

    const toDecode = storedRecordings.filter(
      (rec) =>
        (rec.audioBlob || rec.audioBase64) &&
        hydratedSigMapRef.current.get(rec.id) !== getRecSig(rec),
    );
    if (toDecode.length === 0) return;

    let cancelled = false;
    const hydrate = async () => {
      const ctx = new AudioContext();
      try {
        const decodedTakes: StudioTake[] = [];
        for (const rec of toDecode) {
          if (cancelled) break;
          const sig = getRecSig(rec);
          try {
            const ab = rec.audioBlob
              ? await rec.audioBlob.arrayBuffer()
              : rec.audioBase64
                ? (base64ToBytes(rec.audioBase64).buffer as ArrayBuffer)
                : null;
            if (!ab) continue;
            const buffer = await ctx.decodeAudioData(ab.slice(0));
            if (cancelled) break;
            hydratedSigMapRef.current.set(rec.id, sig);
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
            const updatedMap = new Map(decodedTakes.map((d) => [d.id, d]));
            const remaining = prev.map((existing) => updatedMap.get(existing.id) || existing);
            const existingIds = new Set(remaining.map((t) => t.id));
            return [...decodedTakes.filter((t) => !existingIds.has(t.id)), ...remaining];
          });
          setActiveTakeId((prevId) => {
            if (selectedTakeId && storedIds.has(selectedTakeId)) return selectedTakeId;
            return prevId || decodedTakes[0].id;
          });
        }
      } finally {
        void ctx.close();
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [storedRecordings, selectedTakeId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, originalAudioMixPct / 100));
    }
  }, [originalAudioMixPct]);

  useEffect(() => {
    if (!isPlayingScenePreview) return;
    const total = sceneMode === 'custom-video' ? videoDurationSec : activeScene.durationSec;
    const interval = window.setInterval(() => {
      if (document.documentElement.dataset.vfTransitioning === 'true') return;
      setPlayheadSec((prev) => {
        if (sceneMode === 'custom-video' && videoRef.current) {
          if (videoRef.current.ended) {
            setIsPlayingScenePreview(false);
            return 0;
          }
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

  const stopTakePreview = useCallback(() => {
    if (takePreviewAudioRef.current) {
      const audioEl = takePreviewAudioRef.current;
      audioEl.onended = null;
      audioEl.onerror = null;
      audioEl.pause();
      audioEl.removeAttribute('src');
      audioEl.load();
      takePreviewAudioRef.current = null;
    }
    if (takePreviewUrlRef.current) {
      URL.revokeObjectURL(takePreviewUrlRef.current);
      takePreviewUrlRef.current = null;
    }
    if (takePreviewSrcRef.current) {
      try {
        takePreviewSrcRef.current.onended = null;
        takePreviewSrcRef.current.stop();
        takePreviewSrcRef.current.disconnect();
      } catch {
        // ignore already stopped
      }
      takePreviewSrcRef.current = null;
    }
    if (takePreviewGainRef.current) {
      try {
        takePreviewGainRef.current.disconnect();
      } catch {
        // ignore
      }
      takePreviewGainRef.current = null;
    }
    setPlayingTakeId(null);
    setIsTakePlaybackPaused(false);
  }, []);

  const syncTakeTelemetryToMonitor = useCallback(
    (
      take: StudioTake | null,
      overrideStats?: ReturnType<typeof analyzeBufferTelemetry>,
    ) => {
      if (!take) {
        telemetryRef.current = createInitialTelemetryStore();
        setTelemetrySnapshot({
          pitchHz: null,
          db: -60,
          stability: 0,
          hasData: false,
          breakCount: 0,
        });
        return;
      }

      const computedStats =
        overrideStats ||
        analyzeBufferTelemetry(
          take.audioBuffer,
          activeScene.targetPitchHz,
          genre.targetPitchMinHz,
          genre.targetPitchMaxHz,
        );
      const diag = take.diagnostics || computedStats.diagnostics;
      const pitchStability = take.pitchStability || computedStats.pitchStability;
      const peakDb =
        Number.isFinite(take.peakDb) && take.peakDb > -60
          ? take.peakDb
          : computedStats.peakDb;

      const store = telemetryRef.current;
      store.pitchHistory = computedStats.pitchSamples;
      store.dbHistory = computedStats.dbSamples;
      store.breakFlagsHistory = computedStats.breakFlags;
      store.liveStability = pitchStability;
      store.pitchHz =
        computedStats.pitchSamples[computedStats.pitchSamples.length - 1] ??
        (take.avgPitchHz > 0 ? take.avgPitchHz : null);
      store.db = peakDb;
      store.waveform = computedStats.previewWaveform;
      store.clipping = diag.clippingCount >= 2;
      store.lastBreakAlert =
        diag.breakEvents.length > 0 ? diag.breakEvents[0].summary : undefined;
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
    },
    [activeScene.targetPitchHz, genre.targetPitchMinHz, genre.targetPitchMaxHz],
  );

  // Sync active take's telemetry & per-take coach analysis to lower panels whenever activeTake changes outside live recording
  useEffect(() => {
    if (isRecording) return;
    if (!activeTake) {
      if (takes.length === 0) {
        syncTakeTelemetryToMonitor(null);
      }
      setAnalysis(null);
      setAnalysisError('');
      return;
    }
    syncTakeTelemetryToMonitor(activeTake);
    setAnalysis(analysisByTakeIdRef.current[activeTake.id] || null);
    setAnalysisError('');
    setTakeExportNotice('');
  }, [activeTake, isRecording, takes.length, syncTakeTelemetryToMonitor]);

  const stopMicTest = useCallback(() => {
    cancelAnimationFrame(micTestRafRef.current);
    if (micTestStreamRef.current) {
      micTestStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micTestStreamRef.current = null;
    }
    if (micTestCtxRef.current) {
      void micTestCtxRef.current.close();
      micTestCtxRef.current = null;
    }
    setIsTestingMic(false);
    setMicInputLevelPct(0);
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      stopMicTest();
      stopTakePreview();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        discardRecordingRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (takePreviewCtxRef.current) {
        void takePreviewCtxRef.current.close();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (silentSinkGainRef.current) {
        try {
          silentSinkGainRef.current.disconnect();
        } catch {
          // ignore
        }
        silentSinkGainRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, [stopMicTest, stopTakePreview]);

  useEffect(() => {
    cosmicAudio.setMicRecordingActive((isRecording && !isRecordingPaused) || isTestingMic);
    return () => {
      cosmicAudio.setMicRecordingActive(false);
    };
  }, [isRecording, isRecordingPaused, isTestingMic]);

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
    const sig = `${takeId}|${Number(decoded.duration.toFixed(2))}|${mimeType}|${title}|${blob.size}`;
    hydratedSigMapRef.current.set(takeId, sig);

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
    onSelectTakeId?.(takeId);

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
    if (onChangeDubLanguage) {
      onChangeDubLanguage(cleanTarget);
    } else {
      onChangeUiLanguage(cleanTarget);
    }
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

      const latestScene = activeSceneRef.current;
      onUpdateScene({
        ...(translatedOffline ? offlineScene : latestScene),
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
        console.error('Script translation failed:', err);
        setSceneError(
          sanitizeUserFacingStudioError(
            err,
            `Could not translate script into ${cleanTarget}. Please retry.`,
            uiLanguage,
          ),
        );
      }
    } finally {
      if (translationReqIdRef.current === reqId) {
        setIsTranslating(false);
      }
    }
  };

  useEffect(() => {
    const targetDub = (dubLanguage || activeScene.language || uiLanguage).trim();
    const targetLower = targetDub.toLowerCase();
    const sceneLower = activeScene.language.trim().toLowerCase();
    if (prevUiLangRef.current.trim().toLowerCase() !== targetLower || targetLower !== sceneLower) {
      prevUiLangRef.current = targetDub;
      if (targetLower !== sceneLower) {
        void handleTranslateOnLanguageSwitch(targetDub);
      } else {
        setSelectedLanguage(targetDub);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dubLanguage]);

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

    if (file.size === 0) {
      setMicError(formatLocalizedStudioError('short_audio', uiLanguage));
      return;
    }
    if (file.size > MAX_AUDIO_DECODE_BYTES) {
      setMicError(formatLocalizedStudioError('file_too_large', uiLanguage));
      return;
    }

    const ctx = new AudioContext();
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const audibility = inspectAudioBufferAudibility(
        decoded.getChannelData(0),
        decoded.sampleRate,
      );
      if (!audibility.isUsable) {
        setMicError(
          formatLocalizedStudioError(
            audibility.isTooShort ? 'short_audio' : 'silent_audio',
            uiLanguage,
          ),
        );
        return;
      }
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
      console.error('Audio import decode failed:', err);
      setMicError(formatLocalizedStudioError('decode_failed', uiLanguage));
    } finally {
      void ctx.close();
    }
  };

  const handleAiTailorScriptAndFx = async () => {
    setSceneError('');
    setSceneNotice('');
    setIsTailoringFx(true);
    try {
      const tailored = await adaptScriptAndRecommendFx({
        lines: activeScene.lines,
        language: selectedLanguage,
        genreName: genre.name,
        mimicTarget: activeScene.mimicTarget,
        sceneIntent: activeScene.sceneSummary,
        acousticDiagnostics: activeDiagnostics,
      });

      onUpdateScene({
        ...activeScene,
        title: tailored.adaptedTitle || activeScene.title,
        language: selectedLanguage,
        directorBrief: tailored.directorBrief || activeScene.directorBrief,
        lines: tailored.lines.length > 0 ? tailored.lines : activeScene.lines,
      });
      setRecommendedFxUpdate({
        seq: Date.now(),
        fx: tailored.recommendedFx,
        rationale: tailored.fxRationale,
      });
      setSceneNotice(
        `AI Tailored (${tailored.modelUsed}): ${tailored.fxRationale}`,
      );
      onAwardXp?.(15);
    } catch (err) {
      console.error('AI tailor script & FX failed:', err);
      setSceneError(
        sanitizeUserFacingStudioError(
          err,
          'Could not tailor script and voice effects right now. Please try again.',
          uiLanguage,
        ),
      );
    } finally {
      setIsTailoringFx(false);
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
      console.error('AI scene generation failed:', err);
      setSceneError(
        sanitizeUserFacingStudioError(
          err,
          'Could not create a new scene right now. Please try again.',
          uiLanguage,
        ),
      );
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
    if (file.size === 0) {
      setSceneError('Selected video file is empty (0 bytes). Please choose a valid video clip.');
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
    if (!videoUrl && !backingAudioBuffer) {
      setSceneError('Please upload a video clip first before detecting dialogue cues.');
      return;
    }
    setIsDetectingCues(true);
    aiEngineWs.connectAndSubscribe(`dub_${Date.now().toString(36)}`);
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
      console.error('Detect video cues failed:', err);
      setSceneError(
        sanitizeUserFacingStudioError(
          err,
          'Could not detect script cues from this clip. Please try again.',
          uiLanguage,
        ),
      );
    } finally {
      setIsDetectingCues(false);
    }
  };

  const openVerifiedMicStream = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone recording API is unavailable in this browser context.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });

    const audioTracks = stream.getAudioTracks();
    const firstTrack = audioTracks[0];
    let enumeratedLabel = '';
    if (
      (!firstTrack?.label || !firstTrack.label.trim()) &&
      navigator.mediaDevices.enumerateDevices
    ) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const settingsDeviceId = firstTrack?.getSettings?.()?.deviceId;
        const matched =
          devices.find((d) => d.kind === 'audioinput' && d.deviceId === settingsDeviceId && d.label) ||
          devices.find((d) => d.kind === 'audioinput' && Boolean(d.label));
        enumeratedLabel = matched?.label || '';
      } catch {
        // ignore enumerateDevices permissions quirks
      }
    }

    const diag = inspectAndNormalizeMicStream(stream, enumeratedLabel);
    console.info('[VoiceForge Mic]', {
      trackCount: diag.trackCount,
      enabled: diag.enabled,
      readyState: diag.readyState,
      muted: diag.muted,
      deviceLabel: diag.deviceLabel,
    });

    if (!diag.hasActiveAudioTrack) {
      stream.getTracks().forEach((tr) => tr.stop());
      throw new Error(formatLocalizedStudioError(diag.issueCode || 'mic_unavailable', uiLanguage));
    }

    return {stream, diag};
  }, [uiLanguage]);

  const startMicTest = async () => {
    if (isTestingMic) {
      stopMicTest();
      return;
    }
    if (isRecording || isStartingMicTestRef.current || isStartingRecordingRef.current) return;
    isStartingMicTestRef.current = true;
    setMicError('');
    setMicSilenceHint('');
    setMicSignalDetected(false);
    setMicInputLevelPct(0);
    stopTakePreview();

    try {
      const {stream, diag} = await openVerifiedMicStream();
      if (isUnmountedRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      micTestStreamRef.current = stream;
      setMicDeviceLabel(diag.deviceLabel);
      if (diag.muted) {
        setMicSilenceHint(t.micNoSpeechWarning);
      }

      const ctx = new AudioContext();
      micTestCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      // Zero-gain monitor sink guarantees Chromium/WebKit pulls AudioContext frames without feedback
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;
      source.connect(analyser);
      analyser.connect(silentSink);
      silentSink.connect(ctx.destination);

      setIsTestingMic(true);
      const timeData = new Float32Array(analyser.fftSize);
      const startedTs = performance.now();
      let lastSpeechTs = 0;
      let lastUiTs = 0;

      const tickMicTest = () => {
        if (!micTestStreamRef.current) return;
        analyser.getFloatTimeDomainData(timeData);
        const db = computeRmsDb(timeData);
        let peakAbs = 0;
        for (let i = 0; i < timeData.length; i++) {
          const a = Math.abs(timeData[i]);
          if (a > peakAbs) peakAbs = a;
        }
        const audible = hasAudibleMicInputSignal(db, peakAbs);
        if (audible) {
          lastSpeechTs = performance.now();
        }
        const nowTs = performance.now();
        if (nowTs - lastUiTs >= 80) {
          lastUiTs = nowTs;
          setMicInputLevelPct(computeMicInputMeterPercent(db));
          if (audible || lastSpeechTs > 0) {
            setMicSignalDetected(true);
            setMicSilenceHint('');
          } else if (nowTs - startedTs >= 2400) {
            setMicSilenceHint(t.micNoSpeechWarning);
          }
        }
        micTestRafRef.current = requestAnimationFrame(tickMicTest);
      };
      micTestRafRef.current = requestAnimationFrame(tickMicTest);
    } catch (err) {
      stopMicTest();
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg && !/(getusermedia|domexception|notallowed|notfound)/i.test(rawMsg)) {
        setMicError(rawMsg);
      } else {
        setMicError(formatMicErrorMessage(err, uiLanguage));
      }
    } finally {
      isStartingMicTestRef.current = false;
    }
  };

  const startMicRecording = async () => {
    if (isRecording || isStartingRecordingRef.current) return;
    isStartingRecordingRef.current = true;
    stopMicTest();
    setMicError('');
    setMicSilenceHint('');
    setMicSignalDetected(false);
    setMicInputLevelPct(0);
    setAnalysisError('');
    setTakeExportNotice('');
    stopTakePreview();
    discardRecordingRef.current = false;
    accumulatedRecordMsRef.current = 0;
    pausedRef.current = false;
    setIsRecordingPaused(false);
    try {
      const {stream, diag} = await openVerifiedMicStream();
      streamRef.current = stream;
      setMicDeviceLabel(diag.deviceLabel);
      if (diag.muted) {
        setMicSilenceHint(t.micNoSpeechWarning);
      }

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      // Zero-gain sink keeps WebAudio graph active in all browsers without speaker feedback
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;
      silentSinkGainRef.current = silentSink;
      source.connect(analyser);
      analyser.connect(silentSink);
      silentSink.connect(ctx.destination);

      const recorderMime = pickSupportedRecordingMimeType();
      const recorder = recorderMime
        ? new MediaRecorder(stream, {mimeType: recorderMime})
        : new MediaRecorder(stream);
      const resolvedMime = recorder.mimeType || recorderMime || 'audio/webm';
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
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        cancelAnimationFrame(rafRef.current);
        setMicInputLevelPct(0);
        stream.getTracks().forEach((tr) => tr.stop());
        if (streamRef.current === stream) {
          streamRef.current = null;
        }
        if (silentSinkGainRef.current) {
          try {
            silentSinkGainRef.current.disconnect();
          } catch {
            // ignore
          }
          silentSinkGainRef.current = null;
        }

        if (discardRecordingRef.current || isUnmountedRef.current) {
          discardRecordingRef.current = false;
          chunksRef.current = [];
          if (!isUnmountedRef.current) {
            setMicSilenceHint('');
            syncTakeTelemetryToMonitor(activeTake);
          }
          if (audioCtxRef.current) {
            void audioCtxRef.current.close();
            audioCtxRef.current = null;
          }
          return;
        }

        const blob = new Blob(chunksRef.current, {type: resolvedMime});
        if (chunksRef.current.length === 0 || blob.size === 0) {
          setMicError(formatLocalizedStudioError('silent_audio', uiLanguage));
          syncTakeTelemetryToMonitor(activeTake);
          if (audioCtxRef.current) {
            void audioCtxRef.current.close();
            audioCtxRef.current = null;
          }
          return;
        }

        const decodeCtx = new AudioContext();
        try {
          const arrayBuf = await blob.arrayBuffer();
          const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
          const audibility = inspectAudioBufferAudibility(
            decoded.getChannelData(0),
            decoded.sampleRate,
          );
          if (!audibility.isUsable) {
            setMicError(
              formatLocalizedStudioError(
                audibility.isTooShort ? 'short_audio' : 'silent_audio',
                uiLanguage,
              ),
            );
            syncTakeTelemetryToMonitor(activeTake);
            return;
          }
          setMicSilenceHint('');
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
            resolvedMime,
            {
              avgPitchHz: avgPitch,
              pitchStability: stability,
              peakDb,
              diagnostics: fullStats.diagnostics,
            },
          );
        } catch (decodeErr) {
          console.error('Recorded take decode failed:', decodeErr);
          setMicError(formatLocalizedStudioError('decode_failed', uiLanguage));
          syncTakeTelemetryToMonitor(activeTake);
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
      let heardSpeechDuringRec = false;

      const pumpTelemetry = () => {
        const nowTs = performance.now();
        if (pausedRef.current) {
          rafRef.current = requestAnimationFrame(pumpTelemetry);
          return;
        }

        analyser.getFloatTimeDomainData(timeDomain);
        const db = computeRmsDb(timeDomain);
        let peakAbs = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const a = Math.abs(timeDomain[i]);
          if (a > peakAbs) peakAbs = a;
        }
        const isClipping = peakAbs >= 0.97;
        const audibleNow = hasAudibleMicInputSignal(db, peakAbs);
        if (audibleNow) {
          heardSpeechDuringRec = true;
        }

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

        // Throttle React UI telemetry badges, meter, & timer to ~120ms while canvas stays smooth
        if (nowTs - lastUiTs >= 120) {
          lastUiTs = nowTs;
          const elapsed =
            (accumulatedRecordMsRef.current + (nowTs - recordStartRef.current)) / 1000;
          setRecordElapsedSec(elapsed);
          setPlayheadSec(elapsed);
          setMicInputLevelPct(computeMicInputMeterPercent(db));
          if (heardSpeechDuringRec) {
            setMicSignalDetected(true);
            setMicSilenceHint('');
          } else if (elapsed >= 2.2) {
            setMicSilenceHint(t.micNoSpeechWarning);
          }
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
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      if (silentSinkGainRef.current) {
        try {
          silentSinkGainRef.current.disconnect();
        } catch {
          // ignore
        }
        silentSinkGainRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
      setIsRecording(false);
      setIsRecordingPaused(false);
      pausedRef.current = false;
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg && !/(getusermedia|domexception|notallowed|notfound|unavailable in this browser)/i.test(rawMsg)) {
        setMicError(rawMsg);
      } else {
        setMicError(formatMicErrorMessage(err, uiLanguage));
      }
    } finally {
      isStartingRecordingRef.current = false;
    }
  };

  const pauseMicRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    try {
      rec.pause();
    } catch {
      // ignore if browser does not support pause
    }
    accumulatedRecordMsRef.current += performance.now() - recordStartRef.current;
    pausedRef.current = true;
    setIsRecordingPaused(true);
    setMicInputLevelPct(0);
    setRecordElapsedSec(accumulatedRecordMsRef.current / 1000);
    setIsPlayingScenePreview(false);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  };

  const resumeMicRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'paused') return;
    try {
      rec.resume();
    } catch {
      // ignore
    }
    recordStartRef.current = performance.now();
    pausedRef.current = false;
    setIsRecordingPaused(false);
    setIsPlayingScenePreview(true);
    if (sceneMode === 'custom-video' && videoRef.current) {
      void videoRef.current.play().catch(() => {});
    }
  };

  const stopMicRecording = () => {
    discardRecordingRef.current = false;
    pausedRef.current = false;
    setIsRecording(false);
    setIsRecordingPaused(false);
    setMicInputLevelPct(0);
    setIsPlayingScenePreview(false);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const discardMicRecording = () => {
    discardRecordingRef.current = true;
    pausedRef.current = false;
    accumulatedRecordMsRef.current = 0;
    setIsRecording(false);
    setIsRecordingPaused(false);
    setMicInputLevelPct(0);
    setMicSilenceHint('');
    setRecordElapsedSec(0);
    setIsPlayingScenePreview(false);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    cancelAnimationFrame(rafRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (silentSinkGainRef.current) {
        try {
          silentSinkGainRef.current.disconnect();
        } catch {
          // ignore
        }
        silentSinkGainRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
      syncTakeTelemetryToMonitor(activeTake);
    }
  };

  const handleSelectTake = useCallback(
    (takeId: string) => {
      const target = takes.find((item) => item.id === takeId) || null;
      setActiveTakeId(takeId);
      onSelectTakeId?.(takeId);
      if (target) {
        syncTakeTelemetryToMonitor(target);
        setAnalysis(analysisByTakeIdRef.current[target.id] || null);
        setAnalysisError('');
      }
    },
    [takes, syncTakeTelemetryToMonitor, onSelectTakeId],
  );

  const handleDeleteTake = useCallback(
    (takeId: string) => {
      if (playingTakeId === takeId) {
        stopTakePreview();
      }
      delete analysisByTakeIdRef.current[takeId];
      onDeleteRecording(takeId);
    },
    [playingTakeId, stopTakePreview, onDeleteRecording],
  );

  const playRawBufferFallback = useCallback(
    async (targetTake: StudioTake) => {
      const ctx =
        takePreviewCtxRef.current && takePreviewCtxRef.current.state !== 'closed'
          ? takePreviewCtxRef.current
          : new AudioContext();
      takePreviewCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const src = ctx.createBufferSource();
      src.buffer = targetTake.audioBuffer;
      const gainNode = ctx.createGain();
      gainNode.gain.value = 1;
      src.connect(gainNode);
      gainNode.connect(ctx.destination);
      src.onended = () => {
        stopTakePreview();
      };
      takePreviewSrcRef.current = src;
      takePreviewGainRef.current = gainNode;
      src.start(0);
      setPlayingTakeId(targetTake.id);
      setIsTakePlaybackPaused(false);
    },
    [stopTakePreview],
  );

  const handleToggleTakePreview = useCallback(
    async (targetTake: StudioTake) => {
      setMicError('');
      handleSelectTake(targetTake.id);

      if (playingTakeId === targetTake.id && takePreviewAudioRef.current) {
        const audioEl = takePreviewAudioRef.current;
        prepareAudioElementForPlayback(audioEl);
        if (!isTakePlaybackPaused) {
          audioEl.pause();
          setIsTakePlaybackPaused(true);
        } else {
          try {
            await audioEl.play();
            setIsTakePlaybackPaused(false);
          } catch {
            stopTakePreview();
          }
        }
        return;
      }

      if (playingTakeId === targetTake.id && takePreviewSrcRef.current) {
        stopTakePreview();
        return;
      }

      stopTakePreview();
      try {
        if (!targetTake.blob || targetTake.blob.size === 0) {
          await playRawBufferFallback(targetTake);
          return;
        }
        const objectUrl = URL.createObjectURL(targetTake.blob);
        takePreviewUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        prepareAudioElementForPlayback(audio);
        takePreviewAudioRef.current = audio;
        audio.onended = () => {
          stopTakePreview();
        };
        audio.onerror = () => {
          if (takePreviewAudioRef.current !== audio) return;
          audio.onerror = null;
          if (takePreviewUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            takePreviewUrlRef.current = null;
          }
          takePreviewAudioRef.current = null;
          void playRawBufferFallback(targetTake).catch(() => {
            stopTakePreview();
            setMicError('Could not play this audio take on your device.');
          });
        };

        await audio.play();
        setPlayingTakeId(targetTake.id);
        setIsTakePlaybackPaused(false);
      } catch {
        stopTakePreview();
        try {
          await playRawBufferFallback(targetTake);
        } catch {
          stopTakePreview();
          setMicError('Could not play this audio take on your device.');
        }
      }
    },
    [
      handleSelectTake,
      playingTakeId,
      isTakePlaybackPaused,
      stopTakePreview,
      playRawBufferFallback,
    ],
  );

  const handleExportSelectedTake = async () => {
    if (!activeTake) return;
    setIsExportingTake(true);
    setTakeExportNotice('');
    try {
      const cleanName =
        activeTake.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48) || 'voiceforge-take';

      if (takeExportFormat === 'wav') {
        const wavBytes = encodeWavFromChannels(
          audioBufferToChannels(activeTake.audioBuffer),
          activeTake.audioBuffer.sampleRate,
        );
        triggerBlobDownload(
          new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'}),
          `${cleanName}.wav`,
        );
        setTakeExportNotice('Exported WAV audio file.');
      } else if (takeExportFormat === 'mp3') {
        const mp3Bytes = encodeMp3FromChannels(
          audioBufferToChannels(activeTake.audioBuffer),
          activeTake.audioBuffer.sampleRate,
          192,
        );
        triggerBlobDownload(
          new Blob([mp3Bytes.buffer as ArrayBuffer], {type: 'audio/mpeg'}),
          `${cleanName}.mp3`,
        );
        setTakeExportNotice('Exported MP3 audio file.');
      } else {
        if (
          activeTake.blob.size > 0 &&
          activeTake.mimeType.toLowerCase().includes('webm')
        ) {
          triggerBlobDownload(activeTake.blob, `${cleanName}.webm`);
          setTakeExportNotice('Exported WebM audio file.');
        } else if (
          typeof MediaRecorder !== 'undefined' &&
          MediaRecorder.isTypeSupported('audio/webm')
        ) {
          const ctx = new AudioContext({sampleRate: activeTake.audioBuffer.sampleRate});
          try {
            const dest = ctx.createMediaStreamDestination();
            const src = ctx.createBufferSource();
            src.buffer = activeTake.audioBuffer;
            src.connect(dest);
            const rec = new MediaRecorder(dest.stream, {mimeType: 'audio/webm'});
            const chunks: BlobPart[] = [];
            rec.ondataavailable = (ev) => {
              if (ev.data.size > 0) chunks.push(ev.data);
            };
            await new Promise<void>((resolve, reject) => {
              rec.onstop = () => {
                triggerBlobDownload(
                  new Blob(chunks, {type: 'audio/webm'}),
                  `${cleanName}.webm`,
                );
                resolve();
              };
              rec.onerror = () => {
                reject(new Error('WebM audio recording failed during export.'));
              };
              src.onended = () => {
                if (rec.state !== 'inactive') rec.stop();
              };
              rec.start();
              src.start(0);
            });
            setTakeExportNotice('Exported WebM audio file.');
          } finally {
            void ctx.close();
          }
        } else {
          setTakeExportNotice('WebM audio export is unavailable in this browser. Try WAV or MP3.');
        }
      }
      onAwardXp?.(10);
    } catch (err) {
      console.error('Export selected take failed:', err);
      setTakeExportNotice('Could not export this audio take. Try WAV format.');
    } finally {
      setIsExportingTake(false);
    }
  };

  const executeAiAnalysis = useCallback(async () => {
    if (!activeTake) return;
    if (!activeTake.blob || activeTake.blob.size === 0) {
      setAnalysisError(formatLocalizedStudioError('silent_audio', uiLanguage));
      return;
    }
    const targetTakeId = activeTake.id;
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
      analysisByTakeIdRef.current[targetTakeId] = report;
      if (activeTakeIdRef.current === targetTakeId && !isUnmountedRef.current) {
        setAnalysis(report);
      }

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
      console.error('AI voice analysis failed:', err);
      setAnalysisError(
        sanitizeUserFacingStudioError(
          err,
          'Could not finish vocal analysis right now. Please try again.',
          uiLanguage,
        ),
      );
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
    uiLanguage,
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
        prev.map((t) => {
          if (t.id !== takeId) return t;
          return {
            ...t,
            audioBuffer: updatedBuffer,
            durationSec: updatedBuffer.duration,
            blob: nextBlob,
            mimeType: 'audio/wav',
            avgPitchHz: updatedStats.avgPitchHz,
            pitchStability: updatedStats.pitchStability,
            peakDb: updatedStats.peakDb,
            diagnostics: updatedStats.diagnostics,
          };
        }),
      );
      if (takeId === activeTakeId) {
        const currentTake = takes.find((t) => t.id === takeId);
        if (currentTake) {
          syncTakeTelemetryToMonitor(
            {
              ...currentTake,
              audioBuffer: updatedBuffer,
              durationSec: updatedBuffer.duration,
              blob: nextBlob,
              mimeType: 'audio/wav',
              avgPitchHz: updatedStats.avgPitchHz,
              pitchStability: updatedStats.pitchStability,
              peakDb: updatedStats.peakDb,
              diagnostics: updatedStats.diagnostics,
            },
            updatedStats,
          );
        }
      }
      onUpdateRecordingAudio(takeId, Number(updatedBuffer.duration.toFixed(2)), nextBlob, 'audio/wav');
    },
    [
      activeScene.targetPitchHz,
      genre.targetPitchMinHz,
      genre.targetPitchMaxHz,
      onUpdateRecordingAudio,
      activeTakeId,
      takes,
      syncTakeTelemetryToMonitor,
    ],
  );

  const totalSceneDuration =
    sceneMode === 'custom-video' ? videoDurationSec : activeScene.durationSec;

  return (
    <div className="space-y-8">
      {/* Studio Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div className="vf-text-plate-compact">
          <div className={`${studioPageTypo.kickerClass} text-[11px]`}>
            {t.studioSubheading} · {activeScene.title}
          </div>
          <h1 className={`${studioPageTypo.pageHeroClass} text-2xl sm:text-3xl font-bold tracking-wide mt-0.5`}>
            {t.studioHeading}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label htmlFor="dub-practice-language" className="sr-only">
              {tKey(uiLanguage, 'dub.practiceLangAria')}
            </label>
            <select
              id="dub-practice-language"
              name="dubPracticeLanguage"
              aria-label={tKey(uiLanguage, 'dub.practiceLangAria')}
              disabled={isTranslating}
              value={selectedLanguage}
              onChange={(e) => void handleTranslateOnLanguageSwitch(e.target.value)}
              className="w-full sm:w-auto max-w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#11151E] px-3 text-sm text-slate-100 disabled:opacity-60"
            >
              {languageOptions}
            </select>
            {isTranslating && (
              <span className="inline-flex items-center gap-1 text-xs text-amber-400 whitespace-nowrap">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.translatingLabel}</span>
              </span>
            )}
          </div>

          <label htmlFor="dub-vocal-genre" className="sr-only">
            {tKey(uiLanguage, 'dub.genreAria')}
          </label>
          <select
            id="dub-vocal-genre"
            name="dubVocalGenre"
            aria-label={tKey(uiLanguage, 'dub.genreAria')}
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
            {genreOptions}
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
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Pick Scene or Upload Video', active: sceneMode === 'ai-scene' && !activeTake},
          {num: 2, label: 'Record Your Voice', hint: 'mic below', active: isRecording || Boolean(activeTake)},
          {num: 3, label: 'Polish Audio & Get AI Score'},
        ]}
        modeHint={workspaceMode === 'pro' ? 'Studio Mode' : 'Practice Mode · Simple view'}
      />

      <div data-cosmic-theme="cyan-wave" className="flex items-center gap-2.5 rounded-lg border border-white/[0.08] vf-cosmic-subcard px-4 py-2.5 text-xs">
        <CosmicSceneBackdrop variant="studio_headphone_field" />
        <div className="vf-text-plate-compact flex items-center gap-2.5 w-full">
          <Headphones className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className={headTypo.bodyClass}>
            <strong className={`${headTypo.titleClass} text-xs sm:text-sm`}>{t.headphonesTitle}</strong> {t.headphonesBody}
          </span>
        </div>
      </div>

      {/* Dual Scene Mode: AI Scene Storyboard vs Custom Video Upload */}
      <section aria-label={tKey(uiLanguage, 'dub.dualSceneModeAria')} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  <span>{videoFileName ? t.replaceVideoBtn : t.uploadVideoBtn}</span>
                </Tactile3DButton>
              </div>
            )}
          </div>

          <div>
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
                  <div className="vf-text-plate-compact max-w-2xl">
                    <div className={`${stageTypo.kickerClass} text-[11px]`}>
                      {activeScene.genreName} · {activeScene.language}
                    </div>
                    <p className={`mt-1 text-sm sm:text-base font-bold ${stageTypo.titleClass}`}>
                      {activeScene.lines.find(
                        (l) => playheadSec >= l.startSec && playheadSec <= l.endSec,
                      )?.text || activeScene.lines[0]?.text}
                    </p>
                  </div>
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
                    <CosmicSceneBackdrop variant="studio_video_empty" />
                    <Film className="w-10 h-10 text-amber-300" />
                    <div className="vf-text-plate-compact space-y-1">
                      <p className={`text-sm font-bold ${stageTypo.titleClass}`}>
                        {t.uploadVideoPrompt}
                      </p>
                      <p className={`text-xs ${stageTypo.bodyClass}`}>
                        {t.uploadVideoHint}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 items-center">
                  <CosmicSceneBackdrop variant="studio_video_mixer" />
                  <div className="space-y-1.5 vf-text-plate-compact">
                    <div className="flex justify-between text-xs">
                      <label htmlFor="mix-orig-audio-top" className={`${mixerTypo.titleClass} font-bold`}>
                        {t.origAudioMixer}
                      </label>
                      <span className={`${mixerTypo.valueClass} vf-ink-warm`}>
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

                  <div className="flex flex-col items-start sm:items-end gap-1">
                    <Tactile3DButton
                      type="button"
                      icon={isDetectingCues ? undefined : 'lipsync'}
                      iconSize="xs"
                      variant="dark"
                      vfxTone="cyan"
                      disabled={isDetectingCues || !videoUrl}
                      onClick={() => void handleDetectVideoCues()}
                      className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50 shrink-0"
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
                        {tKey(uiLanguage, 'dub.speechWindowsDetected', {
                          count: formatLocaleNumber(uiLanguage, videoLipWindows.length),
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <CosmicProcessSimulation
            active={isGeneratingScene || isDetectingCues || isTranslating}
            phase={sceneSim.phase}
            theme={isDetectingCues ? 'star_ignite' : 'planet_coalesce'}
            compact
            label={
              isTranslating
                ? tKey(uiLanguage, 'dub.adaptingScript', {language: selectedLanguage})
                : isDetectingCues
                  ? tKey(uiLanguage, 'dub.scanningVideoFrames')
                  : tKey(uiLanguage, 'dub.generatingStoryboard')
            }
            sublabel={tKey(uiLanguage, 'dub.aligningBeatsSublabel')}
          />

          <AiEngineProgressBar state={aiEngineWs} onDismiss={aiEngineWs.reset} />

          <SharedDubbingToolkit
            lines={activeScene.lines}
            playheadSec={playheadSec}
            defaultExpanded={workspaceMode === 'pro'}
            modeLabel={workspaceMode === 'pro' ? 'Studio Mode' : 'Practice Mode'}
          />

          <LiveAiDubPipelinePanel
            defaultLanguage={selectedLanguage}
            defaultDurationSec={totalSceneDuration}
            defaultExpanded={workspaceMode === 'pro'}
            onTrackJob={(jobId) => aiEngineWs.connectAndSubscribe(jobId)}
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
                    const shouldRestart = playheadSec >= Math.max(0.5, totalSceneDuration - 0.15);
                    const startAt = shouldRestart ? 0 : playheadSec;
                    if (shouldRestart) {
                      setPlayheadSec(0);
                    }
                    setIsPlayingScenePreview(true);
                    if (videoRef.current && sceneMode === 'custom-video') {
                      videoRef.current.currentTime = startAt;
                      void videoRef.current.play().catch(() => {});
                    }
                  }
                }}
                className="inline-flex items-center gap-1.5 font-medium text-amber-400 hover:underline"
              >
                {isPlayingScenePreview ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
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
            <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
              <h2 className={`${cueDeckTypo.titleClass} text-base sm:text-lg font-bold tracking-wide`}>
                {t.scriptCuesHeading}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`${cueDeckTypo.valueClass} text-xs vf-ink-warm`}>
                  {activeScene.targetPitchHz} Hz · {activeScene.targetWpm} WPM
                </span>
                <button
                  type="button"
                  disabled={isTailoringFx}
                  onClick={() => void handleAiTailorScriptAndFx()}
                  className="vf-font-montserrat inline-flex items-center gap-1 rounded-md border border-cyan-500/45 bg-cyan-950/50 hover:bg-cyan-900/60 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 tracking-wide disabled:opacity-50"
                >
                  {isTailoringFx ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-cyan-300" />
                  )}
                  <span>
                    {isTailoringFx
                      ? tKey(uiLanguage, 'dub.tailoringBtn')
                      : tKey(uiLanguage, 'dub.aiTailorBtn')}
                  </span>
                </button>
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
                  className="vf-font-montserrat inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold vf-ink-warm tracking-wide"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{isEditingScript ? t.closeEditorBtn : t.pasteEditScript}</span>
                </button>
              </div>
            </div>
            <p className={`${cueDeckTypo.bodyClass} text-xs leading-relaxed vf-text-plate-compact`}>{activeScene.directorBrief}</p>

            {isEditingScript ? (
              <div className="rounded-lg border border-amber-500/40 vf-cosmic-subcard p-3 space-y-2.5">
                <CosmicSceneBackdrop variant="studio_script_editor" />
                <label htmlFor="studio-inline-script" className="block text-xs font-medium text-slate-300">
                  {t.pasteCustomLinesLabel}
                </label>
                <textarea
                  id="studio-inline-script"
                  name="studioInlineScript"
                  rows={6}
                  value={customScriptDraft}
                  onChange={(e) => setCustomScriptDraft(e.target.value)}
                  placeholder={tKey(uiLanguage, 'dub.customLinesPlaceholder')}
                  className="w-full rounded-md border border-slate-700 bg-[#11151E] p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateScene({
                        ...activeScene,
                        title: tKey(uiLanguage, 'dub.freestyleHeading'),
                        durationSec: 20,
                        sceneSummary: tKey(uiLanguage, 'dub.freestyleSub'),
                        directorBrief: tKey(uiLanguage, 'dub.freestyleHint'),
                        lines: [],
                      });
                      setPlayheadSec(0);
                      setIsEditingScript(false);
                    }}
                    className="rounded-md border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-300"
                  >
                    {tKey(uiLanguage, 'dub.freestyleClearBtn')}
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
                        if (customScriptDraft.length > 25000) {
                          setSceneError(tKey(uiLanguage, 'dub.scriptTooLong'));
                          return;
                        }
                        setSceneError('');
                        const {lines, totalDurationSec} = buildTimedScriptLines(
                          customScriptDraft,
                          activeScene.targetWpm,
                          genre.shortName.toUpperCase(),
                        );
                        if (lines.length > 0) {
                          onUpdateScene({
                            ...activeScene,
                            title: tKey(uiLanguage, 'dub.customScriptTitle'),
                            language: selectedLanguage,
                            durationSec: totalDurationSec,
                            sceneSummary: tKey(uiLanguage, 'dub.customScriptLoaded'),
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
                className="rounded-lg border border-dashed border-fuchsia-400/35 vf-cosmic-subcard p-4 text-xs space-y-2"
              >
                <CosmicSceneBackdrop variant="studio_freestyle_flux" />
                <div className="vf-text-plate-compact space-y-1.5">
                  <div className={`${freestyleTypo.titleClass} text-sm font-bold vf-ink-warm`}>{tKey(uiLanguage, 'dub.freestyleActiveTitle')}</div>
                  <p className={`${freestyleTypo.bodyClass} leading-relaxed`}>
                    {tKey(uiLanguage, 'dub.freestyleActiveDesc')}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {activeScene.lines.map((line, idx) => {
                  const active = playheadSec >= line.startSec && playheadSec <= line.endSec;
                  const lineTypo = getCardTypography('studio', 6 + idx);
                  return (
                    <div
                      key={line.id}
                      className={`rounded-lg border p-3 transition-colors vf-cosmic-subcard ${
                        active
                          ? 'border-amber-400/80 bg-amber-500/12'
                          : 'border-white/[0.08]'
                      }`}
                    >
                      <CosmicSceneBackdrop variant="studio_script_line" accentIndex={idx} />
                      <div className="vf-text-plate-compact space-y-1">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className={`${lineTypo.titleClass} text-xs sm:text-sm font-bold tracking-wider vf-ink-warm uppercase`}>{line.speaker}</span>
                          <span className={`${lineTypo.valueClass} text-xs vf-ink-ice`} dir="ltr">
                            {line.startSec.toFixed(1)}s – {line.endSec.toFixed(1)}s
                          </span>
                        </div>
                        <p className={`${lineTypo.bodyClass} text-sm sm:text-[15px] vf-ink-white leading-relaxed font-normal`}>{line.text}</p>
                        <p className={`mt-1 ${lineTypo.subtitleClass} text-xs`}>
                          <span className={`${lineTypo.kickerClass} text-[10px] font-semibold`}>{t.cuePrefix}:</span> {line.emotionCue}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recording & Take Selector Controls */}
          <div className="border-t border-white/[0.07] pt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isRecording ? (
                <>
                  <Tactile3DButton
                    type="button"
                    icon="mic"
                    iconSize="sm"
                    variant="dark"
                    vfxTone="amber"
                    onClick={() => void startMicRecording()}
                    className="flex-1 min-w-[160px] min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg !border-red-500/60 !text-red-100 hover:!border-red-400 px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <span>{t.recordVocalTake}</span>
                  </Tactile3DButton>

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
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <span>{t.importAudioFile}</span>
                  </Tactile3DButton>
                </>
              ) : (
                  <div className="w-full space-y-2.5 rounded-lg border border-amber-400/35 bg-[#090C12]/90 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-white">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          isRecordingPaused
                            ? 'bg-amber-400'
                            : 'bg-red-500 animate-pulse'
                        }`}
                      />
                      <span>
                        {isRecordingPaused
                          ? t.recordingPausedBadge
                          : t.recordingLiveBadge}
                      </span>
                      {micDeviceLabel && (
                        <span className="text-[11px] font-normal text-slate-400 truncate max-w-[180px]">
                          · {t.micDeviceLbl}: {micDeviceLabel}
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-amber-300 font-bold" dir="ltr">
                      {recordElapsedSec.toFixed(1)}s
                    </span>
                  </div>

                  {/* Live Input Level Meter while Recording */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={micSignalDetected ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {micSignalDetected ? t.micSignalDetectedLbl : t.micWaitingForSpeechLbl}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums" dir="ltr">
                        {micInputLevelPct}%
                      </span>
                    </div>
                    <div
                      className="h-2 w-full rounded bg-slate-800 overflow-hidden"
                      role="progressbar"
                      aria-label={t.micCheckHeading}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={micInputLevelPct}
                    >
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          micInputLevelPct > 85
                            ? 'bg-amber-400'
                            : micInputLevelPct > 12
                              ? 'bg-emerald-400'
                              : 'bg-sky-400'
                        }`}
                        style={{width: `${micInputLevelPct}%`}}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={isRecordingPaused ? resumeMicRecording : pauseMicRecording}
                      className="min-h-[40px] flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-950/50 hover:bg-sky-900/60 px-3 py-2 text-xs font-semibold text-sky-100 whitespace-nowrap"
                    >
                      {isRecordingPaused ? (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isRecordingPaused ? t.resumeRecording : t.pauseRecording}
                      </span>
                    </button>

                    <Tactile3DButton
                      type="button"
                      variant="amber"
                      onClick={stopMicRecording}
                      className="min-h-[40px] flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current text-red-700" />
                      <span>{t.stopRecording}</span>
                    </Tactile3DButton>

                    <button
                      type="button"
                      onClick={discardMicRecording}
                      aria-label={t.discardRecording}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/45 bg-red-950/40 hover:bg-red-900/60 px-3 py-2 text-xs font-semibold text-red-200 whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t.discardRecording}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mic Level & Raw Playback Check */}
            {!isRecording && (
              <div className="rounded-lg border border-white/[0.08] bg-[#090C12]/80 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 min-w-0">
                    <Mic className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span>{t.micCheckHeading}</span>
                    {micDeviceLabel && (
                      <span className="text-slate-400 font-normal truncate max-w-[170px]">
                        · {micDeviceLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void startMicTest()}
                      className={`min-h-[30px] inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                        isTestingMic
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                          : 'border-cyan-400/40 bg-cyan-950/40 hover:bg-cyan-900/50 text-cyan-100'
                      }`}
                    >
                      {isTestingMic ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Mic className="w-3 h-3" />
                      )}
                      <span>{isTestingMic ? t.stopMicTestBtn : t.testMicBtn}</span>
                    </button>

                    {activeTake && (
                      <button
                        type="button"
                        onClick={() => void handleToggleTakePreview(activeTake)}
                        className="min-h-[30px] inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-950/40 hover:bg-emerald-900/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 whitespace-nowrap"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>
                          {playingTakeId === activeTake.id && !isTakePlaybackPaused
                            ? t.pauseTakeBtn
                            : t.rawPlaybackBtn}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {isTestingMic && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={micSignalDetected ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {micSignalDetected ? t.micSignalDetectedLbl : t.micWaitingForSpeechLbl}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums" dir="ltr">
                        {micInputLevelPct}%
                      </span>
                    </div>
                    <div
                      className="h-2 w-full rounded bg-slate-800 overflow-hidden"
                      role="progressbar"
                      aria-label={t.micCheckHeading}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={micInputLevelPct}
                    >
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          micInputLevelPct > 85
                            ? 'bg-amber-400'
                            : micInputLevelPct > 12
                              ? 'bg-emerald-400'
                              : 'bg-cyan-400'
                        }`}
                        style={{width: `${micInputLevelPct}%`}}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {micSilenceHint && !micError && (
              <p role="status" className="text-xs text-amber-200 leading-relaxed">
                {micSilenceHint}
              </p>
            )}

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

            {takes.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-300">
                    {t.savedTakesLbl} ({takes.length})
                  </span>
                  {activeTake && (
                    <span className="font-mono text-[11px] text-emerald-300">
                      {activeTake.avgPitchHz} Hz · {activeTake.pitchStability}%
                    </span>
                  )}
                </div>

                <div
                  data-testid="saved-takes-list"
                  className="max-h-[210px] overflow-y-auto space-y-2 pr-1"
                >
                  {takes.map((item) => {
                    const isActive = item.id === activeTakeId;
                    const isPlayingThis = playingTakeId === item.id && !isTakePlaybackPaused;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-2.5 transition-colors ${
                          isActive
                            ? 'border-emerald-400/60 bg-emerald-950/25'
                            : 'border-white/[0.08] bg-[#090C12]/80 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="truncate text-xs font-semibold text-white">
                                {item.title}
                              </span>
                              {isActive && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>{t.activeTakeBadge}</span>
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono text-slate-400" dir="ltr">
                              {item.durationSec.toFixed(1)}s · {item.avgPitchHz} Hz · {item.pitchStability}% · {item.createdAt}
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleTakePreview(item)}
                            aria-label={`${isPlayingThis ? t.pauseTakeBtn : t.playTakeBtn}: ${item.title}`}
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-950/50 hover:bg-sky-900/60 px-2.5 py-1 text-[11px] font-semibold text-sky-100 whitespace-nowrap"
                          >
                            {isPlayingThis ? (
                              <Pause className="w-3 h-3" />
                            ) : (
                              <Play className="w-3 h-3 fill-current" />
                            )}
                            <span>{isPlayingThis ? t.pauseTakeBtn : t.playTakeBtn}</span>
                          </button>

                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => handleSelectTake(item.id)}
                              className="min-h-[32px] inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap"
                            >
                              <span>{t.useTakeBtn}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteTake(item.id)}
                            aria-label={`Delete saved take: ${item.title}`}
                            className="ml-auto min-h-[32px] inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-2.5 py-1 text-[11px] font-medium text-red-300 whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t.deleteBtn}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {activeTake && (
                  <div className="rounded-lg border border-white/[0.08] bg-[#090C12]/90 p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        id="studio-take-export-format"
                        name="studioTakeExportFormat"
                        aria-label="Export audio format"
                        value={takeExportFormat}
                        onChange={(e) =>
                          setTakeExportFormat(e.target.value as 'wav' | 'mp3' | 'webm')
                        }
                        className="min-h-[34px] rounded-md border border-slate-700 bg-[#11151E] px-2 text-xs text-slate-100"
                      >
                        <option value="wav">WAV</option>
                        <option value="mp3">MP3</option>
                        <option value="webm">WebM</option>
                      </select>

                      <button
                        type="button"
                        disabled={isExportingTake}
                        onClick={() => void handleExportSelectedTake()}
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md border border-emerald-400/45 bg-emerald-950/50 hover:bg-emerald-900/60 px-2.5 py-1 text-xs font-semibold text-emerald-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        {isExportingTake ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{t.exportAudioBtn}</span>
                      </button>

                      {onSendToVoiceEditor && (
                        <button
                          type="button"
                          onClick={() => {
                            stopTakePreview();
                            onSelectTakeId?.(activeTake.id);
                            onSendToVoiceEditor(activeTake.id);
                          }}
                          className="min-h-[34px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-cyan-400/45 bg-cyan-950/50 hover:bg-cyan-900/60 px-2.5 py-1 text-xs font-semibold text-cyan-100 whitespace-nowrap"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>{t.sendToVoiceEditorBtn}</span>
                        </button>
                      )}

                      {onSendToVideoEditor && (
                        <button
                          type="button"
                          onClick={() => {
                            stopTakePreview();
                            onSelectTakeId?.(activeTake.id);
                            onSendToVideoEditor(activeTake.id);
                          }}
                          className="min-h-[34px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-950/50 hover:bg-amber-900/60 px-2.5 py-1 text-xs font-semibold text-amber-100 whitespace-nowrap"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>{t.sendToVideoEditorBtn}</span>
                        </button>
                      )}
                    </div>
                    {takeExportNotice && (
                      <p role="status" className="text-[11px] text-emerald-300">
                        {takeExportNotice}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              !recordingsLoading && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {t.noTakesYetHint}
                </p>
              )
            )}
          </div>
        </div>
      </section>

      {/* Real-Time Pitch, Frequency & Waveform Graph */}
      <SimpleDisclosureSection
        title="Live Pitch & Waveform Meter"
        subtitle="See your pitch stability, volume level, and vocal range while recording."
        badge="Meter"
        defaultOpen={workspaceMode === 'pro'}
      >
        <LiveTelemetryCanvas
          uiLanguage={uiLanguage}
          isRecording={isRecording}
          telemetryRef={telemetryRef}
          uiSnapshot={telemetrySnapshot}
          targetPitchMinHz={genre.targetPitchMinHz}
          targetPitchMaxHz={genre.targetPitchMaxHz}
        />
      </SimpleDisclosureSection>

      {/* Built-in Pro Voice & Audio Editing Studio + Stem Separator */}
      <SimpleDisclosureSection
        title="Voice Effects, Trimmer & Stem Separator"
        subtitle="Trim pauses, tune pitch/EQ/compression, or separate vocals from background music."
        badge="Audio Tools"
        defaultOpen={workspaceMode === 'pro'}
      >
        <ProAudioEditor
          uiLanguage={uiLanguage}
          take={activeTake}
          availableTakes={takes}
          onSelectTakeId={handleSelectTake}
          onSendToVideoEditor={onSendToVideoEditor}
          onRequestImportAudio={() => audioImportRef.current?.click()}
          isHydratingTakes={recordingsLoading}
          defaultPresetId={genre.defaultFxPreset}
          videoElement={videoRef.current}
          hasCustomVideo={sceneMode === 'custom-video' && Boolean(videoUrl)}
          backingAudioBuffer={backingAudioBuffer}
          originalVideoMixPct={originalAudioMixPct}
          onChangeOriginalVideoMix={setOriginalAudioMixPct}
          onUpdateTakeBuffer={handleUpdateTakeBuffer}
          onAwardXp={onAwardXp}
          recommendedFxUpdate={recommendedFxUpdate}
          onAiTailorFx={() => void handleAiTailorScriptAndFx()}
          isAiTailoringFx={isTailoringFx}
          canRunAiTailor={hasByokKey}
        />
      </SimpleDisclosureSection>

      {/* Personal AI Coach + AI Voice Demonstration Mode */}
      <SimpleDisclosureSection
        title="AI Voice Coach & Scoring"
        subtitle="Analyze your take for cracks, pacing, breath support, and delivery coaching."
        badge={analysis ? 'Scored' : 'Optional'}
        defaultOpen={Boolean(analysis)}
      >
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
      </SimpleDisclosureSection>
    </div>
  );
});
