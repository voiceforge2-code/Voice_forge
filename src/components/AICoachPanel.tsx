import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  Download,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getGenreById,
  getLanguageByName,
  type VocalBreakFinding,
  type VoiceAnalysisReport,
} from '../data/voiceCatalog';
import {describeProviderAcousticCapability} from '../config/aiProviders';
import {getActiveAiDescriptor} from '../services/aiProviderEngine';
import {generateAiVoiceDemo} from '../services/geminiClient';
import {
  audioBufferToChannels,
  base64ToBytes,
  compareVocalTakesDiagnostics,
  encodeMp3FromChannels,
  prepareAudioElementForPlayback,
  triggerBlobDownload,
  type VocalAcousticDiagnostics,
} from '../utils/audioAnalysis';
import {ByokBanner} from './ByokBanner';
import {
  formatLocaleNumber,
  formatLocalePercent,
  formatLocaleSeconds,
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  type UiMessage,
} from '../utils/i18n';
import type {StudioTake} from './ProAudioEditor';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop, type CosmicThemeName} from './CosmicFeatureScenes';
import {getCardTypography} from '../utils/cosmicTypography';

const COACH_PILLAR_THEMES: CosmicThemeName[] = [
  'cyan-wave',
  'solar-flare',
  'violet-void',
  'emerald-crown',
  'plasma-fusion',
  'sapphire-prism',
];

interface AICoachPanelProps {
  uiLanguage?: string;
  scriptText: string;
  language: string;
  genreId: string;
  analysis: VoiceAnalysisReport | null;
  isAnalyzing: boolean;
  analysisError: UiMessage;
  onRunAnalysis: () => void;
  onRetryAnalysis?: () => void;
  hasRecordedTake: boolean;
  activeTake: StudioTake | null;
  previousTake?: StudioTake | null;
  acousticDiagnostics?: VocalAcousticDiagnostics | null;
  previousDiagnostics?: VocalAcousticDiagnostics | null;
  hasByokKey: boolean;
  onSaveByokKey: (key: string) => void;
  onOpenSettings: () => void;
}

interface StoredAiRefAudio {
  audioBase64: string;
  mimeType: string;
  voiceName: string;
  durationSec: number | null;
}

function formatBreakTypeLabel(type: VocalBreakFinding['type'], uiLanguage: string): string {
  switch (type) {
    case 'voice_crack':
      return tKey(uiLanguage, 'coach.breakCrack');
    case 'pitch_dropout':
      return tKey(uiLanguage, 'coach.breakDropout');
    case 'thin_strain':
      return tKey(uiLanguage, 'coach.breakStrain');
    case 'breath_drop':
      return tKey(uiLanguage, 'coach.breakBreath');
    case 'clipping_peak':
      return tKey(uiLanguage, 'coach.breakClipping');
    default:
      return tKey(uiLanguage, 'coach.breakInstability');
  }
}

function signedNum(uiLanguage: string, n: number): string {
  return formatLocaleNumber(uiLanguage, n, {signDisplay: 'exceptZero'});
}

export const AICoachPanel: React.FC<AICoachPanelProps> = React.memo(({
  uiLanguage = 'English',
  scriptText,
  language,
  genreId,
  analysis,
  isAnalyzing,
  analysisError,
  onRunAnalysis,
  onRetryAnalysis,
  hasRecordedTake,
  activeTake,
  previousTake = null,
  acousticDiagnostics = null,
  previousDiagnostics = null,
  hasByokKey,
  onSaveByokKey,
  onOpenSettings,
}) => {
  const t = getUiStrings(uiLanguage);
  const coachHeadTypo = getCardTypography('studio', 0);
  const forensicsTypo = getCardTypography('studio', 1);
  const demoTypo = getCardTypography('studio', 2);
  const abAiTypo = getCardTypography('studio', 3);
  const abUserTypo = getCardTypography('studio', 4);
  const guidanceTypo = getCardTypography('studio', 5);
  const compareTypo = getCardTypography('studio', 6);
  const missingHeadTypo = getCardTypography('studio', 7);
  const pillarsHeadTypo = getCardTypography('studio', 8);
  const genre = getGenreById(genreId);
  const langInfo = getLanguageByName(language);

  const [demoEngine, setDemoEngine] = useState<'gemini' | 'browser'>('gemini');
  const [demoRate, setDemoRate] = useState(1.0);
  const [demoPitch, setDemoPitch] = useState(1.0);
  const [toneCue, setToneCue] = useState(genre.cueStyle);
  const [isGeneratingDemo, setIsGeneratingDemo] = useState(false);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [demoError, setDemoError] = useState<UiMessage>(null);

  const [aiRefAudio, setAiRefAudio] = useState<StoredAiRefAudio | null>(null);
  const [isDownloadingMp3, setIsDownloadingMp3] = useState(false);
  const [comparePhase, setComparePhase] = useState<'idle' | 'ai' | 'user' | 'ab'>('idle');
  const [isPlayingUserTake, setIsPlayingUserTake] = useState(false);

  // Spoken Coach Guidance state
  const [coachVoiceMuted, setCoachVoiceMuted] = useState(false);
  const [isSpeakingCoach, setIsSpeakingCoach] = useState(false);
  const [isSynthesizingCoach, setIsSynthesizingCoach] = useState(false);
  const [coachSpeechNotice, setCoachSpeechNotice] = useState<UiMessage>(null);

  const coachSim = useCosmicSimulation(
    isAnalyzing || isGeneratingDemo || isSynthesizingCoach,
    Boolean(analysis || aiRefAudio),
    Boolean(analysisError || demoError),
  );
  const [playingBreakId, setPlayingBreakId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const coachAudioRef = useRef<HTMLAudioElement | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);
  const userBlobUrlRef = useRef<string | null>(null);
  const snippetCtxRef = useRef<AudioContext | null>(null);
  const abCancelledRef = useRef<boolean>(false);

  const activeProvider = getActiveAiDescriptor();
  const providerCapability = describeProviderAcousticCapability(
    activeProvider.provider,
    activeProvider.slot.modelId,
    uiLanguage,
  );

  useEffect(() => {
    setToneCue(analysis?.demoCoachingCue || genre.cueStyle);
  }, [analysis?.demoCoachingCue, genre.cueStyle]);

  useEffect(() => {
    setAiRefAudio(null);
  }, [scriptText, language, genreId]);

  const clearCoachPlaybackResources = (resetTime: boolean) => {
    abCancelledRef.current = true;
    for (const ref of [audioRef, coachAudioRef, userAudioRef]) {
      if (ref.current) {
        ref.current.onended = null;
        ref.current.onerror = null;
        ref.current.pause();
        if (resetTime) ref.current.currentTime = 0;
        if (ref === userAudioRef) {
          ref.current.removeAttribute('src');
          ref.current.load();
        }
      }
    }
    if (userBlobUrlRef.current) {
      URL.revokeObjectURL(userBlobUrlRef.current);
      userBlobUrlRef.current = null;
    }
    if (snippetCtxRef.current && snippetCtxRef.current.state !== 'closed') {
      void snippetCtxRef.current.close();
      snippetCtxRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => () => clearCoachPlaybackResources(false), []);

  const stopAllComparisonAudio = () => {
    clearCoachPlaybackResources(true);
    setIsPlayingDemo(false);
    setIsPlayingUserTake(false);
    setIsSpeakingCoach(false);
    setPlayingBreakId(null);
    setComparePhase('idle');
  };

  const speakBrowserUtterance = (
    textToSpeak: string,
    onStart?: () => void,
    onEnd?: () => void,
    onError?: (message: UiMessage) => void,
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onError?.(msg('coach.ttsUnavailable'));
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = langInfo.speechLang;
    utterance.rate = Math.max(0.5, Math.min(2.0, demoRate));
    utterance.pitch = Math.max(0.5, Math.min(2.0, demoPitch));

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const exactMatch = voices.find(
        (v) => v.lang.toLowerCase() === langInfo.speechLang.toLowerCase(),
      );
      const baseLang = langInfo.speechLang.split('-')[0].toLowerCase();
      const partialMatch = voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
      if (exactMatch || partialMatch) {
        utterance.voice = exactMatch || partialMatch || null;
      }
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onError?.(msg('coach.speechPlaybackFailed'));
    window.speechSynthesis.speak(utterance);
  };

  const playBrowserSpeechDemo = () => {
    if (!scriptText.trim()) return;
    speakBrowserUtterance(
      scriptText,
      () => {
        setIsPlayingDemo(true);
        setComparePhase('ai');
      },
      () => {
        setIsPlayingDemo(false);
        setComparePhase('idle');
      },
      (errMsg) => {
        setIsPlayingDemo(false);
        setComparePhase('idle');
        setDemoError((prev) => prev || errMsg);
      },
    );
  };

  const playStoredAiAudio = async (
    refAudio: StoredAiRefAudio,
    chainToUserTake = false,
  ) => {
    const audio = new Audio(
      `data:${refAudio.mimeType || 'audio/wav'};base64,${refAudio.audioBase64}`,
    );
    prepareAudioElementForPlayback(audio);
    audio.playbackRate = demoRate;
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setAiRefAudio((prev) =>
          prev && prev.audioBase64 === refAudio.audioBase64
            ? {...prev, durationSec: audio.duration}
            : prev,
        );
      }
    };

    audio.onended = () => {
      setIsPlayingDemo(false);
      if (chainToUserTake && !abCancelledRef.current && activeTake) {
        void playUserTake(true);
      } else {
        setComparePhase('idle');
      }
    };
    audio.onerror = () => {
      setIsPlayingDemo(false);
      setComparePhase('idle');
    };

    setIsPlayingDemo(true);
    setComparePhase(chainToUserTake ? 'ab' : 'ai');
    try {
      await audio.play();
    } catch {
      setIsPlayingDemo(false);
      setComparePhase('idle');
      setDemoError(msg('coach.audioBlockedRetry'));
    }
  };

  const executeVoiceDemo = async () => {
    if (!scriptText.trim()) return;
    setDemoError(null);
    stopAllComparisonAudio();
    abCancelledRef.current = false;

    if (demoEngine === 'browser' || !hasByokKey) {
      if (demoEngine === 'gemini' && !hasByokKey) {
        setDemoError(msg('coach.noAiKeyFallback'));
      }
      playBrowserSpeechDemo();
      return;
    }

    setIsGeneratingDemo(true);
    try {
      const data = await generateAiVoiceDemo({
        text: scriptText,
        styleCue: `${toneCue}. Language: ${language}.`,
        voiceName: genre.recommendedVoice,
      });

      if (abCancelledRef.current) return;

      const stored: StoredAiRefAudio = {
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || 'audio/wav',
        voiceName: data.voiceName,
        durationSec: null,
      };
      setAiRefAudio(stored);
      await playStoredAiAudio(stored, false);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : tKey(uiLanguage, 'coach.ttsDemoFailed');
      const cleanedMsg = rawMsg.replace(/^TTS_UNSUPPORTED_ON_PROVIDER:/, '');
      setDemoError(
        rawMsg.startsWith('TTS_UNSUPPORTED_ON_PROVIDER:')
          ? cleanedMsg
          : msg('coach.ttsFallbackReason', {reason: cleanedMsg}),
      );
      playBrowserSpeechDemo();
    } finally {
      setIsGeneratingDemo(false);
    }
  };

  const handleSpeakCoachGuidance = async () => {
    if (coachVoiceMuted) return;
    if (isSpeakingCoach) {
      stopAllComparisonAudio();
      return;
    }
    const guidanceText =
      analysis?.spokenCoachScript ||
      analysis?.directorNote ||
      (acousticDiagnostics && acousticDiagnostics.breakEvents.length > 0
        ? tKey(uiLanguage, 'coach.localCoachFallback', {
            count: formatLocaleNumber(uiLanguage, acousticDiagnostics.breakEvents.length),
            constancy: formatLocaleNumber(uiLanguage, acousticDiagnostics.constancyScore),
            fix: acousticDiagnostics.breakEvents[0].physicalFix,
          })
        : '');
    if (!guidanceText.trim()) return;

    stopAllComparisonAudio();
    setCoachSpeechNotice(null);

    if (hasByokKey && activeProvider.meta.supportsNativeTts) {
      setIsSynthesizingCoach(true);
      try {
        const res = await generateAiVoiceDemo({
          text: guidanceText,
          styleCue: tKey('English', 'coach.coachVoicePersona'),
          voiceName: 'Zephyr',
        });
        if (abCancelledRef.current || coachVoiceMuted) return;
        const audio = new Audio(
          `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`,
        );
        prepareAudioElementForPlayback(audio);
        coachAudioRef.current = audio;
        audio.onended = () => setIsSpeakingCoach(false);
        audio.onerror = () => setIsSpeakingCoach(false);
        setIsSpeakingCoach(true);
        try {
          await audio.play();
        } catch {
          setIsSpeakingCoach(false);
        }
        return;
      } catch {
        setCoachSpeechNotice(msg('coach.instantCoachFallback'));
      } finally {
        setIsSynthesizingCoach(false);
      }
    } else {
      setCoachSpeechNotice(
        hasByokKey
          ? msg('coach.providerNoTtsFallback', {provider: activeProvider.meta.shortName})
          : msg('coach.browserCoachFallback'),
      );
    }

    speakBrowserUtterance(
      guidanceText,
      () => setIsSpeakingCoach(true),
      () => setIsSpeakingCoach(false),
      (errMsg) => {
        setIsSpeakingCoach(false);
        setCoachSpeechNotice(errMsg);
      },
    );
  };

  const handlePlayBreakSnippet = async (brk: VocalBreakFinding) => {
    if (!activeTake) return;
    if (playingBreakId === brk.id) {
      stopAllComparisonAudio();
      return;
    }
    stopAllComparisonAudio();

    const buf = activeTake.audioBuffer;
    const startSec = Math.max(0, brk.startSec - 0.35);
    const endSec = Math.min(buf.duration, Math.max(startSec + 0.6, brk.endSec + 0.65));
    const dur = Math.max(0.25, endSec - startSec);

    const ctx = new AudioContext();
    snippetCtxRef.current = ctx;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (snippetCtxRef.current !== ctx || (ctx.state as string) === 'closed') {
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 1;
      src.connect(gain);
      gain.connect(ctx.destination);
      setPlayingBreakId(brk.id);
      src.onended = () => {
        setPlayingBreakId(null);
        if (snippetCtxRef.current === ctx) {
          snippetCtxRef.current = null;
        }
        if (ctx.state !== 'closed') void ctx.close();
      };
      src.start(0, startSec, dur);
    } catch {
      setPlayingBreakId(null);
      if (snippetCtxRef.current === ctx) {
        snippetCtxRef.current = null;
      }
      if ((ctx.state as string) !== 'closed') void ctx.close();
    }
  };

  const playUserTakeBufferFallback = async (fromAbChain: boolean) => {
    if (!activeTake) return;
    const ctx = new AudioContext();
    snippetCtxRef.current = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const src = ctx.createBufferSource();
    src.buffer = activeTake.audioBuffer;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    src.connect(gain);
    gain.connect(ctx.destination);
    setIsPlayingUserTake(true);
    setComparePhase(fromAbChain ? 'ab' : 'user');
    src.onended = () => {
      setIsPlayingUserTake(false);
      setComparePhase('idle');
      if (ctx.state !== 'closed') void ctx.close();
      if (snippetCtxRef.current === ctx) snippetCtxRef.current = null;
    };
    src.start(0);
  };

  const playUserTake = async (fromAbChain = false) => {
    if (!activeTake) return;
    if (!fromAbChain) {
      stopAllComparisonAudio();
      abCancelledRef.current = false;
    }

    if (userBlobUrlRef.current) {
      URL.revokeObjectURL(userBlobUrlRef.current);
      userBlobUrlRef.current = null;
    }

    if (!activeTake.blob || activeTake.blob.size === 0) {
      await playUserTakeBufferFallback(fromAbChain);
      return;
    }

    const url = URL.createObjectURL(activeTake.blob);
    userBlobUrlRef.current = url;
    const audio = new Audio(url);
    prepareAudioElementForPlayback(audio);
    userAudioRef.current = audio;
    audio.onended = () => {
      if (userBlobUrlRef.current === url) {
        URL.revokeObjectURL(url);
        userBlobUrlRef.current = null;
      }
      setIsPlayingUserTake(false);
      setComparePhase('idle');
    };
    audio.onerror = () => {
      if (userAudioRef.current !== audio) return;
      audio.onerror = null;
      if (userBlobUrlRef.current === url) {
        URL.revokeObjectURL(url);
        userBlobUrlRef.current = null;
      }
      userAudioRef.current = null;
      void playUserTakeBufferFallback(fromAbChain).catch(() => {
        setIsPlayingUserTake(false);
        setComparePhase('idle');
      });
    };

    try {
      setIsPlayingUserTake(true);
      setComparePhase(fromAbChain ? 'ab' : 'user');
      await audio.play();
    } catch {
      try {
        await playUserTakeBufferFallback(fromAbChain);
      } catch {
        setIsPlayingUserTake(false);
        setComparePhase('idle');
      }
    }
  };

  const handleCompareSideBySide = async () => {
    if (!aiRefAudio || !activeTake) return;
    if (comparePhase !== 'idle') {
      stopAllComparisonAudio();
      return;
    }
    abCancelledRef.current = false;
    await playStoredAiAudio(aiRefAudio, true);
  };

  const handlePlayDemoClick = () => {
    if (isPlayingDemo) {
      stopAllComparisonAudio();
      return;
    }
    void executeVoiceDemo();
  };

  const handleDownloadAiAudio = async (format: 'wav' | 'mp3') => {
    if (!aiRefAudio) return;
    setDemoError(null);
    try {
      const wavBytes = base64ToBytes(aiRefAudio.audioBase64);
      if (format === 'wav') {
        const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
        triggerBlobDownload(
          wavBlob,
          `voiceforge-ai-demo-${aiRefAudio.voiceName.toLowerCase()}.wav`,
        );
        return;
      }

      setIsDownloadingMp3(true);
      const ctx = new AudioContext();
      try {
        const decoded = await ctx.decodeAudioData((wavBytes.buffer as ArrayBuffer).slice(0));
        const mp3Bytes = encodeMp3FromChannels(audioBufferToChannels(decoded), decoded.sampleRate, 128);
        const mp3Blob = new Blob([mp3Bytes.buffer as ArrayBuffer], {type: 'audio/mpeg'});
        triggerBlobDownload(
          mp3Blob,
          `voiceforge-ai-demo-${aiRefAudio.voiceName.toLowerCase()}.mp3`,
        );
      } finally {
        void ctx.close();
        setIsDownloadingMp3(false);
      }
    } catch (err) {
      setIsDownloadingMp3(false);
      setDemoError(
        err instanceof Error
          ? msg('coach.exportFailedDetail', {detail: err.message})
          : msg('coach.exportFailed'),
      );
    }
  };

  const hasTake = Boolean(activeTake) || hasRecordedTake;
  const displayedBreaks = useMemo(() => {
    if (analysis?.detectedBreaks && analysis.detectedBreaks.length > 0) {
      return analysis.detectedBreaks;
    }
    return acousticDiagnostics?.breakEvents || [];
  }, [analysis?.detectedBreaks, acousticDiagnostics?.breakEvents]);

  const takeComparison = useMemo(() => {
    if (!acousticDiagnostics || !previousDiagnostics) return null;
    return compareVocalTakesDiagnostics(acousticDiagnostics, previousDiagnostics, 0);
  }, [acousticDiagnostics, previousDiagnostics]);

  const metricRows = analysis
    ? [
        {
          label: tKey(uiLanguage, 'coach.pillarPacing'),
          userVal: analysis.userMetrics.wpm,
          targetVal: analysis.targetMetrics.wpm,
          max: 210,
          unit: ' WPM',
        },
        {
          label: tKey(uiLanguage, 'coach.pillarStability'),
          userVal: analysis.userMetrics.pitchStability,
          targetVal: analysis.targetMetrics.pitchStability,
          max: 100,
          unit: '%',
        },
        {
          label: tKey(uiLanguage, 'coach.pillarDynamics'),
          userVal: analysis.userMetrics.vocalDynamics,
          targetVal: analysis.targetMetrics.vocalDynamics,
          max: 100,
          unit: '%',
        },
        {
          label: tKey(uiLanguage, 'coach.pillarClarity'),
          userVal: analysis.userMetrics.clarity,
          targetVal: analysis.targetMetrics.clarity,
          max: 100,
          unit: '%',
        },
        {
          label: tKey(uiLanguage, 'coach.pillarEmotion'),
          userVal: analysis.userMetrics.emotionMatch,
          targetVal: analysis.targetMetrics.emotionMatch,
          max: 100,
          unit: '%',
        },
      ]
    : [];

  return (
    <section
      aria-labelledby="ai-coach-heading"
      data-cosmic-theme="indigo-warp"
      className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="vf-text-plate-compact">
          <h2 id="ai-coach-heading" className={`${coachHeadTypo.titleClass} text-xl sm:text-2xl font-bold`}>
            {t.coachTitle}
          </h2>
          <p className={`${coachHeadTypo.bodyClass} text-sm`}>
            {t.coachSubtitle} · <span className={coachHeadTypo.kickerClass}>{providerCapability.modeLabel}</span>
          </p>
        </div>
        <Tactile3DButton
          type="button"
          icon={isAnalyzing ? undefined : 'drill'}
          iconSize="xs"
          variant="amber"
          onClick={onRunAnalysis}
          disabled={!hasTake || isAnalyzing}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t.analyzingBtn}</span>
            </>
          ) : (
            <span>{scriptText.trim() ? t.runAnalysisBtn : tKey(uiLanguage, 'coach.analyzeRecordingBtn')}</span>
          )}
        </Tactile3DButton>
      </div>

      <CosmicProcessSimulation
        active={isAnalyzing || isGeneratingDemo || isSynthesizingCoach}
        phase={coachSim.phase}
        theme="star_ignite"
        compact
        label={
          isAnalyzing
            ? tKey(uiLanguage, 'coach.analyzingAudit')
            : isGeneratingDemo
              ? tKey(uiLanguage, 'coach.synthesizingRef')
              : tKey(uiLanguage, 'coach.synthesizingCoach')
        }
        sublabel={tKey(uiLanguage, 'coach.analyzingSublabel')}
      />

      {!hasByokKey && (
        <ByokBanner
          uiLanguage={uiLanguage}
          contextLabel={t.coachTitle}
          onSaveKey={onSaveByokKey}
          onOpenSettings={onOpenSettings}
        />
      )}

      {analysisError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-300"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{resolveUiMessage(uiLanguage, analysisError)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!hasByokKey && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                <span>{t.apiSettingsBtn}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isAnalyzing || !hasTake}
              onClick={() => (onRetryAnalysis ? onRetryAnalysis() : onRunAnalysis())}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md border border-red-400/50 bg-red-950/60 hover:bg-red-900/70 px-3 py-1.5 text-xs font-semibold text-red-100"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{tKey(uiLanguage, 'coach.retryAnalysisBtn')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Raw Acoustic Forensics & Break Map (instant from mic/file PCM — no transcript required) */}
      {acousticDiagnostics && (
        <div
          data-cosmic-theme={displayedBreaks.length > 0 ? 'magma-shatter' : 'emerald-crown'}
          className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-4 space-y-4"
        >
          <CosmicSceneBackdrop variant={displayedBreaks.length > 0 ? 'coach_fracture_map' : 'coach_continuity_halo'} />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="vf-text-plate-compact flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <h3 className={`${forensicsTypo.titleClass} text-sm sm:text-base font-bold`}>
                  {tKey(uiLanguage, 'coach.forensicsTitle')}
                </h3>
                <p className={`${forensicsTypo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'coach.forensicsDesc')}
                </p>
              </div>
            </div>
            <span className={`${forensicsTypo.badgeDarkClass} text-xs`}>
              {acousticDiagnostics.micDistanceStatus === 'too_close_clipping'
                ? tKey(uiLanguage, 'coach.micClippingStatus')
                : acousticDiagnostics.micDistanceStatus === 'too_far_quiet'
                  ? tKey(uiLanguage, 'coach.micQuietStatus')
                  : tKey(uiLanguage, 'coach.micClearStatus')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 rounded-lg border border-white/[0.08] vf-cosmic-subcard divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
            <CosmicSceneBackdrop variant={displayedBreaks.length > 0 ? 'coach_fracture_map' : 'coach_continuity_halo'} accentIndex={2} />
            {[
              {label: tKey(uiLanguage, 'coach.metricConstancy'), value: formatLocalePercent(uiLanguage, acousticDiagnostics.constancyScore), cls: 'vf-ink-warm'},
              {label: tKey(uiLanguage, 'coach.metricBreath'), value: formatLocalePercent(uiLanguage, acousticDiagnostics.breathSupportScore), cls: 'vf-ink-emerald'},
              {label: tKey(uiLanguage, 'coach.metricDynamicRange'), value: `${formatLocaleNumber(uiLanguage, acousticDiagnostics.dynamicRangeDb, {minimumFractionDigits: 1, maximumFractionDigits: 1})} dB`, cls: 'vf-ink-ice'},
              {label: tKey(uiLanguage, 'coach.metricChestWarmth'), value: formatLocalePercent(uiLanguage, acousticDiagnostics.chestWarmthRatio), cls: 'vf-ink-white'},
              {label: tKey(uiLanguage, 'coach.metricPitchSpan'), value: `${formatLocaleNumber(uiLanguage, acousticDiagnostics.pitchRangeSemitones, {minimumFractionDigits: 1, maximumFractionDigits: 1})} st`, cls: 'vf-ink-white'},
              {label: tKey(uiLanguage, 'coach.metricBreaks'), value: formatLocaleNumber(uiLanguage, displayedBreaks.length), cls: displayedBreaks.length > 0 ? 'text-red-300' : 'vf-ink-emerald'},
            ].map((card, cardIdx) => {
              const cardTypo = getCardTypography('studio', cardIdx);
              return (
                <div key={card.label} className="px-3.5 py-2.5">
                  <div className="vf-text-plate-compact">
                    <div className={`${cardTypo.titleClass} text-[11px] font-bold`}>{card.label}</div>
                    <div className={`${cardTypo.valueClass} text-base font-bold ${card.cls}`}>{card.value}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {takeComparison && previousTake && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-white/[0.08] vf-cosmic-subcard px-3.5 py-2.5 text-xs">
              <CosmicSceneBackdrop variant="coach_continuity_halo" accentIndex={1} />
              <span className="text-slate-200 font-medium">
                {previousTake.title}: {takeComparison.headline}
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0 vf-ltr-media">
                {tKey(uiLanguage, 'coach.metricConstancy')} {signedNum(uiLanguage, takeComparison.constancyDelta)}% ·{' '}
                {tKey(uiLanguage, 'coach.breathShort')} {signedNum(uiLanguage, takeComparison.breathSupportDelta)}% ·{' '}
                {tKey(uiLanguage, 'coach.breaksShort')} {signedNum(uiLanguage, takeComparison.breakCountDelta)}
              </span>
            </div>
          )}

          {displayedBreaks.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                {tKey(uiLanguage, 'coach.timestampedBreaksTitle')}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {displayedBreaks.map((brk, brkIdx) => {
                  const isPlayingThis = playingBreakId === brk.id;
                  const brkTypo = getCardTypography('studio', 4 + brkIdx);
                  return (
                    <div
                      key={brk.id}
                      data-cosmic-theme="rose-fault"
                      className="rounded-md border border-white/[0.08] vf-cosmic-subcard p-3 space-y-1.5"
                    >
                      <CosmicSceneBackdrop variant="coach_break_repair" />
                      <div className="vf-text-plate-compact space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`${brkTypo.titleClass} text-xs sm:text-sm font-bold`}>
                            {formatBreakTypeLabel(brk.type, uiLanguage)}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`${brkTypo.valueClass} text-[11px] vf-ink-warm`}>
                              {formatLocaleSeconds(uiLanguage, brk.startSec, 2)}–{formatLocaleSeconds(uiLanguage, brk.endSec, 2)}
                            </span>
                            {activeTake && (
                              <button
                                type="button"
                                onClick={() => void handlePlayBreakSnippet(brk)}
                                className="vf-font-montserrat inline-flex items-center gap-1 rounded border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold vf-ink-white"
                              >
                                {isPlayingThis ? (
                                  <Square className="w-2.5 h-2.5 fill-current text-amber-400" />
                                ) : (
                                  <Play className="w-2.5 h-2.5 fill-current text-amber-400" />
                                )}
                                <span>{isPlayingThis ? tKey(uiLanguage, 'coach.stopBtn') : tKey(uiLanguage, 'coach.listenBtn')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <p className={`${brkTypo.bodyClass} text-xs leading-relaxed`}>{brk.summary}</p>
                        <p className={`${brkTypo.subtitleClass} text-xs vf-ink-emerald leading-relaxed`}>
                          {tKey(uiLanguage, 'coach.fixPrefix')} {brk.physicalFix}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-xs vf-font-poppins vf-ink-emerald">
              {tKey(uiLanguage, 'coach.cleanContinuity')}
            </div>
          )}
        </div>
      )}

      {/* Interactive AI Voice Demonstration Mode */}
      <div data-cosmic-theme="solar-flare" className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-4 space-y-4">
        <CosmicSceneBackdrop variant="coach_demo_star" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="vf-text-plate-compact flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <h3 className={`${demoTypo.titleClass} text-sm sm:text-base font-bold`}>
                {t.aiDemoTitle}
              </h3>
              <p className={`${demoTypo.bodyClass} text-xs`}>
                {scriptText.trim()
                  ? t.aiDemoSubtitle
                  : tKey(uiLanguage, 'coach.freestyleDemoHint')}
              </p>
            </div>
          </div>

          <Tactile3DButton
            type="button"
            icon={isGeneratingDemo ? undefined : 'audio'}
            iconSize="xs"
            variant={isPlayingDemo ? 'active' : 'dark'}
            vfxTone="cyan"
            onClick={handlePlayDemoClick}
            disabled={isGeneratingDemo || !scriptText.trim()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isGeneratingDemo ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.synthesizingDemoBtn}</span>
              </>
            ) : isPlayingDemo ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>{t.stopDemoBtn}</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{t.listenDemoBtn}</span>
              </>
            )}
          </Tactile3DButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="space-y-1.5">
            <label htmlFor="demo-engine" className="block text-xs font-medium text-slate-400">
              {tKey(uiLanguage, 'coach.demoEngineLabel')}
            </label>
            <select
              id="demo-engine"
              name="demoEngine"
              value={demoEngine}
              onChange={(e) => setDemoEngine(e.target.value as 'gemini' | 'browser')}
              className="w-full min-h-[38px] rounded-md border border-slate-700 bg-[#11151E] px-2.5 text-xs text-slate-100"
            >
              <option value="gemini">
                {tKey(uiLanguage, 'coach.studioAiTts', {provider: genre.recommendedVoice})}
              </option>
              <option value="browser">
                {tKey(uiLanguage, 'coach.instantSpeechSynth', {label: langInfo.speechLang})}
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label htmlFor="demo-rate" className="text-slate-400">{tKey(uiLanguage, 'coach.paceRateLabel')}</label>
              <span className="font-mono text-slate-200 tabular-nums">
                {formatLocaleNumber(uiLanguage, demoRate, {minimumFractionDigits: 2, maximumFractionDigits: 2})}x
              </span>
            </div>
            <input
              id="demo-rate"
              name="demoRate"
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={demoRate}
              onChange={(e) => setDemoRate(Number(e.target.value))}
              className="w-full studio-slider"
            />
          </div>

          {demoEngine === 'browser' ? (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="demo-pitch" className="text-slate-400">{tKey(uiLanguage, 'coach.synthPitchLabel')}</label>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatLocaleNumber(uiLanguage, demoPitch, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                </span>
              </div>
              <input
                id="demo-pitch"
                name="demoPitch"
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={demoPitch}
                onChange={(e) => setDemoPitch(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          ) : (
            <div className="rounded-md border border-white/[0.08] vf-cosmic-subcard px-3 py-2 flex flex-col justify-center">
              <CosmicSceneBackdrop variant="coach_voice_badge" />
              <span className="text-[11px] font-medium text-slate-300">
                {tKey(uiLanguage, 'coach.voiceCharacterLabel')}:{' '}
                <strong className="text-amber-400">{genre.recommendedVoice}</strong>
              </span>
              <span className="text-[11px] text-slate-400">
                {tKey(uiLanguage, 'coach.studioTtsNote')}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="demo-tone-cue" className="block text-xs font-medium text-slate-400">
            {tKey(uiLanguage, 'coach.toneCueLabel')}
          </label>
          <input
            id="demo-tone-cue"
            name="demoToneCue"
            type="text"
            value={toneCue}
            onChange={(e) => setToneCue(e.target.value)}
            className="w-full min-h-[38px] rounded-md border border-slate-700 bg-[#11151E] px-3 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          />
        </div>

        {demoError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            <span>{resolveUiMessage(uiLanguage, demoError)}</span>
            <button
              type="button"
              disabled={isGeneratingDemo || !scriptText.trim()}
              onClick={() => void executeVoiceDemo()}
              className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{tKey(uiLanguage, 'coach.retryAiDemoBtn')}</span>
            </button>
          </div>
        )}

        {/* Side-by-Side Voice Comparison Deck */}
        <div className="border-t border-white/[0.07] pt-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold text-slate-200">
                {t.demoCompareTitle}
              </span>
            </div>
            <Tactile3DButton
              type="button"
              variant={comparePhase === 'ab' ? 'active' : 'dark'}
              vfxTone="amber"
              disabled={!aiRefAudio || !activeTake}
              onClick={() => void handleCompareSideBySide()}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              {comparePhase === 'ab' ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t.stopAbBtn}</span>
                </>
              ) : (
                <>
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{t.compareAbBtn}</span>
                </>
              )}
            </Tactile3DButton>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* AI Reference Voice Card */}
            <div
              data-cosmic-theme="solar-flare"
              className={`rounded-lg border p-3.5 space-y-2.5 transition-colors vf-cosmic-subcard ${
                comparePhase === 'ai' || (comparePhase === 'ab' && isPlayingDemo)
                  ? 'border-amber-400 bg-amber-500/12'
                  : 'border-white/[0.08]'
              }`}
            >
              <CosmicSceneBackdrop variant="coach_ab_binary" accentIndex={0} />
              <div className="vf-text-plate-compact flex items-center justify-between gap-2">
                <div className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${abAiTypo.titleClass}`}>
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t.aiRefVoiceLbl}</span>
                </div>
                <span className={`${abAiTypo.valueClass} text-[11px] vf-ink-warm`}>
                  {aiRefAudio
                    ? `${aiRefAudio.voiceName} · ${formatLocaleNumber(uiLanguage, demoRate, {minimumFractionDigits: 2, maximumFractionDigits: 2})}x${
                        aiRefAudio.durationSec ? ` · ${formatLocaleSeconds(uiLanguage, aiRefAudio.durationSec, 1)}` : ''
                      }`
                    : tKey(uiLanguage, 'coach.notGeneratedYet')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!scriptText.trim() || isGeneratingDemo}
                  onClick={() => {
                    if (isPlayingDemo) {
                      stopAllComparisonAudio();
                    } else if (aiRefAudio) {
                      abCancelledRef.current = false;
                      void playStoredAiAudio(aiRefAudio, false);
                    } else {
                      handlePlayDemoClick();
                    }
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium vf-font-poppins vf-ink-white disabled:opacity-40"
                >
                  {isPlayingDemo ? (
                    <>
                      <Square className="w-3 h-3 fill-current text-amber-400" />
                      <span>{tKey(uiLanguage, 'coach.stopAiBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current text-amber-400" />
                      <span>
                        {aiRefAudio
                          ? tKey(uiLanguage, 'coach.replayAiBtn')
                          : tKey(uiLanguage, 'coach.generateAiBtn')}
                      </span>
                    </>
                  )}
                </button>

                {aiRefAudio && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleDownloadAiAudio('wav')}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium vf-font-montserrat vf-ink-white"
                    >
                      <Download className="w-3 h-3 text-amber-400" />
                      <span>.WAV</span>
                    </button>
                    <button
                      type="button"
                      disabled={isDownloadingMp3}
                      onClick={() => void handleDownloadAiAudio('mp3')}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium vf-font-montserrat vf-ink-white disabled:opacity-50"
                    >
                      {isDownloadingMp3 ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3 text-emerald-400" />
                      )}
                      <span>.MP3</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* User Recording Card */}
            <div
              data-cosmic-theme="emerald-crown"
              className={`rounded-lg border p-3.5 space-y-2.5 transition-colors vf-cosmic-subcard ${
                comparePhase === 'user' || (comparePhase === 'ab' && isPlayingUserTake)
                  ? 'border-emerald-400 bg-emerald-500/12'
                  : 'border-white/[0.08]'
              }`}
            >
              <CosmicSceneBackdrop variant="coach_ab_user" />
              <div className="vf-text-plate-compact flex items-center justify-between gap-2">
                <div className={`flex items-center gap-2 text-xs sm:text-sm font-bold ${abUserTypo.titleClass}`}>
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t.yourVocalTakeLbl}</span>
                </div>
                <span className={`${abUserTypo.valueClass} text-[11px] vf-ink-emerald`}>
                  {activeTake
                    ? tKey(uiLanguage, 'coach.stableSummary', {
                        duration: formatLocaleSeconds(uiLanguage, activeTake.durationSec, 1),
                        pitch: formatLocaleNumber(uiLanguage, activeTake.avgPitchHz),
                        stability: formatLocalePercent(uiLanguage, activeTake.pitchStability),
                      })
                    : tKey(uiLanguage, 'coach.noRecordingYet')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!activeTake}
                  onClick={() => {
                    if (isPlayingUserTake) {
                      stopAllComparisonAudio();
                    } else {
                      void playUserTake(false);
                    }
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 disabled:opacity-40"
                >
                  {isPlayingUserTake ? (
                    <>
                      <Square className="w-3 h-3 fill-current text-emerald-400" />
                      <span>{tKey(uiLanguage, 'coach.stopTakeBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current text-emerald-400" />
                      <span>{tKey(uiLanguage, 'coach.playTakeBtn')}</span>
                    </>
                  )}
                </button>
                {activeTake && (
                  <span className="text-[11px] text-slate-400 min-w-0 max-w-full break-words leading-snug">
                    {activeTake.title}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Analysis Output: Spoken Coach Guidance, Score, Pillars, Comparison Graph & Missing Elements */}
      {!analysis ? (
        <div className="rounded-lg border border-dashed border-sky-400/25 vf-cosmic-subcard p-6 text-center text-sm text-slate-400">
          <CosmicSceneBackdrop variant="coach_empty_prompt" />
          <span className="relative z-10">{t.coachEmptyPrompt}</span>
        </div>
      ) : (
        <div className={`space-y-6 ${coachSim.revealClass}`}>
          {/* Spoken Coach Guidance Bar */}
          <div data-cosmic-theme="gold-core" className="rounded-lg border border-amber-500/35 bg-amber-500/10 vf-cosmic-subcard p-4 space-y-2.5">
            <CosmicSceneBackdrop variant="coach_spoken_guidance" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="vf-text-plate-compact space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`${guidanceTypo.titleClass} text-sm font-bold vf-ink-warm`}>
                    {tKey(uiLanguage, 'coach.spokenFeedbackTitle')}
                  </span>
                  <span className={`${guidanceTypo.valueClass} text-[11px] vf-ink-light`}>
                    ({analysis.analysisMode === 'raw_audio_multimodal'
                      ? tKey(uiLanguage, 'coach.rawAudioBadge')
                      : tKey(uiLanguage, 'settings.providers.capability.dspGuidedTitle')}
                    {analysis.modelUsed ? ` · ${analysis.modelUsed}` : ''})
                  </span>
                </div>
                <p className={`${guidanceTypo.bodyClass} text-xs leading-relaxed`}>
                  {analysis.spokenCoachScript || analysis.directorNote}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label={
                    coachVoiceMuted
                      ? tKey(uiLanguage, 'coach.unmuteCoachAria')
                      : tKey(uiLanguage, 'coach.muteCoachAria')
                  }
                  onClick={() => {
                    const next = !coachVoiceMuted;
                    setCoachVoiceMuted(next);
                    if (next) stopAllComparisonAudio();
                  }}
                  className={`min-h-[36px] inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium vf-font-montserrat ${
                    coachVoiceMuted
                      ? 'border-red-500/40 bg-red-950/50 text-red-200'
                      : 'border-slate-700 bg-[#090C12] vf-ink-white hover:bg-slate-800'
                  }`}
                >
                  {coachVoiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>
                    {coachVoiceMuted
                      ? tKey(uiLanguage, 'coach.mutedBadge')
                      : tKey(uiLanguage, 'coach.audioOnBadge')}
                  </span>
                </button>
                <Tactile3DButton
                  type="button"
                  variant="amber"
                  disabled={coachVoiceMuted || isSynthesizingCoach}
                  onClick={() => void handleSpeakCoachGuidance()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                >
                  {isSynthesizingCoach ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{tKey(uiLanguage, 'coach.preparingVoice')}</span>
                    </>
                  ) : isSpeakingCoach ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>{tKey(uiLanguage, 'coach.stopBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{tKey(uiLanguage, 'coach.playFeedbackBtn')}</span>
                    </>
                  )}
                </Tactile3DButton>
              </div>
            </div>
            {coachSpeechNotice && (
              <p className="text-[11px] vf-font-poppins vf-ink-light">
                {resolveUiMessage(uiLanguage, coachSpeechNotice)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Target vs Your Voice Comparison Graph */}
            <div className="lg:col-span-6 space-y-4">
              <div className="vf-text-plate-compact flex items-baseline justify-between border-b border-white/[0.07] pb-3">
                <div>
                  <h3 className={`${compareTypo.titleClass} text-sm sm:text-base font-bold`}>
                    {tKey(uiLanguage, 'coach.comparisonTitle')}
                  </h3>
                  <p className={`${compareTypo.bodyClass} text-xs mt-0.5`}>{analysis.directorNote}</p>
                </div>
                <div className="text-end shrink-0 ps-3">
                  <span className={`${compareTypo.kickerClass} block text-[10px]`}>
                    {tKey(uiLanguage, 'coach.directorScoreLabel')}
                  </span>
                  <span className={`${compareTypo.valueClass} text-2xl font-bold vf-ink-warm vf-ltr-media`}>
                    {formatLocaleNumber(uiLanguage, analysis.overallScore)}/{formatLocaleNumber(uiLanguage, 100)}
                  </span>
                </div>
              </div>

              <div className="space-y-3.5">
                {metricRows.map((m) => {
                  const userPct = Math.min(100, Math.round((m.userVal / m.max) * 100));
                  const targetPct = Math.min(100, Math.round((m.targetVal / m.max) * 100));
                  return (
                    <div key={m.label} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className={`${compareTypo.subtitleClass} font-semibold vf-ink-white`}>{m.label}</span>
                        <span className={`${compareTypo.valueClass} vf-ink-light`}>
                          {tKey(uiLanguage, 'coach.youPrefix')}{' '}
                          <strong className="vf-ink-warm">{formatLocaleNumber(uiLanguage, m.userVal)}{m.unit}</strong> ·{' '}
                          {tKey(uiLanguage, 'coach.targetPrefix')}{' '}
                          <strong className="vf-ink-emerald">{formatLocaleNumber(uiLanguage, m.targetVal)}{m.unit}</strong>
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 w-full rounded-sm bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-sm"
                            style={{width: `${userPct}%`}}
                          />
                        </div>
                        <div className="h-1.5 w-full rounded-sm bg-slate-800/70 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500/80 rounded-sm"
                            style={{width: `${targetPct}%`}}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Detailed Missing-Element Analysis */}
            <div className="lg:col-span-6 space-y-3">
              <div className="vf-text-plate-compact border-b border-white/[0.07] pb-3">
                <h3 className={`${missingHeadTypo.titleClass} text-sm sm:text-base font-bold`}>
                  {t.coachMissingTitle}
                </h3>
              </div>
              <div className="space-y-3">
                {analysis.missingElements.map((item, idx) => {
                  const sev = item.severity.toLowerCase();
                  const shardTheme: CosmicThemeName =
                    sev === 'high' ? 'crimson-duel' : sev === 'medium' ? 'solar-flare' : 'cyan-wave';
                  const shardTypo = getCardTypography('studio', 2 + idx);
                  return (
                    <div
                      key={`${item.area}-${idx}`}
                      data-cosmic-theme={shardTheme}
                      className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-1.5"
                    >
                      <CosmicSceneBackdrop variant="coach_missing_shard" accentIndex={idx} />
                      <div className="vf-text-plate-compact space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`${shardTypo.titleClass} text-sm font-bold`}>{item.area}</span>
                          <span
                            className={`text-xs font-bold ${shardTypo.valueClass} ${
                              item.severity.toLowerCase() === 'high'
                                ? 'text-red-300'
                                : item.severity.toLowerCase() === 'medium'
                                  ? 'vf-ink-warm'
                                  : 'vf-ink-light'
                            }`}
                          >
                            {tKey(uiLanguage, 'coach.priorityPrefix')} {item.severity}
                          </span>
                        </div>
                        <p className={`${shardTypo.bodyClass} text-xs leading-relaxed`}>{item.finding}</p>
                        <p className={`${shardTypo.subtitleClass} text-xs vf-ink-emerald`}>
                          {tKey(uiLanguage, 'coach.fixPrefix')} {item.fixAction}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Comprehensive Vocal Technique Pillars */}
          {analysis.coachingPillars && analysis.coachingPillars.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-white/[0.07]">
              <div className="vf-text-plate-compact inline-block">
                <h3 className={`${pillarsHeadTypo.titleClass} text-sm sm:text-base font-bold`}>
                  {tKey(uiLanguage, 'coach.pillarsTitle')}
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {analysis.coachingPillars.map((pillar, idx) => {
                  const pillarTypo = getCardTypography('studio', idx);
                  return (
                    <div
                      key={`${pillar.pillar}-${idx}`}
                      data-cosmic-theme={COACH_PILLAR_THEMES[idx % COACH_PILLAR_THEMES.length]}
                      className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-1.5"
                    >
                      <CosmicSceneBackdrop variant="coach_pillar_cycle" accentIndex={idx} />
                      <div className="vf-text-plate-compact space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`${pillarTypo.titleClass} text-xs sm:text-sm font-bold`}>
                            {pillar.pillar}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${pillarTypo.valueClass} ${
                              pillar.status === 'strong'
                                ? 'vf-ink-emerald'
                                : pillar.status === 'critical'
                                  ? 'text-red-300'
                                  : 'vf-ink-warm'
                            }`}
                          >
                            {pillar.status === 'strong'
                              ? tKey(uiLanguage, 'coach.statusStrong')
                              : pillar.status === 'critical'
                                ? tKey(uiLanguage, 'coach.statusCritical')
                                : tKey(uiLanguage, 'coach.statusRefine')}
                          </span>
                        </div>
                        <p className={`${pillarTypo.bodyClass} text-xs leading-relaxed`}>{pillar.insight}</p>
                        <p className={`${pillarTypo.subtitleClass} text-xs vf-ink-emerald leading-relaxed`}>
                          {tKey(uiLanguage, 'coach.drillPrefix')} {pillar.drillFix}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
});
