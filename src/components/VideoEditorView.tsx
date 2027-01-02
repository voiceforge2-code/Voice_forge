import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  AudioLines,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Film,
  Loader2,
  Mic,
  Maximize2,
  Minimize2,
  MoveLeft,
  MoveRight,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Sliders,
  SlidersHorizontal,
  Square,
  Star,
  Subtitles,
  Trash2,
  Undo2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop, type CosmicThemeName, type CosmicSceneVariant} from './CosmicFeatureScenes';
import {
  STEM_PRESETS,
  applyBrickwallLimiter,
  applyStemMixChannels,
  base64ToBytes,
  buildStemSeparatorSettings,
  computeLipAlignmentReport,
  computeOptimalLipAlignment,
  computeVoiceoverScheduleTiming,
  detectLipActivityWindows,
  encodeWavFromChannels,
  extractWaveformPeaks,
  formatLocalizedStudioError,
  inspectAudioBufferAudibility,
  processPitchAndPaceChannels,
  resolveVideoPreviewMixState,
  separateVocalAndMusicStems,
  triggerBlobDownload,
  type LipActivityWindow,
  type LipAlignmentReport,
  type SeparatedStemsResult,
  type StemPresetId,
  type StemSeparatorSettings,
} from '../utils/audioAnalysis';
import {
  detectVideoCues,
  extractMonoWavBase64FromVideo,
  translateScriptLines,
} from '../services/geminiClient';
import {SUPPORTED_LANGUAGES} from '../data/voiceCatalog';
import {getDeviceProfile} from '../utils/deviceProfile';
import {
  deleteVideoProjectFromIdb,
  hasAnyAiProviderConfigured,
  loadVideoProjectsFromIdb,
  MAX_IDB_EXPORT_VIDEO_BYTES,
  MAX_IDB_SOURCE_VIDEO_BYTES,
  saveVideoProjectToIdb,
  type StoredRecordingEntry,
  type StoredVideoProject,
  type WorkspaceMode,
} from '../utils/gateAndStorage';
import {CapCutEffectsToolkit} from './CapCutEffectsToolkit';
import {SimpleStepStrip} from './SimplePageGuide';
import {
  formatLocaleDate,
  formatLocaleMs,
  formatLocaleNumber,
  formatLocalePercent,
  formatLocaleSeconds,
  getUiStrings,
  msg,
  resolveLocaleSlug,
  resolveUiMessage,
  tKey,
  type UiMessage,
} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {MusicEffectsView} from './MusicEffectsView';
import {
  clearDefaultVideoFx,
  deleteUserVideoPreset,
  downloadPresetJsonFile,
  loadDefaultVideoFx,
  loadUserVideoPresets,
  parseImportedVideoPresets,
  saveDefaultVideoFx,
  saveUserVideoPreset,
  type UserVideoPreset,
} from '../utils/userPresets';

export type TransitionType =
  | 'crossfade'
  | 'slide'
  | 'slide_right'
  | 'slide_up'
  | 'zoom'
  | 'zoom_out'
  | 'flash'
  | 'black_dip'
  | 'blur_in'
  | 'spin'
  | 'wipe_left'
  | 'glitch'
  | 'none';

export const TRANSITION_OPTIONS: Array<{value: TransitionType; label: string}> = [
  {value: 'crossfade', label: 'Crossfade / Dissolve'},
  {value: 'slide', label: 'Slide Left'},
  {value: 'slide_right', label: 'Slide Right'},
  {value: 'slide_up', label: 'Slide Up'},
  {value: 'zoom', label: 'Zoom In Punch'},
  {value: 'zoom_out', label: 'Zoom Out Reveal'},
  {value: 'flash', label: 'White Flash'},
  {value: 'black_dip', label: 'Dip to Black'},
  {value: 'blur_in', label: 'Blur Dissolve'},
  {value: 'spin', label: 'Spin Reveal'},
  {value: 'wipe_left', label: 'Wipe Reveal'},
  {value: 'glitch', label: 'Glitch Cut'},
  {value: 'none', label: 'Hard Cut (None)'},
];

const TRANSITION_LOCALE_KEY: Record<TransitionType, string> = {
  crossfade: 'videoEditor.transitions.crossfade',
  slide: 'videoEditor.transitions.slide_left',
  slide_right: 'videoEditor.transitions.slide_right',
  slide_up: 'videoEditor.transitions.slide_up',
  zoom: 'videoEditor.transitions.zoom_in',
  zoom_out: 'videoEditor.transitions.zoom_out',
  flash: 'videoEditor.transitions.flash_white',
  black_dip: 'videoEditor.transitions.fade_black',
  blur_in: 'videoEditor.transitions.blur_dissolve',
  spin: 'videoEditor.transitions.spin_in',
  wipe_left: 'videoEditor.transitions.wipe_horizontal',
  glitch: 'videoEditor.transitions.glitch_cut',
  none: 'videoEditor.transitions.none',
};

export type AspectRatioPreset = 'original' | '16:9' | '9:16' | '1:1' | '4:5';
export type CaptionPosition = 'bottom' | 'center' | 'top';
export type CaptionStylePreset = 'amber' | 'white' | 'cyan';

function resolveTimelineStep(
  segs: VideoSegment[],
  timelineSec: number,
  fallbackDurationSec: number,
): {
  segment: VideoSegment | undefined;
  segIndex: number;
  segLocalElapsedSec: number;
  sourceTimeSec: number;
  totalTimelineSec: number;
} {
  if (!segs || segs.length === 0) {
    return {
      segment: undefined,
      segIndex: -1,
      segLocalElapsedSec: 0,
      sourceTimeSec: Math.max(0, timelineSec),
      totalTimelineSec: Math.max(0.5, fallbackDurationSec),
    };
  }
  let cursor = 0;
  let matchedIdx = segs.length - 1;
  let matchedElapsed = 0;
  let matchedSource = segs[segs.length - 1].endSec;
  let found = false;

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const spd = Math.max(0.25, Math.min(4, seg.speed || 1));
    const rawSpan = Math.max(0.1, seg.endSec - seg.startSec);
    const tlDur = rawSpan / spd;
    if (!found && timelineSec <= cursor + tlDur + 1e-4) {
      matchedIdx = i;
      matchedElapsed = Math.max(0, timelineSec - cursor);
      matchedSource = Math.min(seg.endSec, seg.startSec + matchedElapsed * spd);
      found = true;
    }
    cursor += tlDur;
  }

  return {
    segment: segs[matchedIdx],
    segIndex: matchedIdx,
    segLocalElapsedSec: matchedElapsed,
    sourceTimeSec: matchedSource,
    totalTimelineSec: Math.max(0.5, cursor),
  };
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function formatVttTimestamp(sec: number): string {
  return formatSrtTimestamp(sec).replace(',', '.');
}

export interface VideoSegment {
  id: string;
  name: string;
  startSec: number;
  endSec: number;
  transitionType: TransitionType;
  secondaryTransitionType?: TransitionType;
  transitionDurationSec: number;
  speed: number;
}

export interface VideoEffects {
  // 1. Color & Cinema Look
  colorEnabled: boolean;
  contrast: number; // 50 to 180 (%)
  saturation: number; // 0 to 200 (%)
  brightness: number; // 60 to 140 (%)
  warmth: number; // -50 to +50
  tealOrange: boolean;

  // 2. Glow / Bloom / Dreamy Highlight
  glowEnabled: boolean;
  glowIntensity: number; // 0 to 100 (%)
  glowRadius: number; // 5 to 40 (px)

  // 3. Motion Shake / Impact Punch
  shakeEnabled: boolean;
  shakeIntensity: number; // 0 to 40 (px)
  shakeFrequency: number; // 2 to 20 (Hz)

  // 4. Vignette / Blur / Sharpness / Chromatic Flash
  vignette: number; // 0 to 100 (%)
  blur: number; // 0 to 15 (px)
  sharpness: number; // 0 to 100 (%)
  chromaticFlash: boolean;
}

export interface VideoCaption {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface DialogueSegmentClip {
  id: string;
  label: string;
  startSec: number;
  takeId: string;
  volumePct: number;
  muted: boolean;
}

interface VideoEditorViewProps {
  workspaceMode?: WorkspaceMode;
  uiLanguage: string;
  storedRecordings?: StoredRecordingEntry[];
  selectedTakeId?: string | null;
  onSelectTakeId?: (takeId: string | null) => void;
  selectedProjectId?: string | null;
  onProjectLoadedFromExternal?: () => void;
  pendingVideoFile?: File | null;
  onPendingVideoConsumed?: () => void;
  onOpenDubbing?: () => void;
  onSendToVoiceEditor?: (takeId: string) => void;
  byokKey?: string;
  hasAiConfigured?: boolean;
  onAwardXp?: (amount: number) => void;
}

const MAX_VIDEO_FILE_BYTES = 180 * 1024 * 1024;
const MAX_AUDIO_DECODE_BYTES = 60 * 1024 * 1024;

const COLOR_GRADING_PRESETS: Array<{
  id: string;
  label: string;
  patch: Partial<VideoEffects>;
}> = [
  {
    id: 'neutral',
    label: 'Neutral',
    patch: {colorEnabled: false, contrast: 100, saturation: 100, brightness: 100, warmth: 0, tealOrange: false},
  },
  {
    id: 'teal_orange',
    label: 'Teal & Orange',
    patch: {colorEnabled: true, contrast: 110, saturation: 120, brightness: 102, warmth: 6, tealOrange: true},
  },
  {
    id: 'moody_noir',
    label: 'Moody Noir',
    patch: {colorEnabled: true, contrast: 130, saturation: 35, brightness: 92, warmth: -12, tealOrange: false},
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    patch: {colorEnabled: true, contrast: 110, saturation: 130, brightness: 106, warmth: 26, tealOrange: false},
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    patch: {colorEnabled: true, contrast: 125, saturation: 145, brightness: 98, warmth: -18, tealOrange: true},
  },
  {
    id: 'vintage',
    label: 'Vintage Film',
    patch: {colorEnabled: true, contrast: 95, saturation: 80, brightness: 104, warmth: 16, tealOrange: false},
  },
];

const VIDEO_FX_GROUPS = [
  {
    title: '1. Color & Cinema Look',
    theme: 'sapphire-prism' as CosmicThemeName,
    variant: 'video_fx_cinema' as CosmicSceneVariant,
    toggle: {id: 'video-fx-color-enabled', name: 'colorEnabled' as const},
    sliders: [
      {id: 'video-fx-brightness', name: 'brightness' as const, label: 'Brightness', min: 60, max: 140, step: 2, unit: '%'},
      {id: 'video-fx-contrast', name: 'contrast' as const, label: 'Contrast', min: 50, max: 180, step: 5, unit: '%'},
      {id: 'video-fx-saturation', name: 'saturation' as const, label: 'Saturation', min: 0, max: 200, step: 5, unit: '%'},
      {id: 'video-fx-warmth', name: 'warmth' as const, label: 'Warmth / Temp', min: -40, max: 40, step: 2, unit: ''},
    ],
    extraToggle: {
      label: 'Teal-Orange Cinema LUT Grade',
      key: 'tealOrange' as const,
      onText: 'Teal-Orange ON',
      offText: 'Default Neutral',
    },
  },
  {
    title: '2. Glow / Bloom Highlight',
    theme: 'solar-flare' as CosmicThemeName,
    variant: 'video_fx_bloom' as CosmicSceneVariant,
    toggle: {id: 'video-fx-glow-enabled', name: 'glowEnabled' as const},
    sliders: [
      {id: 'video-fx-glow-intensity', name: 'glowIntensity' as const, label: 'Glow Intensity', min: 0, max: 100, step: 5, unit: '%'},
      {id: 'video-fx-glow-radius', name: 'glowRadius' as const, label: 'Glow Diffusion Radius', min: 5, max: 40, step: 1, unit: 'px'},
    ],
  },
  {
    title: '3. Motion Shake & Punch',
    theme: 'magma-shatter' as CosmicThemeName,
    variant: 'video_fx_quake' as CosmicSceneVariant,
    toggle: {id: 'video-fx-shake-enabled', name: 'shakeEnabled' as const},
    sliders: [
      {id: 'video-fx-shake-intensity', name: 'shakeIntensity' as const, label: 'Shake Amplitude', min: 0, max: 40, step: 2, unit: 'px'},
      {id: 'video-fx-shake-frequency', name: 'shakeFrequency' as const, label: 'Shake Frequency', min: 2, max: 20, step: 1, unit: ' Hz'},
    ],
  },
  {
    title: '4. Vignette, Blur & Chromatic Flash',
    theme: 'plasma-fusion' as CosmicThemeName,
    variant: 'video_fx_chromatic' as CosmicSceneVariant,
    sliders: [
      {id: 'video-fx-vignette', name: 'vignette' as const, label: 'Vignette Darkness', min: 0, max: 100, step: 5, unit: '%'},
      {id: 'video-fx-blur', name: 'blur' as const, label: 'Cinematic Blur', min: 0, max: 15, step: 1, unit: 'px'},
    ],
    extraToggle: {
      label: 'Chromatic Edge Flash',
      key: 'chromaticFlash' as const,
      onText: 'Glitch Flash ON',
      offText: 'Off',
    },
  },
] as const;

const FX_GROUP_KEYS = [
  {
    titleKey: 'videoEditor.fxGroups.cinemaTitle',
    sliderKeys: {
      brightness: 'videoEditor.fxGroups.brightness',
      contrast: 'videoEditor.fxGroups.contrast',
      saturation: 'videoEditor.fxGroups.saturation',
      warmth: 'videoEditor.fxGroups.warmth',
    } as Record<string, string>,
    extraToggle: {
      labelKey: 'videoEditor.fxGroups.tealOrangeLabel',
      onKey: 'videoEditor.fxGroups.tealOrangeOn',
      offKey: 'videoEditor.fxGroups.tealOrangeOff',
    },
  },
  {
    titleKey: 'videoEditor.fxGroups.bloomTitle',
    sliderKeys: {
      glowIntensity: 'videoEditor.fxGroups.glowIntensity',
      glowRadius: 'videoEditor.fxGroups.glowRadius',
    } as Record<string, string>,
  },
  {
    titleKey: 'videoEditor.fxGroups.shakeTitle',
    sliderKeys: {
      shakeIntensity: 'videoEditor.fxGroups.shakeIntensity',
      shakeFrequency: 'videoEditor.fxGroups.shakeFrequency',
    } as Record<string, string>,
  },
  {
    titleKey: 'videoEditor.fxGroups.vignetteTitle',
    sliderKeys: {
      vignette: 'videoEditor.fxGroups.vignette',
      blur: 'videoEditor.fxGroups.blur',
    } as Record<string, string>,
    extraToggle: {
      labelKey: 'videoEditor.fxGroups.chromaticFlashLabel',
      onKey: 'videoEditor.fxGroups.chromaticOn',
      offKey: 'videoEditor.fxGroups.chromaticOff',
    },
  },
];

export const VideoEditorView: React.FC<VideoEditorViewProps> = React.memo(({
  workspaceMode = 'practice',
  uiLanguage,
  storedRecordings = [],
  selectedTakeId = null,
  onSelectTakeId,
  selectedProjectId = null,
  onProjectLoadedFromExternal,
  pendingVideoFile = null,
  onPendingVideoConsumed,
  onOpenDubbing,
  onSendToVoiceEditor,
  byokKey,
  hasAiConfigured = false,
  onAwardXp,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const {
    pageTypo,
    stageTypo,
    emptyTypo,
    timelineHdrTypo,
    lipAlignTypo,
    lipFinetuneTypo,
    stemSplitTypo,
    busDeckTypo,
    lipStatVidTypo,
    lipStatVocTypo,
    captionsHdrTypo,
    fxTypos,
  } = useMemo(
    () => ({
      pageTypo: getPageTypography('video_editor'),
      stageTypo: getCardTypography('video_editor', 0),
      emptyTypo: getCardTypography('video_editor', 1),
      timelineHdrTypo: getCardTypography('video_editor', 2),
      lipAlignTypo: getCardTypography('video_editor', 3),
      lipFinetuneTypo: getCardTypography('video_editor', 4),
      stemSplitTypo: getCardTypography('video_editor', 5),
      busDeckTypo: getCardTypography('video_editor', 6),
      lipStatVidTypo: getCardTypography('video_editor', 7),
      lipStatVocTypo: getCardTypography('video_editor', 8),
      captionsHdrTypo: getCardTypography('video_editor', 9),
      fxTypos: [3, 4, 5, 6].map((idx) => getCardTypography('video_editor', idx)),
    }),
    [],
  );

  // Video Media State
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [activeVideoBlob, setActiveVideoBlob] = useState<Blob | null>(null);
  const [videoFileName, setVideoFileName] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [videoWidth, setVideoWidth] = useState(1280);
  const [videoHeight, setVideoHeight] = useState(720);
  const [backingAudioBuffer, setBackingAudioBuffer] = useState<AudioBuffer | null>(null);
  const [missingMediaNotice, setMissingMediaNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Timeline Segments & Undo / Redo
  const [segments, setSegments] = useState<VideoSegment[]>([
    {
      id: 'seg-init',
      name: 'Clip 1',
      startSec: 0,
      endSec: 0,
      transitionType: 'crossfade',
      transitionDurationSec: 0.6,
      speed: 1.0,
    },
  ]);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [historyStack, setHistoryStack] = useState<VideoSegment[][]>([]);
  const [futureStack, setFutureStack] = useState<VideoSegment[][]>([]);

  // Stackable Effects State (restores user's personal default Video FX if saved)
  const [effects, setEffects] = useState<VideoEffects>(() => {
    const savedDefault = loadDefaultVideoFx();
    if (savedDefault) return savedDefault;
    return {
      colorEnabled: true,
      contrast: 105,
      saturation: 115,
      brightness: 100,
      warmth: 8,
      tealOrange: false,

      glowEnabled: false,
      glowIntensity: 35,
      glowRadius: 18,

      shakeEnabled: false,
      shakeIntensity: 12,
      shakeFrequency: 8,

      vignette: 20,
      blur: 0,
      sharpness: 15,
      chromaticFlash: false,
    };
  });
  const [hasDefaultVideoFx, setHasDefaultVideoFx] = useState<boolean>(() => Boolean(loadDefaultVideoFx()));
  const [userVideoPresets, setUserVideoPresets] = useState<UserVideoPreset[]>(() => loadUserVideoPresets());
  const [videoPresetName, setVideoPresetName] = useState('');
  const [videoPresetNotice, setVideoPresetNotice] = useState('');
  const videoPresetImportRef = useRef<HTMLInputElement | null>(null);

  // Voiceover & AI Dialogue-to-Lip Timing Sync
  const [selectedVoiceTakeId, setSelectedVoiceTakeId] = useState<string>(() => selectedTakeId || '');
  const [voiceTrackMode, setVoiceTrackMode] = useState<'layer' | 'replace'>('layer');
  const [voiceoverAudioBuffer, setVoiceoverAudioBuffer] = useState<AudioBuffer | null>(null);
  const [voiceoverFileName, setVoiceoverFileName] = useState<string>('');
  const [videoLipWindows, setVideoLipWindows] = useState<LipActivityWindow[]>([]);
  const [voiceLipWindows, setVoiceLipWindows] = useState<LipActivityWindow[]>([]);
  const [syncOffsetMs, setSyncOffsetMs] = useState(0);
  const [subtlePaceStretch, setSubtlePaceStretch] = useState(1.0);
  const [isAnalyzingLipSync, setIsAnalyzingLipSync] = useState(false);
  const [isSamplingVisualMotion, setIsSamplingVisualMotion] = useState(false);
  const [isRecognizingVideoScene, setIsRecognizingVideoScene] = useState(false);
  const [detectedSceneSummary, setDetectedSceneSummary] = useState('');
  const [detectedAudioTranscript, setDetectedAudioTranscript] = useState('');
  const [lipSyncConfidence, setLipSyncConfidence] = useState<number | null>(null);

  const canRunVideoAi = useMemo(
    () => Boolean(hasAiConfigured) || Boolean(byokKey) || hasAnyAiProviderConfigured(),
    [hasAiConfigured, byokKey],
  );
  const lipAlignmentReport: LipAlignmentReport = useMemo(
    () =>
      computeLipAlignmentReport(
        videoLipWindows,
        voiceLipWindows,
        syncOffsetMs,
        subtlePaceStretch,
      ),
    [videoLipWindows, voiceLipWindows, syncOffsetMs, subtlePaceStretch],
  );

  // CapCut-Style Stem Separation
  const [stemEnabled, setStemEnabled] = useState(false);
  const [stemSettings, setStemSettings] = useState<StemSeparatorSettings>(() =>
    buildStemSeparatorSettings('balanced'),
  );
  const [separatedStems, setSeparatedStems] = useState<SeparatedStemsResult | null>(null);
  const [isSeparatingStems, setIsSeparatingStems] = useState(false);
  const [isExportingStem, setIsExportingStem] = useState<string | null>(null);

  // Multi-Track Audio Mixer Volumes
  const [dubbedVoiceVolume, setDubbedVoiceVolume] = useState(105);
  const [originalVocalsVolume, setOriginalVocalsVolume] = useState(20);
  const [backgroundMusicVolume, setBackgroundMusicVolume] = useState(80);
  const [autoDuckBgm, setAutoDuckBgm] = useState(false);
  const [dubbedVoiceMuted, setDubbedVoiceMuted] = useState(false);
  const [originalVocalsMuted, setOriginalVocalsMuted] = useState(false);
  const [backgroundMusicMuted, setBackgroundMusicMuted] = useState(false);
  const [dialogueSegments, setDialogueSegments] = useState<DialogueSegmentClip[]>([]);
  const [bgmPreserved, setBgmPreserved] = useState(false);
  const segmentBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());

  // Subtitles / Captions
  const [captions, setCaptions] = useState<VideoCaption[]>([]);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [captionFontSize, setCaptionFontSize] = useState(26);
  const [captionPosition, setCaptionPosition] = useState<CaptionPosition>('bottom');
  const [captionStyle, setCaptionStyle] = useState<CaptionStylePreset>('amber');
  const [captionTargetLang, setCaptionTargetLang] = useState<string>(uiLanguage);
  const [isTranslatingCaptions, setIsTranslatingCaptions] = useState(false);

  // Canvas Aspect Ratio & Crop Framing
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>('original');
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');

  const isLowEndDevice = useMemo(() => getDeviceProfile().isLowEnd, []);

  const canvasDimensions = useMemo(() => {
    const baseW = videoWidth || 1280;
    const baseH = videoHeight || 720;
    if (aspectRatio === '16:9') return {width: 1280, height: 720};
    if (aspectRatio === '9:16') return {width: 720, height: 1280};
    if (aspectRatio === '1:1') return {width: 720, height: 720};
    if (aspectRatio === '4:5') return {width: 720, height: 900};
    return {width: baseW, height: baseH};
  }, [aspectRatio, videoWidth, videoHeight]);

  const previewDimensions = useMemo(() => {
    const maxEdge = isLowEndDevice ? 540 : 768;
    const cw = Math.max(2, canvasDimensions.width);
    const ch = Math.max(2, canvasDimensions.height);
    const longest = Math.max(cw, ch);
    if (longest <= maxEdge) return {width: cw, height: ch};
    const scale = maxEdge / longest;
    const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
    return {width: even(cw), height: even(ch)};
  }, [canvasDimensions, isLowEndDevice]);

  const totalTimelineDuration = useMemo(
    () => resolveTimelineStep(segments, 0, videoDurationSec).totalTimelineSec,
    [segments, videoDurationSec],
  );

  // Playback & Canvas Render State
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadTimeSec, setPlayheadTimeSec] = useState(0);
  const [activeTabSection, setActiveTabSection] = useState<'timeline' | 'effects' | 'lipsync' | 'audio' | 'sfx_music' | 'captions' | 'projects'>('timeline');

  // Export State
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgressPct, setExportProgressPct] = useState(0);
  const [exportStatus, setExportStatus] = useState('');

  const videoRenderSim = useCosmicSimulation(isExporting, false, Boolean(errorMsg));
  const videoAiSim = useCosmicSimulation(
    isAnalyzingLipSync || isSamplingVisualMotion || isRecognizingVideoScene || isSeparatingStems,
    Boolean(separatedStems || lipSyncConfidence !== null),
    Boolean(errorMsg),
  );

  // Saved Projects from IndexedDB + Inline Saved Media Preview
  const [savedProjects, setSavedProjects] = useState<StoredVideoProject[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>('');
  const [projectTitle, setProjectTitle] = useState('Voice & Dub Forge Video Edit');
  const [savedMediaSubTab, setSavedMediaSubTab] = useState<'videos' | 'audio'>('videos');
  const [previewingAudioId, setPreviewingAudioId] = useState<string | null>(null);
  const [previewingAudioUrl, setPreviewingAudioUrl] = useState<string | null>(null);
  const [previewingVideoId, setPreviewingVideoId] = useState<string | null>(null);
  const [previewingVideoMode, setPreviewingVideoMode] = useState<'exported' | 'original'>('exported');
  const [previewingVideoUrl, setPreviewingVideoUrl] = useState<string | null>(null);

  const savedMediaCopy = useMemo(() => {
    const slug = resolveLocaleSlug(uiLanguage);
    if (slug === 'hi') {
      return {
        savedVideosTab: 'सेव्ड वीडियो',
        savedAudioTab: 'सेव्ड ऑडियो',
        watchVideo: 'वीडियो देखें',
        closePreview: 'बंद करें',
        downloadBtn: 'डाउनलोड',
        exportedMix: 'एक्सपोर्टेड मिक्स',
        originalClip: 'ओरिजिनल क्लिप',
        exportedBadge: 'एक्सपोर्टेड .WebM',
        savedClipBadge: 'सेव्ड क्लिप',
        timelineBadge: 'प्रोजेक्ट टाइमलाइन',
        useTakeBtn: 'वीडियो में चुनें',
        activeBadge: 'चुना हुआ',
        noVideoMediaYet: 'इस प्रोजेक्ट में केवल टाइमलाइन/इफेक्ट्स सेव हैं; प्ले करने के लिए क्लिप अपलोड या एक्सपोर्ट करें।',
        noAudioMediaYet: 'इस ऑडियो रिकॉर्डिंग की फ़ाइल उपलब्ध नहीं है।',
        noSavedAudioYet: 'अभी तक कोई सेव्ड ऑडियो नहीं है। डबिंग स्टूडियो या वॉइस एडिटर से रिकॉर्ड करें।',
      };
    }
    if (slug === 'hi-en') {
      return {
        savedVideosTab: 'Saved Videos',
        savedAudioTab: 'Saved Audio',
        watchVideo: 'Watch Video',
        closePreview: 'Close',
        downloadBtn: 'Download',
        exportedMix: 'Exported Mix',
        originalClip: 'Original Clip',
        exportedBadge: 'Exported .WebM',
        savedClipBadge: 'Saved Clip',
        timelineBadge: 'Timeline Project',
        useTakeBtn: 'Use Audio',
        activeBadge: 'Selected',
        noVideoMediaYet: 'Is project mein sirf timeline/effects saved hain; dekhne ke liye video upload ya export karein.',
        noAudioMediaYet: 'Is audio take ki file unavailable hai.',
        noSavedAudioYet: 'Abhi koi saved audio nahi hai. Dubbing Studio ya Voice Editor mein record karein.',
      };
    }
    return {
      savedVideosTab: 'Saved Videos',
      savedAudioTab: 'Saved Audio',
      watchVideo: 'Watch Video',
      closePreview: 'Close',
      downloadBtn: 'Download',
      exportedMix: 'Exported Mix',
      originalClip: 'Original Clip',
      exportedBadge: 'Exported .WebM',
      savedClipBadge: 'Saved Clip',
      timelineBadge: 'Timeline Project',
      useTakeBtn: 'Use Audio',
      activeBadge: 'Selected',
      noVideoMediaYet: 'This saved project has timeline settings only; upload or export a clip to watch it here.',
      noAudioMediaYet: 'Audio file is unavailable for this saved take.',
      noSavedAudioYet: 'No saved audio takes yet. Record in Dubbing Studio or Voice Editor.',
    };
  }, [uiLanguage]);

  // Refs
  const inlineAudioUrlRef = useRef<string | null>(null);
  const inlineVideoUrlRef = useRef<string | null>(null);
  const projectsPanelRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoBlobRef = useRef<Blob | null>(null);
  const activeVideoUrlRef = useRef<string | null>(null);
  const preserveLoadedSegmentsRef = useRef(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const playheadTimeRef = useRef<number>(0);
  const lastPlayheadUiTsRef = useRef<number>(0);
  const lastPlayheadStateSyncTsRef = useRef<number>(0);
  const playheadTextRef = useRef<HTMLSpanElement | null>(null);
  const playheadRangeRef = useRef<HTMLInputElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const dubbedSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const dubbedGainRef = useRef<GainNode | null>(null);
  const backingSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const backingGainRef = useRef<GainNode | null>(null);
  const vignetteCacheRef = useRef<{key: string; canvas: HTMLCanvasElement} | null>(null);
  const tealOrangeCacheRef = useRef<HTMLCanvasElement | null>(null);
  const prevPropTakeIdRef = useRef<string | null>(selectedTakeId ?? null);

  // Sync shared active take whenever App selectedTakeId updates
  useEffect(() => {
    if (selectedTakeId && selectedTakeId !== prevPropTakeIdRef.current) {
      prevPropTakeIdRef.current = selectedTakeId;
      setSelectedVoiceTakeId(selectedTakeId);
    } else if (!selectedVoiceTakeId && selectedTakeId && !voiceoverAudioBuffer) {
      setSelectedVoiceTakeId(selectedTakeId);
    }
  }, [selectedTakeId, selectedVoiceTakeId, voiceoverAudioBuffer]);

  // Load saved projects from IndexedDB on mount
  useEffect(() => {
    void loadVideoProjectsFromIdb().then((projects) => {
      setSavedProjects(projects);
    });
  }, []);

  const stopPreviewAudio = useCallback(() => {
    if (dubbedSourceRef.current) {
      try {
        dubbedSourceRef.current.stop();
      } catch {
        // already stopped
      }
      dubbedSourceRef.current = null;
    }
    if (backingSourceRef.current) {
      try {
        backingSourceRef.current.stop();
      } catch {
        // already stopped
      }
      backingSourceRef.current = null;
    }
    dubbedGainRef.current = null;
    backingGainRef.current = null;
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
  }, []);

  const handleSelectVoiceTake = useCallback(
    (nextId: string) => {
      stopPreviewAudio();
      setSelectedVoiceTakeId(nextId);
      if (!nextId) {
        setVoiceoverAudioBuffer(null);
        setVoiceoverFileName('');
        setVoiceLipWindows([]);
        prevPropTakeIdRef.current = null;
      } else {
        prevPropTakeIdRef.current = nextId;
      }
      onSelectTakeId?.(nextId || null);
    },
    [stopPreviewAudio, onSelectTakeId],
  );

  const revokeInlineAudioPreview = useCallback(() => {
    if (inlineAudioUrlRef.current) {
      URL.revokeObjectURL(inlineAudioUrlRef.current);
      inlineAudioUrlRef.current = null;
    }
    setPreviewingAudioUrl(null);
    setPreviewingAudioId(null);
  }, []);

  const revokeInlineVideoPreview = useCallback(() => {
    if (inlineVideoUrlRef.current) {
      URL.revokeObjectURL(inlineVideoUrlRef.current);
      inlineVideoUrlRef.current = null;
    }
    setPreviewingVideoUrl(null);
    setPreviewingVideoId(null);
  }, []);

  const handleToggleSavedAudioPreview = useCallback(
    (recId: string) => {
      setErrorMsg('');
      if (previewingAudioId === recId) {
        revokeInlineAudioPreview();
        return;
      }
      revokeInlineAudioPreview();

      const rec = storedRecordings.find((r) => r.id === recId);
      if (rec?.audioBlob && rec.audioBlob.size > 0) {
        const nextUrl = URL.createObjectURL(rec.audioBlob);
        inlineAudioUrlRef.current = nextUrl;
        setPreviewingAudioUrl(nextUrl);
        setPreviewingAudioId(recId);
        return;
      }
      if (rec?.audioBase64) {
        const mime = rec.mimeType || 'audio/wav';
        setPreviewingAudioUrl(
          rec.audioBase64.startsWith('data:') ? rec.audioBase64 : `data:${mime};base64,${rec.audioBase64}`,
        );
        setPreviewingAudioId(recId);
        return;
      }
      if (recId === '__uploaded__' && voiceoverAudioBuffer) {
        const channels = Array.from({length: voiceoverAudioBuffer.numberOfChannels}, (_, ch) =>
          voiceoverAudioBuffer.getChannelData(ch),
        );
        const wavBytes = encodeWavFromChannels(channels, voiceoverAudioBuffer.sampleRate);
        const blob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
        const nextUrl = URL.createObjectURL(blob);
        inlineAudioUrlRef.current = nextUrl;
        setPreviewingAudioUrl(nextUrl);
        setPreviewingAudioId(recId);
        return;
      }
      setInfoMsg(savedMediaCopy.noAudioMediaYet);
    },
    [previewingAudioId, revokeInlineAudioPreview, storedRecordings, voiceoverAudioBuffer, savedMediaCopy.noAudioMediaYet],
  );

  const handleDownloadSavedAudio = useCallback(
    (rec: StoredRecordingEntry) => {
      let url = '';
      let shouldRevoke = false;
      if (rec.audioBlob && rec.audioBlob.size > 0) {
        url = URL.createObjectURL(rec.audioBlob);
        shouldRevoke = true;
      } else if (rec.audioBase64) {
        const mime = rec.mimeType || 'audio/wav';
        url = rec.audioBase64.startsWith('data:') ? rec.audioBase64 : `data:${mime};base64,${rec.audioBase64}`;
      } else {
        setInfoMsg(savedMediaCopy.noAudioMediaYet);
        return;
      }
      const m = (rec.mimeType || '').toLowerCase();
      const ext = m.includes('webm') ? 'webm' : m.includes('mp3') || m.includes('mpeg') ? 'mp3' : 'wav';
      const safeName = (rec.title || 'voiceforge-take').replace(/[^\w\-. ]+/g, '_').trim() || 'voiceforge-take';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (shouldRevoke) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    },
    [savedMediaCopy.noAudioMediaYet],
  );

  const handleToggleSavedVideoPreview = useCallback(
    (proj: StoredVideoProject, preferredMode?: 'exported' | 'original') => {
      setErrorMsg('');
      if (!preferredMode && previewingVideoId === proj.id) {
        revokeInlineVideoPreview();
        return;
      }
      const hasExported = Boolean(proj.exportedVideoBlob && proj.exportedVideoBlob.size > 0);
      const hasOriginal = Boolean(proj.videoBlob && proj.videoBlob.size > 0);
      if (!hasExported && !hasOriginal) {
        setInfoMsg(savedMediaCopy.noVideoMediaYet);
        return;
      }
      const mode: 'exported' | 'original' =
        preferredMode === 'original' && hasOriginal
          ? 'original'
          : preferredMode === 'exported' && hasExported
            ? 'exported'
            : hasExported
              ? 'exported'
              : 'original';
      const blob = mode === 'exported' ? proj.exportedVideoBlob : proj.videoBlob;
      if (!blob) return;

      revokeInlineVideoPreview();
      const nextUrl = URL.createObjectURL(blob);
      inlineVideoUrlRef.current = nextUrl;
      setPreviewingVideoUrl(nextUrl);
      setPreviewingVideoMode(mode);
      setPreviewingVideoId(proj.id);
    },
    [previewingVideoId, revokeInlineVideoPreview, savedMediaCopy.noVideoMediaYet],
  );

  const handleDownloadSavedVideo = useCallback(
    (proj: StoredVideoProject) => {
      const useExported = Boolean(proj.exportedVideoBlob && proj.exportedVideoBlob.size > 0);
      const blob = useExported ? proj.exportedVideoBlob : proj.videoBlob;
      if (!blob || blob.size === 0) {
        setInfoMsg(savedMediaCopy.noVideoMediaYet);
        return;
      }
      const ext = useExported ? 'webm' : (proj.videoFileName.split('.').pop() || 'mp4');
      const safeName = (proj.title || proj.videoFileName || 'voiceforge-video')
        .replace(/[^\w\-. ]+/g, '_')
        .trim() || 'voiceforge-video';
      triggerBlobDownload(blob, `${safeName}.${ext}`);
    },
    [savedMediaCopy.noVideoMediaYet],
  );

  // Keep activeVideoUrlRef synced and revoke ONLY on true unmount so changing callbacks never kills preview blob
  useEffect(() => {
    activeVideoUrlRef.current = videoUrl;
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }
    };
  }, []);

  // Re-attach media element whenever videoUrl changes so saved projects trigger metadata & first frame immediately
  useEffect(() => {
    if (!videoUrl) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.load();
  }, [videoUrl]);

  // Cleanup non-video resources on unmount
  useEffect(() => {
    return () => {
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      revokeInlineAudioPreview();
      revokeInlineVideoPreview();
      stopPreviewAudio();
    };
  }, [stopPreviewAudio, revokeInlineAudioPreview, revokeInlineVideoPreview]);

  const handleAttachSfxMusicToVideo = useCallback(
    async (payload: {title: string; blob: Blob; mimeType: string}) => {
      setErrorMsg('');
      const ctx = new AudioContext();
      try {
        const ab = await payload.blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        stopPreviewAudio();
        setSelectedVoiceTakeId('');
        setVoiceoverAudioBuffer(decoded);
        setVoiceoverFileName(payload.title);
        const mono = decoded.getChannelData(0);
        setVoiceLipWindows(detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.015));
        setInfoMsg(
          tKey(uiLanguage, 'videoEditor.voiceoverAttached', {
            name: payload.title,
            duration: formatLocaleSeconds(uiLanguage, decoded.duration),
          }),
        );
      } catch {
        setErrorMsg(tKey(uiLanguage, 'videoEditor.errLoadVoiceTake'));
      } finally {
        void ctx.close().catch(() => {});
      }
    },
    [stopPreviewAudio, uiLanguage],
  );

  // Sync <video> element audio level & live WebAudio mix gains dynamically while playing
  useEffect(() => {
    if (dubbedGainRef.current) {
      dubbedGainRef.current.gain.value = dubbedVoiceMuted ? 0 : Math.max(0, dubbedVoiceVolume / 100);
    }
    if (backingGainRef.current) {
      backingGainRef.current.gain.value =
        voiceTrackMode === 'replace' && voiceoverAudioBuffer
          ? 0
          : stemEnabled && separatedStems
            ? 1
            : backgroundMusicMuted
              ? 0
              : Math.max(0, backgroundMusicVolume / 100);
    }
  }, [
    dubbedVoiceVolume,
    dubbedVoiceMuted,
    backgroundMusicVolume,
    backgroundMusicMuted,
    voiceTrackMode,
    voiceoverAudioBuffer,
    stemEnabled,
    separatedStems,
  ]);

  // Sync <video> element audio level dynamically for Mix vs Replace Audio preview
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const mixState = resolveVideoPreviewMixState({
      voiceTrackMode,
      hasVoiceover: Boolean(voiceoverAudioBuffer),
      hasSeparatedStems: Boolean(stemEnabled && separatedStems),
      backgroundMusicMuted,
      backgroundMusicVolume,
      originalVocalsMuted,
      originalVocalsVolume,
      isExporting,
    });
    vid.muted = mixState.muteVideoElement;
    vid.volume = mixState.nativeVideoVolume;
  }, [
    voiceTrackMode,
    voiceoverAudioBuffer,
    stemEnabled,
    separatedStems,
    backgroundMusicMuted,
    backgroundMusicVolume,
    originalVocalsMuted,
    originalVocalsVolume,
    isExporting,
    videoUrl,
  ]);

  // Decode Selected User Voiceover Take from Stored Recordings
  useEffect(() => {
    if (!selectedVoiceTakeId) {
      return;
    }

    const rec = storedRecordings.find((r) => r.id === selectedVoiceTakeId);
    if (!rec) {
      setVoiceoverAudioBuffer(null);
      setVoiceoverFileName('');
      setVoiceLipWindows([]);
      return;
    }

    let cancelled = false;
    const decodeVoiceTake = async () => {
      try {
        let ab: ArrayBuffer;
        if (rec.audioBlob) {
          ab = await rec.audioBlob.arrayBuffer();
        } else if (rec.audioBase64) {
          ab = base64ToBytes(rec.audioBase64).buffer as ArrayBuffer;
        } else {
          return;
        }
        const ctx = new AudioContext();
        try {
          const decoded = await ctx.decodeAudioData(ab.slice(0));
          if (!cancelled) {
            setVoiceoverAudioBuffer(decoded);
            setVoiceoverFileName(rec.title);
            const mono = decoded.getChannelData(0);
            const windows = detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.018);
            setVoiceLipWindows(windows);
          }
        } finally {
          void ctx.close();
        }
      } catch {
        if (!cancelled) setErrorMsg('Could not load this voice take for video playback.');
      }
    };

    void decodeVoiceTake();
    return () => {
      cancelled = true;
    };
  }, [selectedVoiceTakeId, storedRecordings]);

  // Push Timeline State for Undo
  const pushTimelineState = (newSegments: VideoSegment[]) => {
    setHistoryStack((prev) => [...prev.slice(-15), segments]);
    setFutureStack([]);
    setSegments(newSegments);
  };

  const handleUndoTimeline = () => {
    if (historyStack.length === 0) return;
    const previous = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, -1));
    setFutureStack((prev) => [segments, ...prev]);
    setSegments(previous);
    setInfoMsg('Undid timeline edit.');
  };

  const handleRedoTimeline = () => {
    if (futureStack.length === 0) return;
    const next = futureStack[0];
    setFutureStack((prev) => prev.slice(1));
    setHistoryStack((prev) => [...prev, segments]);
    setSegments(next);
    setInfoMsg('Redid timeline edit.');
  };

  // Video Import Handler
  const importVideoFile = async (file: File) => {
    setErrorMsg('');
    setInfoMsg('');

    const allowedExt = /\.(mp4|webm|mov|m4v|mkv)$/i;
    if (file.type && !file.type.startsWith('video/') && !allowedExt.test(file.name)) {
      setErrorMsg('Unsupported video format. Select an MP4, WebM, or MOV video file.');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('Selected video file is empty (0 bytes). Please choose a valid video clip.');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      setErrorMsg('Video file exceeds 180 MB limit.');
      return;
    }

    if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
    }
    preserveLoadedSegmentsRef.current = false;
    setMissingMediaNotice('');
    videoBlobRef.current = file;
    setActiveVideoBlob(file);
    const nextUrl = URL.createObjectURL(file);
    activeVideoUrlRef.current = nextUrl;
    setVideoUrl(nextUrl);
    setVideoFileName(file.name);
    setProjectTitle(`Edit: ${file.name.replace(/\.[^/.]+$/, '')}`);
    setSeparatedStems(null);

    // Decode backing audio to detect lip-movement envelope
    if (file.size <= MAX_AUDIO_DECODE_BYTES) {
      const ctx = new AudioContext();
      try {
        const ab = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        setBackingAudioBuffer(decoded);
        const dur = Math.max(0.5, decoded.duration);
        setVideoDurationSec(dur);
        const initialSeg: VideoSegment = {
          id: `seg-${Date.now()}`,
          name: 'Main Video',
          startSec: 0,
          endSec: dur,
          transitionType: 'crossfade',
          transitionDurationSec: 0.6,
          speed: 1.0,
        };
        setSegments([initialSeg]);
        setActiveSegmentIndex(0);

        // Detect dialogue/lip movement envelope from center/dialogue audio
        const mono = decoded.getChannelData(0);
        const lipWins = detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.015);
        setVideoLipWindows(lipWins);
      } catch {
        setBackingAudioBuffer(null);
      } finally {
        void ctx.close();
      }
    } else {
      setBackingAudioBuffer(null);
      setVideoLipWindows([]);
      setInfoMsg('Clip exceeds 60 MB audio-decode limit; Stem Separation and original audio export are disabled for this file.');
    }
  };

  useEffect(() => {
    if (!pendingVideoFile) return;
    void importVideoFile(pendingVideoFile).finally(() => {
      onPendingVideoConsumed?.();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingVideoFile]);

  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importVideoFile(file);
  };

  // Upload Custom Voiceover File (.wav / .mp3)
  const handleVoiceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    const ctx = new AudioContext();
    try {
      const ab = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      const mono = decoded.getChannelData(0);
      const audibility = inspectAudioBufferAudibility(mono, decoded.sampleRate);
      if (!audibility.isUsable) {
        setErrorMsg(
          formatLocalizedStudioError(
            audibility.isTooShort ? 'short_audio' : 'silent_audio',
            uiLanguage,
          ),
        );
        return;
      }
      setVoiceoverAudioBuffer(decoded);
      setVoiceoverFileName(file.name);
      setSelectedVoiceTakeId('');
      onSelectTakeId?.(null);
      const windows = detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.018);
      setVoiceLipWindows(windows);
      setInfoMsg(`Voiceover "${file.name}" attached (${decoded.duration.toFixed(1)}s).`);
    } catch (err) {
      setErrorMsg(
        formatLocalizedStudioError(
          'decode_failed',
          uiLanguage,
          err instanceof Error ? err.message : undefined,
        ),
      );
    } finally {
      void ctx.close();
    }
  };

  // CapCut Stem Separation
  const handleRunStemSeparation = async () => {
    if (!backingAudioBuffer) {
      setErrorMsg('Import a video clip first to separate vocals and music stems.');
      return;
    }
    setErrorMsg('');
    setIsSeparatingStems(true);
    try {
      const numCh = backingAudioBuffer.numberOfChannels;
      const left = backingAudioBuffer.getChannelData(0);
      const right = numCh > 1 ? backingAudioBuffer.getChannelData(1) : left;
      const result = separateVocalAndMusicStems([left, right], backingAudioBuffer.sampleRate);
      setSeparatedStems(result);
      setStemEnabled(true);
      setInfoMsg('Stem separation complete: Center dialogue and instrumental stems separated.');
      onAwardXp?.(15);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stem separation failed.');
    } finally {
      setIsSeparatingStems(false);
    }
  };

  const handleExportStemWav = (type: 'vocals' | 'instrumental') => {
    if (!separatedStems) return;
    setIsExportingStem(type);
    try {
      const targetChannels =
        type === 'vocals' ? separatedStems.vocalsChannels : separatedStems.instrumentalChannels;
      const limited = applyBrickwallLimiter(targetChannels, -1.5, separatedStems.sampleRate);
      const wavBytes = encodeWavFromChannels(limited, separatedStems.sampleRate);
      const blob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
      triggerBlobDownload(
        blob,
        `${videoFileName.replace(/\.[^/.]+$/, '') || 'video'}-${type}-stem.wav`,
      );
      setInfoMsg(`Exported ${type} stem (.WAV).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stem export failed.');
    } finally {
      setIsExportingStem(null);
    }
  };

  // Timeline Operations: Split / Cut, Trim, Reorder, Delete
  const handleSplitAtPlayhead = () => {
    const activeSec = playheadTimeRef.current;
    const step = resolveTimelineStep(segments, activeSec, videoDurationSec);
    const curSegIdx = step.segIndex >= 0 ? step.segIndex : activeSegmentIndex;
    const curSeg = segments[curSegIdx];
    if (!curSeg) return;

    const cutPoint = Number(step.sourceTimeSec.toFixed(2));
    if (cutPoint <= curSeg.startSec + 0.3 || cutPoint >= curSeg.endSec - 0.3) {
      setErrorMsg('Seek playhead to a position inside the clip (>0.3s from edges) to split.');
      return;
    }
    setErrorMsg('');

    const leftSeg: VideoSegment = {
      ...curSeg,
      id: `seg-${Date.now()}-a`,
      name: `${curSeg.name} (Part 1)`,
      endSec: cutPoint,
    };
    const rightSeg: VideoSegment = {
      ...curSeg,
      id: `seg-${Date.now()}-b`,
      name: `${curSeg.name} (Part 2)`,
      startSec: cutPoint,
      transitionType: 'crossfade',
      transitionDurationSec: 0.5,
    };

    const nextSegs = [...segments];
    nextSegs.splice(curSegIdx, 1, leftSeg, rightSeg);
    pushTimelineState(nextSegs);
    setActiveSegmentIndex(curSegIdx + 1);
    setInfoMsg(`Clip split at ${cutPoint.toFixed(2)}s into 2 segments.`);
  };

  const handleMoveSegment = (direction: 'left' | 'right', sourceIdx = activeSegmentIndex) => {
    if (
      sourceIdx < 0 ||
      sourceIdx >= segments.length ||
      (direction === 'left' && sourceIdx === 0) ||
      (direction === 'right' && sourceIdx === segments.length - 1)
    ) {
      return;
    }
    const targetIdx = direction === 'left' ? sourceIdx - 1 : sourceIdx + 1;
    const nextSegs = [...segments];
    const temp = nextSegs[sourceIdx];
    nextSegs[sourceIdx] = nextSegs[targetIdx];
    nextSegs[targetIdx] = temp;
    pushTimelineState(nextSegs);
    setActiveSegmentIndex(targetIdx);
    setInfoMsg(`Reordered clip ${direction === 'left' ? 'left' : 'right'}.`);
  };

  const handleDeleteSegment = (idx: number) => {
    if (segments.length <= 1) {
      setErrorMsg('Cannot delete the only remaining clip in the timeline.');
      return;
    }
    const nextSegs = segments.filter((_, i) => i !== idx);
    pushTimelineState(nextSegs);
    setActiveSegmentIndex(Math.max(0, idx - 1));
    setInfoMsg('Clip removed from timeline.');
  };

  const handleDuplicateSegment = (idx: number) => {
    const target = segments[idx];
    if (!target) return;
    const copy: VideoSegment = {
      ...target,
      id: `seg-${Date.now()}`,
      name: `${target.name} (Copy)`,
    };
    const nextSegs = [...segments];
    nextSegs.splice(idx + 1, 0, copy);
    pushTimelineState(nextSegs);
    setActiveSegmentIndex(idx + 1);
    setInfoMsg('Clip duplicated.');
  };

  // Sample lightweight visual frame motion across the video when backing audio is absent/silent
  const sampleVideoVisualMotionWindows = useCallback(
    async (videoEl: HTMLVideoElement, durationSec: number): Promise<LipActivityWindow[]> => {
      if (!videoEl || durationSec <= 0.3) return [];
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 45;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      if (!ctx) return [];

      const restoreTime = videoEl.currentTime;
      const wasPaused = videoEl.paused;
      if (!wasPaused) videoEl.pause();

      const sampleCount = Math.min(44, Math.max(16, Math.round(durationSec * 2)));
      const stepSec = durationSec / sampleCount;
      let prevFrame: Uint8ClampedArray | null = null;
      const energies: {t: number; energy: number}[] = [];

      const seekTo = (t: number) =>
        new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            videoEl.removeEventListener('seeked', done);
            resolve();
          };
          videoEl.addEventListener('seeked', done);
          videoEl.currentTime = Math.min(Math.max(0, t), Math.max(0, durationSec - 0.05));
          window.setTimeout(done, 250);
        });

      try {
        for (let i = 0; i < sampleCount; i++) {
          const t = i * stepSec;
          await seekTo(t);
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          if (prevFrame) {
            let diffSum = 0;
            const pixelCount = frame.length / 4;
            for (let p = 0; p < frame.length; p += 4) {
              const lumA = (frame[p] + frame[p + 1] + frame[p + 2]) / 3;
              const lumB = (prevFrame[p] + prevFrame[p + 1] + prevFrame[p + 2]) / 3;
              diffSum += Math.abs(lumA - lumB) / 255;
            }
            energies.push({t, energy: diffSum / Math.max(1, pixelCount)});
          }
          prevFrame = new Uint8ClampedArray(frame);
        }
      } finally {
        videoEl.currentTime = restoreTime;
      }

      if (energies.length === 0) return [];
      const avg = energies.reduce((s, e) => s + e.energy, 0) / energies.length;
      const threshold = Math.max(0.015, avg * 1.12);

      const windows: LipActivityWindow[] = [];
      let inBurst = false;
      let burstStart = 0;
      let peak = 0;

      for (const pt of energies) {
        if (pt.energy >= threshold) {
          if (!inBurst) {
            inBurst = true;
            burstStart = pt.t;
            peak = pt.energy;
          } else if (pt.energy > peak) {
            peak = pt.energy;
          }
        } else if (inBurst) {
          windows.push({
            startSec: Math.round(burstStart * 100) / 100,
            endSec: Math.round(pt.t * 100) / 100,
            peakRms: Math.round(Math.min(1, peak * 4) * 1000) / 1000,
          });
          inBurst = false;
        }
      }
      if (inBurst) {
        windows.push({
          startSec: Math.round(burstStart * 100) / 100,
          endSec: Math.round(durationSec * 100) / 100,
          peakRms: Math.round(Math.min(1, peak * 4) * 1000) / 1000,
        });
      }
      return windows;
    },
    [],
  );

  const handleDetectVideoLipMotionWindows = async () => {
    if (!videoUrl) {
      setErrorMsg('Import a video clip first to detect speech or visual lip motion windows.');
      return;
    }
    setErrorMsg('');
    setIsSamplingVisualMotion(true);
    try {
      if (backingAudioBuffer) {
        const audioWins = detectLipActivityWindows(
          backingAudioBuffer.getChannelData(0),
          backingAudioBuffer.sampleRate,
          0.05,
          0.015,
        );
        if (audioWins.length > 0) {
          setVideoLipWindows(audioWins);
          setInfoMsg(`Detected ${audioWins.length} speech/lip activity windows from video audio track.`);
          return;
        }
      }
      if (videoRef.current && videoDurationSec > 0) {
        const visualWins = await sampleVideoVisualMotionWindows(
          videoRef.current,
          videoDurationSec,
        );
        setVideoLipWindows(visualWins);
        setInfoMsg(
          visualWins.length > 0
            ? `Sampled ${visualWins.length} visual motion / mouth activity cues across video frames.`
            : 'No strong visual/audio motion bursts found — you can still nudge Sync Offset manually.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lip/motion detection failed.');
    } finally {
      setIsSamplingVisualMotion(false);
    }
  };

  const handleAiSceneAndDialogueCues = async () => {
    if (!videoUrl) {
      setErrorMsg('Import a video clip first to recognize AI scene & speech cues.');
      return;
    }
    if (!canRunVideoAi) {
      setErrorMsg(formatLocalizedStudioError('missing_ai_key', uiLanguage));
      return;
    }
    setErrorMsg('');
    setIsRecognizingVideoScene(true);
    try {
      let currentWindows = videoLipWindows;
      if (currentWindows.length === 0 && backingAudioBuffer) {
        currentWindows = detectLipActivityWindows(
          backingAudioBuffer.getChannelData(0),
          backingAudioBuffer.sampleRate,
          0.05,
          0.015,
        );
        setVideoLipWindows(currentWindows);
      }
      const extractedAudio = backingAudioBuffer
        ? extractMonoWavBase64FromVideo(backingAudioBuffer, 45)
        : undefined;
      const result = await detectVideoCues({
        fileName: videoFileName || 'video_clip.mp4',
        durationSec: Math.max(4, videoDurationSec || 12),
        language: uiLanguage || 'English',
        genre: 'Anime & Character Dubbing',
        audioBase64: extractedAudio?.audioBase64,
        audioMimeType: extractedAudio?.mimeType,
        detectedLipWindows: currentWindows,
      });
      setDetectedSceneSummary(result.sceneSummary || '');
      setDetectedAudioTranscript(result.detectedOriginalTranscript || '');
      if (result.lines.length > 0) {
        setCaptions(
          result.lines.map((line, idx) => ({
            id: line.id || `ai-cap-${idx}`,
            startSec: line.startSec,
            endSec: line.endSec,
            text: line.text,
          })),
        );
      }
      setInfoMsg(
        `AI recognized ${result.lines.length} timed scene cues (${result.modelUsed}) and updated Captions.`,
      );
      onAwardXp?.(20);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI scene recognition failed.');
    } finally {
      setIsRecognizingVideoScene(false);
    }
  };

  // AI Dialogue-to-Lip Timing Sync
  const handleRunAiLipSync = async () => {
    if (!voiceoverAudioBuffer) {
      setErrorMsg('Select or upload a voiceover take first to align dialogue to video lips.');
      return;
    }
    setIsAnalyzingLipSync(true);
    setErrorMsg('');

    try {
      let vWindows = videoLipWindows;
      if (vWindows.length === 0 && backingAudioBuffer) {
        vWindows = detectLipActivityWindows(
          backingAudioBuffer.getChannelData(0),
          backingAudioBuffer.sampleRate,
        );
        setVideoLipWindows(vWindows);
      }
      if (vWindows.length === 0 && videoRef.current && videoDurationSec > 0) {
        vWindows = await sampleVideoVisualMotionWindows(videoRef.current, videoDurationSec);
        setVideoLipWindows(vWindows);
      }

      let aWindows = voiceLipWindows;
      if (aWindows.length === 0) {
        aWindows = detectLipActivityWindows(
          voiceoverAudioBuffer.getChannelData(0),
          voiceoverAudioBuffer.sampleRate,
        );
        setVoiceLipWindows(aWindows);
      }

      const currentReport = computeLipAlignmentReport(
        vWindows,
        aWindows,
        syncOffsetMs,
        subtlePaceStretch,
      );
      const alignment = computeOptimalLipAlignment(vWindows, aWindows);
      const candidateReport = computeLipAlignmentReport(
        vWindows,
        aWindows,
        alignment.offsetMs,
        alignment.recommendedPace,
      );
      if (currentReport.overlapPct > candidateReport.overlapPct) {
        setLipSyncConfidence(currentReport.overlapPct);
        setInfoMsg(
          `Current alignment (${currentReport.overlapPct}% window overlap) is already better than auto-shift (${candidateReport.overlapPct}%) — kept your optimal timing.`,
        );
      } else {
        setSyncOffsetMs(alignment.offsetMs);
        setSubtlePaceStretch(alignment.recommendedPace);
        setLipSyncConfidence(alignment.confidence);
        setInfoMsg(
          `Auto Voice Timing / Audio Sync matched (${candidateReport.overlapPct}% window overlap): Offset ${alignment.offsetMs > 0 ? `+${alignment.offsetMs}` : alignment.offsetMs}ms · Pacing ${alignment.recommendedPace.toFixed(2)}x.`,
        );
      }
      onAwardXp?.(25);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto Voice Timing / Audio Sync analysis failed.');
    } finally {
      setIsAnalyzingLipSync(false);
    }
  };

  const handleAutoSnapLipCue = () => {
    if (videoLipWindows.length === 0 || !voiceoverAudioBuffer) {
      setErrorMsg('No detected lip-movement cues to snap to.');
      return;
    }
    const firstLipCue = videoLipWindows[0];
    const firstVoiceCue = voiceLipWindows[0]?.startSec ?? 0;
    const snapOffset = Math.max(
      -1200,
      Math.min(1200, Math.round((firstLipCue.startSec - firstVoiceCue) * 1000)),
    );
    setSyncOffsetMs(snapOffset);
    setInfoMsg(
      `Snapped voiceover start (${firstVoiceCue.toFixed(2)}s) to first video cue (${firstLipCue.startSec.toFixed(2)}s): ${snapOffset > 0 ? `+${snapOffset}` : snapOffset}ms.`,
    );
  };

  // Canvas Live Filter Rendering (Stackable 4 Effects simultaneously)
  const drawVideoFrameToCanvas = useCallback(
    (canvas: HTMLCanvasElement, video: HTMLVideoElement, timeSec: number, isPreview = true) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const scaleFactor = w / Math.max(1, canvasDimensions.width || w);

      // 3. Motion Shake calculation
      let shakeX = 0;
      let shakeY = 0;
      if (effects.shakeEnabled && effects.shakeIntensity > 0) {
        const freq = effects.shakeFrequency;
        const amp = effects.shakeIntensity;
        // Keyframe or sinusoidal shake
        shakeX = Math.sin(timeSec * freq * Math.PI * 2) * amp;
        shakeY = Math.cos(timeSec * freq * 1.3 * Math.PI * 2) * (amp * 0.7);
      }

      ctx.save();
      ctx.fillStyle = '#05070E';
      ctx.fillRect(0, 0, w, h);

      // Compute Aspect-Ratio Fit (contain letterbox vs cover center-crop)
      const vidW = video.videoWidth || w || 1280;
      const vidH = video.videoHeight || h || 720;
      const vidAspect = vidW / Math.max(1, vidH);
      const canvasAspect = w / Math.max(1, h);
      let sx = 0;
      let sy = 0;
      let sw = vidW;
      let sh = vidH;
      let dx = 0;
      let dy = 0;
      let dw = w;
      let dh = h;
      if (Math.abs(vidAspect - canvasAspect) > 0.01) {
        if (fitMode === 'cover') {
          if (vidAspect > canvasAspect) {
            sw = Math.round(vidH * canvasAspect);
            sx = Math.round((vidW - sw) / 2);
          } else {
            sh = Math.round(vidW / canvasAspect);
            sy = Math.round((vidH - sh) / 2);
          }
        } else {
          if (vidAspect > canvasAspect) {
            dh = Math.round(w / vidAspect);
            dy = Math.round((h - dh) / 2);
          } else {
            dw = Math.round(h * vidAspect);
            dx = Math.round((w - dw) / 2);
          }
        }
      }

      // Active segment cut transition envelope (supports primary + stacked secondary transition)
      const tlStep = resolveTimelineStep(segments, timeSec, videoDurationSec);
      const activeSeg = tlStep.segment;
      let flashAlpha = 0;
      let blackDipAlpha = 0;
      let transitionBlurPx = 0;
      let glitchOffset = 0;

      const applySingleTransition = (tType: TransitionType | undefined, ease: number) => {
        if (!tType || tType === 'none') return;
        if (tType === 'crossfade') {
          ctx.globalAlpha = Math.max(0.12, ease);
        } else if (tType === 'slide') {
          ctx.translate((1 - ease) * w * 0.28, 0);
        } else if (tType === 'slide_right') {
          ctx.translate(-(1 - ease) * w * 0.28, 0);
        } else if (tType === 'slide_up') {
          ctx.translate(0, (1 - ease) * h * 0.25);
        } else if (tType === 'zoom') {
          const scale = 1 + (1 - ease) * 0.24;
          ctx.translate(w / 2, h / 2);
          ctx.scale(scale, scale);
          ctx.translate(-w / 2, -h / 2);
        } else if (tType === 'zoom_out') {
          const scale = 0.78 + ease * 0.22;
          ctx.translate(w / 2, h / 2);
          ctx.scale(scale, scale);
          ctx.translate(-w / 2, -h / 2);
        } else if (tType === 'flash') {
          flashAlpha = Math.max(flashAlpha, (1 - ease) * 0.75);
        } else if (tType === 'black_dip') {
          blackDipAlpha = Math.max(blackDipAlpha, (1 - ease) * 0.88);
        } else if (tType === 'blur_in') {
          transitionBlurPx = Math.max(transitionBlurPx, Math.round((1 - ease) * 10));
        } else if (tType === 'spin') {
          const angle = (1 - ease) * 0.35;
          const scale = 0.88 + ease * 0.12;
          ctx.translate(w / 2, h / 2);
          ctx.rotate(angle);
          ctx.scale(scale, scale);
          ctx.translate(-w / 2, -h / 2);
        } else if (tType === 'wipe_left') {
          ctx.beginPath();
          ctx.rect(0, 0, Math.max(4, w * ease), h);
          ctx.clip();
        } else if (tType === 'glitch') {
          glitchOffset = Math.round((1 - ease) * 14 * Math.sin(ease * Math.PI * 6));
          ctx.translate(glitchOffset, 0);
        }
      };

      if (activeSeg && (activeSeg.transitionType !== 'none' || (activeSeg.secondaryTransitionType && activeSeg.secondaryTransitionType !== 'none'))) {
        const transDur = Math.max(0.15, activeSeg.transitionDurationSec || 0.5);
        const elapsed = tlStep.segLocalElapsedSec;
        if (elapsed >= 0 && elapsed < transDur) {
          const rawProg = Math.min(1, Math.max(0, elapsed / transDur));
          const ease = 1 - Math.pow(1 - rawProg, 3);
          applySingleTransition(activeSeg.transitionType, ease);
          applySingleTransition(activeSeg.secondaryTransitionType, ease);
        }
      }

      if (shakeX !== 0 || shakeY !== 0) {
        ctx.translate(shakeX, shakeY);
      }

      // 1. Color & Cinema Look + Sharpness punch + Blur (skip software filter when neutral)
      const baseContrast = effects.colorEnabled ? effects.contrast : 100;
      const sharpnessBoost = effects.colorEnabled && effects.sharpness > 0 ? effects.sharpness * 0.12 : 0;
      const contrast = Math.round(baseContrast + sharpnessBoost);
      const saturation = effects.colorEnabled ? effects.saturation : 100;
      const brightness = effects.colorEnabled ? effects.brightness : 100;
      const blur = Math.round((effects.blur + transitionBlurPx) * (isPreview ? scaleFactor : 1));

      if (contrast === 100 && saturation === 100 && brightness === 100 && blur === 0) {
        ctx.filter = 'none';
      } else {
        ctx.filter = `contrast(${contrast}%) saturate(${saturation}%) brightness(${brightness}%) blur(${blur}px)`;
      }
      ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);

      // 2. Glow / Bloom / Dreamy Highlight (cap blur radius during interactive preview to prevent CPU stalls)
      if (effects.glowEnabled && effects.glowIntensity > 0) {
        const previewGlowCap = isLowEndDevice ? 4 : 7;
        const glowBlurPx = isPreview
          ? Math.min(previewGlowCap, Math.max(1, Math.round(effects.glowRadius * scaleFactor)))
          : effects.glowRadius;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.filter = `blur(${glowBlurPx}px) brightness(130%)`;
        ctx.globalAlpha = effects.glowIntensity / 100;
        ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
        ctx.restore();
      }

      // Chromatic Glitch / Flash (aligned with active transform)
      if (effects.chromaticFlash || Math.abs(glitchOffset) > 1) {
        const shift = Math.abs(glitchOffset) > 1 ? glitchOffset : 4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.45;
        ctx.drawImage(video, sx, sy, sw, sh, dx + shift, dy, dw, dh);
        ctx.drawImage(video, sx, sy, sw, sh, dx - shift, dy, dw, dh);
        ctx.restore();
      }
      ctx.restore();

      if (flashAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      if (blackDipAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${blackDipAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Warmth / Temp Color Balance Overlay
      if (effects.colorEnabled && Math.abs(effects.warmth) >= 2) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        const alpha = Math.min(0.32, Math.abs(effects.warmth) / 110);
        ctx.fillStyle =
          effects.warmth > 0
            ? `rgba(245, 158, 11, ${alpha.toFixed(3)})`
            : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Teal-Orange Cinema LUT Grade Overlay (cached once on offscreen canvas)
      if (effects.colorEnabled && effects.tealOrange) {
        let lutCanvas = tealOrangeCacheRef.current;
        if (!lutCanvas) {
          lutCanvas = document.createElement('canvas');
          lutCanvas.width = 64;
          lutCanvas.height = 64;
          const lctx = lutCanvas.getContext('2d');
          if (lctx) {
            const lutGrad = lctx.createLinearGradient(0, 0, 64, 64);
            lutGrad.addColorStop(0, 'rgba(0, 168, 150, 0.18)'); // Teal shadows
            lutGrad.addColorStop(1, 'rgba(247, 127, 0, 0.18)'); // Orange highlights
            lctx.fillStyle = lutGrad;
            lctx.fillRect(0, 0, 64, 64);
          }
          tealOrangeCacheRef.current = lutCanvas;
        }
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.drawImage(lutCanvas, 0, 0, w, h);
        ctx.restore();
      }

      // 4. Vignette Darkness (cached offscreen radial bitmap so playback avoids recreating gradients per frame)
      if (effects.vignette > 0) {
        const vigKey = `${effects.vignette}`;
        let vigCache = vignetteCacheRef.current;
        if (!vigCache || vigCache.key !== vigKey) {
          const vc = document.createElement('canvas');
          vc.width = 256;
          vc.height = 256;
          const vctx = vc.getContext('2d');
          if (vctx) {
            const rad = vctx.createRadialGradient(128, 128, 256 * 0.28, 128, 128, 256 * 0.72);
            rad.addColorStop(0, 'rgba(0,0,0,0)');
            rad.addColorStop(1, `rgba(0,0,0,${effects.vignette / 100})`);
            vctx.fillStyle = rad;
            vctx.fillRect(0, 0, 256, 256);
          }
          vigCache = {key: vigKey, canvas: vc};
          vignetteCacheRef.current = vigCache;
        }
        ctx.drawImage(vigCache.canvas, 0, 0, w, h);
      }

      // Chromatic Glitch / Flash handled inside active transform block above

      // Burn Captions / Subtitles
      if (burnSubtitles) {
        const activeCap = captions.find(
          (c) => timeSec >= c.startSec && timeSec <= c.endSec,
        );
        if (activeCap) {
          const scaledFontSize = Math.max(11, Math.round(captionFontSize * scaleFactor));
          const marginY = Math.max(16, Math.round(36 * scaleFactor));
          ctx.save();
          ctx.font = `700 ${scaledFontSize}px "Montserrat", "Poppins", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';

          const text = activeCap.text;
          const textX = w / 2;
          const textY =
            captionPosition === 'top'
              ? scaledFontSize + marginY
              : captionPosition === 'center'
                ? h / 2 + scaledFontSize / 2
                : h - marginY;
          const metrics = ctx.measureText(text);
          const bgPad = Math.max(6, Math.round(12 * scaleFactor));

          // Subtitle box background
          ctx.fillStyle = captionStyle === 'white' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(0, 0, 0, 0.72)';
          ctx.beginPath();
          const rx = textX - metrics.width / 2 - bgPad;
          const ry = textY - scaledFontSize - bgPad / 2;
          const rw = metrics.width + bgPad * 2;
          const rh = scaledFontSize + bgPad + 4;
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(rx, ry, rw, rh, 6);
          } else {
            ctx.rect(rx, ry, rw, rh);
          }
          ctx.fill();

          // Subtitle stroke & fill
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 3;
          ctx.strokeText(text, textX, textY);
          ctx.fillStyle =
            captionStyle === 'white'
              ? '#FFFFFF'
              : captionStyle === 'cyan'
                ? '#67E8F9'
                : '#F59E0B';
          ctx.fillText(text, textX, textY);
          ctx.restore();
        }
      }
    },
    [effects, burnSubtitles, captions, captionFontSize, captionPosition, captionStyle, segments, fitMode, videoDurationSec, canvasDimensions.width, isLowEndDevice],
  );

  // Playback Loop for Canvas (drives real edited timeline at capped 25-30 FPS preview rate with zero per-frame React churn)
  useEffect(() => {
    const vid = videoRef.current;
    const canvas = previewCanvasRef.current;
    if (!vid || !canvas) return;

    if (!isPlaying) {
      playheadTimeRef.current = playheadTimeSec;
      drawVideoFrameToCanvas(canvas, vid, playheadTimeSec, true);
      return;
    }

    let rafId = 0;
    let lastFrameTs = performance.now();
    let lastCanvasDrawTs = 0;
    let curTimelineSec = playheadTimeRef.current;
    let lastSegId = '';
    const minFrameMs = isLowEndDevice ? 40 : 32;

    const renderLoop = (nowTs: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (nowTs - lastFrameTs) / 1000));
      lastFrameTs = nowTs;
      curTimelineSec += dt;

      const step = resolveTimelineStep(segments, curTimelineSec, videoDurationSec);
      if (curTimelineSec >= step.totalTimelineSec) {
        vid.pause();
        stopPreviewAudio();
        setIsPlaying(false);
        playheadTimeRef.current = step.totalTimelineSec;
        setPlayheadTimeSec(step.totalTimelineSec);
        drawVideoFrameToCanvas(canvas, vid, step.totalTimelineSec, true);
        return;
      }

      if (step.segment) {
        const targetRate = Math.max(0.25, Math.min(4, step.segment.speed || 1));
        if (Math.abs(vid.playbackRate - targetRate) > 0.02) {
          vid.playbackRate = targetRate;
        }
        if (step.segment.id !== lastSegId || Math.abs(vid.currentTime - step.sourceTimeSec) > 0.25) {
          lastSegId = step.segment.id;
          vid.currentTime = step.sourceTimeSec;
        }
      }

      playheadTimeRef.current = curTimelineSec;
      if (nowTs - lastCanvasDrawTs >= minFrameMs) {
        lastCanvasDrawTs = nowTs;
        drawVideoFrameToCanvas(canvas, vid, curTimelineSec, true);
      }

      // Update visible playhead clock + range scrubber via DOM refs directly without forcing full React re-render
      if (nowTs - lastPlayheadUiTsRef.current >= 100) {
        lastPlayheadUiTsRef.current = nowTs;
        if (playheadTextRef.current) {
          playheadTextRef.current.textContent = `${curTimelineSec.toFixed(2)}s`;
        }
        if (playheadRangeRef.current) {
          playheadRangeRef.current.value = String(curTimelineSec);
        }
      }

      // Infrequent 550ms React state sync for timeline labels without blocking canvas frames
      if (nowTs - lastPlayheadStateSyncTsRef.current >= 550) {
        lastPlayheadStateSyncTsRef.current = nowTs;
        setPlayheadTimeSec(curTimelineSec);
      }

      if (!vid.paused) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      setPlayheadTimeSec(playheadTimeRef.current);
    };
  }, [isPlaying, drawVideoFrameToCanvas, segments, videoDurationSec, isLowEndDevice]);

  // Redraw static canvas when scrubbed or effects change while paused
  useEffect(() => {
    if (isPlaying) return;
    const vid = videoRef.current;
    const canvas = previewCanvasRef.current;
    if (!vid || !canvas) return;
    playheadTimeRef.current = playheadTimeSec;
    drawVideoFrameToCanvas(canvas, vid, playheadTimeSec, true);
  }, [isPlaying, playheadTimeSec, drawVideoFrameToCanvas]);

  const decodeAndCacheTakeBuffer = async (takeId: string): Promise<AudioBuffer | null> => {
    const cached = segmentBufferCacheRef.current.get(takeId);
    if (cached) return cached;
    const rec = storedRecordings.find((r) => r.id === takeId);
    if (!rec) return null;
    const ctx = new AudioContext();
    try {
      let ab: ArrayBuffer | null = null;
      if (rec.audioBlob) ab = await rec.audioBlob.arrayBuffer();
      else if (rec.audioBase64) {
        ab = Uint8Array.from(atob(rec.audioBase64), (c) => c.charCodeAt(0)).buffer;
      }
      if (!ab) return null;
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      segmentBufferCacheRef.current.set(takeId, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      void ctx.close();
    }
  };

  const handleAddDialogueSegment = async () => {
    const fallbackTakeId = selectedVoiceTakeId || storedRecordings[0]?.id || '';
    if (!fallbackTakeId) {
      setErrorMsg('Record or upload at least one voice take before adding a dialogue segment.');
      return;
    }
    await decodeAndCacheTakeBuffer(fallbackTakeId);
    const nextIdx = dialogueSegments.length + 1;
    setDialogueSegments((prev) => [
      ...prev,
      {
        id: `dseg-${Date.now()}-${nextIdx}`,
        label: `Line ${nextIdx}`,
        startSec: Number(playheadTimeSec.toFixed(2)),
        takeId: fallbackTakeId,
        volumePct: 100,
        muted: false,
      },
    ]);
    setInfoMsg(`Added dialogue segment Line ${nextIdx} at ${playheadTimeSec.toFixed(2)}s.`);
  };

  const handlePreserveOriginalBgm = async () => {
    if (!backingAudioBuffer) {
      setErrorMsg('Import a video clip with audio first to preserve its BGM & ambience.');
      return;
    }
    if (!separatedStems) {
      await handleRunStemSeparation();
    }
    setStemEnabled(true);
    setVoiceTrackMode('layer');
    setOriginalVocalsMuted(true);
    setOriginalVocalsVolume(0);
    setBackgroundMusicMuted(false);
    setBackgroundMusicVolume(75);
    setAutoDuckBgm(true);
    setBgmPreserved(true);
    setInfoMsg('Original BGM & ambience preserved — original vocals muted automatically under your dubbing.');
  };

  const connectScheduledVoiceover = (
    ctx: BaseAudioContext,
    destination: AudioNode,
    startAtVideoSec = 0,
  ): AudioBufferSourceNode | null => {
    if (dialogueSegments.length > 0) {
      let firstNode: AudioBufferSourceNode | null = null;
      for (const seg of dialogueSegments) {
        if (seg.muted) continue;
        const buf =
          segmentBufferCacheRef.current.get(seg.takeId) ||
          (seg.takeId === selectedVoiceTakeId ? voiceoverAudioBuffer : null);
        if (!buf) continue;
        const segSrc = ctx.createBufferSource();
        segSrc.buffer = buf;
        const segSchedule = computeVoiceoverScheduleTiming(
          startAtVideoSec,
          Math.round(seg.startSec * 1000),
          buf.duration,
        );
        if (!segSchedule.shouldPlay) continue;
        const gain = ctx.createGain();
        gain.gain.value = dubbedVoiceMuted
          ? 0
          : Math.max(0, (dubbedVoiceVolume / 100) * (seg.volumePct / 100));
        segSrc.connect(gain);
        gain.connect(destination);
        segSrc.start(ctx.currentTime + segSchedule.startDelaySec, segSchedule.offsetIntoAudioSec);
        if (!firstNode) firstNode = segSrc;
      }
      return firstNode;
    }
    if (!voiceoverAudioBuffer) return null;
    const vSrc = ctx.createBufferSource();
    if (Math.abs(subtlePaceStretch - 1.0) > 0.02) {
      const stretched = processPitchAndPaceChannels(
        [voiceoverAudioBuffer.getChannelData(0)],
        0,
        subtlePaceStretch,
        voiceoverAudioBuffer.sampleRate,
      );
      const stretchedBuf = ctx.createBuffer(1, stretched[0].length, voiceoverAudioBuffer.sampleRate);
      stretchedBuf.copyToChannel(stretched[0], 0);
      vSrc.buffer = stretchedBuf;
    } else {
      vSrc.buffer = voiceoverAudioBuffer;
    }
    const schedule = computeVoiceoverScheduleTiming(
      startAtVideoSec,
      syncOffsetMs,
      vSrc.buffer.duration,
    );
    if (!schedule.shouldPlay) {
      return null;
    }
    const gain = ctx.createGain();
    gain.gain.value = dubbedVoiceMuted ? 0 : Math.max(0, dubbedVoiceVolume / 100);
    if (!isExporting) {
      dubbedGainRef.current = gain;
    }
    vSrc.connect(gain);
    gain.connect(destination);
    vSrc.start(ctx.currentTime + schedule.startDelaySec, schedule.offsetIntoAudioSec);
    return vSrc;
  };

  const connectBackingAudioForMix = (
    ctx: BaseAudioContext,
    destination: AudioNode,
    startAtVideoSec = 0,
  ): AudioBufferSourceNode | null => {
    if (!backingAudioBuffer) return null;
    if (voiceTrackMode === 'replace' && voiceoverAudioBuffer) return null;

    const musicSrc = ctx.createBufferSource();
    if (stemEnabled && separatedStems) {
      const syncedStemSettings: StemSeparatorSettings = {
        ...stemSettings,
        vocalGainPct: originalVocalsVolume,
        musicGainPct: backgroundMusicVolume,
        vocalMuted: originalVocalsMuted,
        musicMuted: backgroundMusicMuted,
      };
      const mixedStems = applyStemMixChannels(separatedStems, syncedStemSettings);
      const stemBuf = ctx.createBuffer(
        mixedStems.length,
        mixedStems[0].length,
        separatedStems.sampleRate,
      );
      for (let c = 0; c < mixedStems.length; c++) {
        stemBuf.copyToChannel(mixedStems[c], c);
      }
      musicSrc.buffer = stemBuf;
      const bGain = ctx.createGain();
      bGain.gain.value = 1;
      if (!isExporting) {
        backingGainRef.current = bGain;
      }
      if (autoDuckBgm && voiceLipWindows.length > 0 && !backgroundMusicMuted) {
        const duckFloor = 0.22;
        const offsetSec = syncOffsetMs / 1000;
        const now = ctx.currentTime;
        bGain.gain.setValueAtTime(1, now);
        for (const win of voiceLipWindows) {
          const s = win.startSec + offsetSec - startAtVideoSec;
          const e = win.endSec + offsetSec - startAtVideoSec;
          if (e <= 0) continue;
          const startAt = now + Math.max(0, s);
          const endAt = now + Math.max(0.05, e);
          bGain.gain.linearRampToValueAtTime(1, Math.max(now, startAt - 0.12));
          bGain.gain.linearRampToValueAtTime(duckFloor, startAt + 0.04);
          bGain.gain.setValueAtTime(duckFloor, endAt);
          bGain.gain.linearRampToValueAtTime(1, endAt + 0.25);
        }
      }
      musicSrc.connect(bGain);
      bGain.connect(destination);
    } else {
      musicSrc.buffer = backingAudioBuffer;
      const bGain = ctx.createGain();
      const baseVol = backgroundMusicMuted ? 0 : Math.max(0, backgroundMusicVolume / 100);
      bGain.gain.value = baseVol;
      if (!isExporting) {
        backingGainRef.current = bGain;
      }
      if (autoDuckBgm && voiceLipWindows.length > 0 && baseVol > 0) {
        const duckVol = baseVol * 0.22;
        const offsetSec = syncOffsetMs / 1000;
        const now = ctx.currentTime;
        bGain.gain.setValueAtTime(baseVol, now);
        for (const win of voiceLipWindows) {
          const s = win.startSec + offsetSec - startAtVideoSec;
          const e = win.endSec + offsetSec - startAtVideoSec;
          if (e <= 0) continue;
          const startAt = now + Math.max(0, s);
          const endAt = now + Math.max(0.05, e);
          bGain.gain.linearRampToValueAtTime(baseVol, Math.max(now, startAt - 0.12));
          bGain.gain.linearRampToValueAtTime(duckVol, startAt + 0.04);
          bGain.gain.setValueAtTime(duckVol, endAt);
          bGain.gain.linearRampToValueAtTime(baseVol, endAt + 0.25);
        }
      }
      musicSrc.connect(bGain);
      bGain.connect(destination);
    }
    const safeOffset = Math.max(0, Math.min(Math.max(0, musicSrc.buffer.duration - 0.05), startAtVideoSec));
    musicSrc.start(ctx.currentTime, safeOffset);
    return musicSrc;
  };

  // Master Playback Toggle
  const handleTogglePlay = async () => {
    const vid = videoRef.current;
    if (!vid) return;

    if (isPlaying) {
      vid.pause();
      stopPreviewAudio();
      setIsPlaying(false);
    } else {
      try {
        stopPreviewAudio();
        const curPlayhead =
          playheadTimeRef.current >= totalTimelineDuration - 0.1
            ? 0
            : playheadTimeRef.current || 0;
        if (curPlayhead === 0) {
          playheadTimeRef.current = 0;
          setPlayheadTimeSec(0);
        }
        const step = resolveTimelineStep(segments, curPlayhead, videoDurationSec);
        vid.currentTime = step.sourceTimeSec;
        vid.playbackRate = Math.max(0.25, Math.min(4, step.segment?.speed || 1));
        const mixState = resolveVideoPreviewMixState({
          voiceTrackMode,
          hasVoiceover: Boolean(voiceoverAudioBuffer),
          hasSeparatedStems: Boolean(stemEnabled && separatedStems),
          backgroundMusicMuted,
          backgroundMusicVolume,
          originalVocalsMuted,
          originalVocalsVolume,
          isExporting: false,
        });
        // Never leave the video silent when WebAudio backing isn't decoded yet
        const canUseWebAudioBacking = Boolean(mixState.useWebAudioBacking && backingAudioBuffer);
        vid.muted = canUseWebAudioBacking ? true : mixState.muteVideoElement;
        vid.volume = canUseWebAudioBacking
          ? 0
          : Math.max(0, Math.min(1, mixState.nativeVideoVolume || (voiceTrackMode === 'replace' && voiceoverAudioBuffer ? 0 : 1)));
        await vid.play();
        setIsPlaying(true);
        if (voiceoverAudioBuffer || canUseWebAudioBacking) {
          const ctx = new AudioContext();
          audioContextRef.current = ctx;
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          if (voiceoverAudioBuffer) {
            dubbedSourceRef.current = connectScheduledVoiceover(ctx, ctx.destination, curPlayhead);
          }
          if (canUseWebAudioBacking) {
            backingSourceRef.current = connectBackingAudioForMix(ctx, ctx.destination, curPlayhead);
          }
        }
      } catch {
        stopPreviewAudio();
        setErrorMsg('Video playback could not start. Tap play again.');
      }
    }
  };

  // Export Dubbed Audio Mix (.WAV)
  const handleExportMasterWav = async () => {
    if (!voiceoverAudioBuffer && dialogueSegments.length === 0 && !backingAudioBuffer) {
      setErrorMsg('Load a video or dubbed voiceover before exporting .WAV audio.');
      return;
    }
    setErrorMsg('');
    setInfoMsg('Rendering master dubbed .WAV mix...');
    try {
      const sampleRate = 44100;
      const dur = Math.max(1, totalTimelineDuration || voiceoverAudioBuffer?.duration || 5);
      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as unknown as {webkitOfflineAudioContext?: typeof OfflineAudioContext})
          .webkitOfflineAudioContext;
      const offCtx = new OfflineCtx(2, Math.ceil(sampleRate * dur), sampleRate);
      connectBackingAudioForMix(offCtx, offCtx.destination, 0);
      connectScheduledVoiceover(offCtx, offCtx.destination, 0);
      const rendered = await offCtx.startRendering();
      const chs = Array.from({length: rendered.numberOfChannels}, (_, i) => rendered.getChannelData(i));
      const wavBytes = encodeWavFromChannels(chs, rendered.sampleRate);
      const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
      triggerBlobDownload(
        wavBlob,
        `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-dubbed-mix-${Date.now()}.wav`,
      );
      setInfoMsg('Exported master dubbed audio mix as .WAV.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'WAV mix export failed.');
    }
  };

  // Full-Duration Video Export (MP4 when supported by browser, WebM fallback)
  const handleExportFullVideo = async (preferredFormat: 'auto' | 'mp4' | 'webm' = 'auto') => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) {
      setErrorMsg('Import a video clip first before exporting.');
      return;
    }

    stopPreviewAudio();
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgressPct(5);
    setExportStatus('Setting up audio mix & canvas video encoder...');
    setErrorMsg('');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvasDimensions.width || 1280;
      canvas.height = canvasDimensions.height || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable.');

      const mixCtx = new AudioContext();
      let stream: MediaStream | null = null;
      let combinedStream: MediaStream | null = null;
      let exportedMasterBlob: Blob | null = null;
      try {
        if (mixCtx.state === 'suspended') {
          await mixCtx.resume();
        }
        const dest = mixCtx.createMediaStreamDestination();

        // Bus 1: Original / Stem-Separated Video Audio (omitted when Replace Video Audio mode is active)
        connectBackingAudioForMix(mixCtx, dest, 0);

        // Bus 2: Synchronized Voiceover Take
        connectScheduledVoiceover(mixCtx, dest, 0);

        stream = canvas.captureStream(30);
        combinedStream = new MediaStream([
          ...stream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);

        const mp4Mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'].find((m) =>
          MediaRecorder.isTypeSupported(m),
        );
        const wantMp4 = preferredFormat === 'mp4' && Boolean(mp4Mime);
        const recorderMime = wantMp4
          ? mp4Mime!
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm';
        const outExt = wantMp4 ? 'mp4' : 'webm';
        const recorder = new MediaRecorder(combinedStream, {mimeType: recorderMime});
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        exportedMasterBlob = await new Promise<Blob>((resolve, reject) => {
          let rafId = 0;
          let finished = false;
          const totalDurSec = totalTimelineDuration;
          let startWallTs = 0;
          let lastSegId = '';

          const finish = () => {
            if (finished) return;
            finished = true;
            if (recorder.state !== 'inactive') recorder.stop();
            vid.pause();
          };

          recorder.onstop = () => {
            cancelAnimationFrame(rafId);
            const outBlob = new Blob(chunks, {type: wantMp4 ? 'video/mp4' : 'video/webm'});
            triggerBlobDownload(
              outBlob,
              `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-master-dub-${Date.now()}.${outExt}`,
            );
            resolve(outBlob);
          };

          recorder.onerror = (e) => {
            cancelAnimationFrame(rafId);
            reject(e);
          };

          let lastExportUiTs = 0;
          const drawLoop = (nowTs: number) => {
            if (!startWallTs) startWallTs = nowTs;
            const tlTime = (nowTs - startWallTs) / 1000;
            if (tlTime >= totalDurSec) {
              drawVideoFrameToCanvas(canvas, vid, totalDurSec, false);
              finish();
              return;
            }
            const step = resolveTimelineStep(segments, tlTime, totalDurSec);
            if (step.segment) {
              const spd = Math.max(0.25, Math.min(4, step.segment.speed || 1));
              if (Math.abs(vid.playbackRate - spd) > 0.02) {
                vid.playbackRate = spd;
              }
              if (step.segment.id !== lastSegId || Math.abs(vid.currentTime - step.sourceTimeSec) > 0.25) {
                lastSegId = step.segment.id;
                vid.currentTime = step.sourceTimeSec;
              }
            }
            drawVideoFrameToCanvas(canvas, vid, tlTime, false);
            if (nowTs - lastExportUiTs >= 180) {
              lastExportUiTs = nowTs;
              const pct = Math.min(99, Math.round((tlTime / Math.max(0.1, totalDurSec)) * 100));
              setExportProgressPct(pct);
              setExportStatus(`Rendering ${tlTime.toFixed(1)}s / ${totalDurSec.toFixed(1)}s (${pct}%)...`);
            }

            if (!finished) {
              rafId = requestAnimationFrame(drawLoop);
            }
          };

          const firstStep = resolveTimelineStep(segments, 0, totalDurSec);
          vid.muted = true;
          vid.currentTime = firstStep.sourceTimeSec;
          vid.playbackRate = Math.max(0.25, Math.min(4, firstStep.segment?.speed || 1));
          recorder.start();
          rafId = requestAnimationFrame(drawLoop);
          void vid.play().catch(() => {});

          window.setTimeout(finish, Math.round(totalDurSec * 1000) + 900);
        });
      } finally {
        stream?.getTracks().forEach((tr) => tr.stop());
        combinedStream?.getTracks().forEach((tr) => tr.stop());
        if (mixCtx.state !== 'closed') {
          void mixCtx.close();
        }
      }

      if (exportedMasterBlob && exportedMasterBlob.size > 0 && exportedMasterBlob.size <= MAX_IDB_EXPORT_VIDEO_BYTES) {
        const exportProj = buildCurrentProjectPayload({
          exportedVideoBlob: exportedMasterBlob,
          exportedMimeType: exportedMasterBlob.type || 'video/webm',
          exportedAt: new Date().toISOString(),
        });
        const exportSaveRes = await saveVideoProjectToIdb(exportProj);
        if (exportSaveRes.ok) {
          setCurrentProjectId(exportProj.id);
          const projs = await loadVideoProjectsFromIdb();
          setSavedProjects(projs);
        }
      }

      setExportProgressPct(100);
      setExportStatus('Full-duration master video (.webm) rendered and downloaded.');
      onAwardXp?.(35);
    } catch {
      setErrorMsg('Could not finish exporting the video. Please try again.');
    } finally {
      setIsExporting(false);
      // Restore preview video element & visible canvas frame cleanly after export finishes
      try {
        vid.pause();
        vid.muted = false;
        vid.playbackRate = 1;
        playheadTimeRef.current = 0;
        setPlayheadTimeSec(0);
        const safePreviewSec = Math.min(0.12, Math.max(0, (vid.duration || videoDurationSec || 1) * 0.02));
        const redrawOnSeek = () => {
          const previewCanvas = previewCanvasRef.current;
          if (previewCanvas) {
            drawVideoFrameToCanvas(previewCanvas, vid, safePreviewSec);
          }
        };
        vid.addEventListener('seeked', redrawOnSeek, {once: true});
        vid.currentTime = safePreviewSec;
      } catch {
        // ignore video reset errors
      }
    }
  };

  const handleExportSrt = () => {
    if (captions.length === 0) {
      setErrorMsg('Add at least one caption cue before exporting .SRT subtitles.');
      return;
    }
    const srtContent = captions
      .map(
        (cap, i) =>
          `${i + 1}\n${formatSrtTimestamp(cap.startSec)} --> ${formatSrtTimestamp(cap.endSec)}\n${cap.text.trim()}\n`,
      )
      .join('\n');
    const blob = new Blob([srtContent], {type: 'text/plain;charset=utf-8'});
    triggerBlobDownload(
      blob,
      `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-captions.srt`,
    );
    setInfoMsg(`Exported ${captions.length} caption cues as .SRT.`);
  };

  const handleExportVtt = () => {
    if (captions.length === 0) {
      setErrorMsg('Add at least one caption cue before exporting .VTT subtitles.');
      return;
    }
    const vttBody = captions
      .map(
        (cap, i) =>
          `${i + 1}\n${formatVttTimestamp(cap.startSec)} --> ${formatVttTimestamp(cap.endSec)}\n${cap.text.trim()}\n`,
      )
      .join('\n');
    const blob = new Blob([`WEBVTT\n\n${vttBody}`], {type: 'text/vtt;charset=utf-8'});
    triggerBlobDownload(
      blob,
      `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-captions.vtt`,
    );
    setInfoMsg(`Exported ${captions.length} caption cues as .VTT.`);
  };

  const handleAutoDetectCaptionCues = () => {
    const useVoice = voiceLipWindows.length > 0;
    let sourceWindows = useVoice ? voiceLipWindows : videoLipWindows;
    if (sourceWindows.length === 0 && (voiceoverAudioBuffer || backingAudioBuffer)) {
      const buf = voiceoverAudioBuffer || backingAudioBuffer!;
      const mono = buf.getChannelData(0);
      sourceWindows = detectLipActivityWindows(mono, buf.sampleRate, 0.05, 0.016);
      if (voiceoverAudioBuffer) setVoiceLipWindows(sourceWindows);
      else setVideoLipWindows(sourceWindows);
    }
    if (sourceWindows.length === 0) {
      setErrorMsg('No speech phrases detected yet. Upload a video or pair a dubbed voice track first.');
      return;
    }
    const offsetSec = useVoice ? syncOffsetMs / 1000 : 0;
    const generated: VideoCaption[] = sourceWindows.slice(0, 40).map((win, idx) => ({
      id: `cap-auto-${Date.now()}-${idx}`,
      startSec: Number(Math.max(0, win.startSec + offsetSec).toFixed(2)),
      endSec: Number(Math.max(0.2, win.endSec + offsetSec).toFixed(2)),
      text: `Line ${idx + 1} — edit dialogue`,
    }));
    setCaptions(generated);
    setBurnSubtitles(true);
    setInfoMsg(`Auto-detected ${generated.length} offline caption cues from audio track. Edit the text and export .SRT / .VTT!`);
  };

  const handleTranslateCaptions = async () => {
    if (captions.length === 0) {
      setErrorMsg('Add or auto-detect at least one caption cue before translating.');
      return;
    }
    setIsTranslatingCaptions(true);
    setErrorMsg('');
    try {
      const result = await translateScriptLines({
        lines: captions.map((c) => ({
          id: c.id,
          speaker: 'Speaker',
          text: c.text,
          emotionCue: 'Natural',
          startSec: c.startSec,
          endSec: c.endSec,
        })),
        fromLanguage: 'Auto-detected language',
        toLanguage: captionTargetLang,
        genreName: 'Video Subtitles',
      });
      setCaptions(
        result.lines.map((l) => ({
          id: l.id,
          startSec: l.startSec,
          endSec: l.endSec,
          text: l.text,
        })),
      );
      setInfoMsg(`Translated ${result.lines.length} captions to ${captionTargetLang} (timing preserved).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Caption translation failed. Check your BYOK API key in Settings.',
      );
    } finally {
      setIsTranslatingCaptions(false);
    }
  };

  const handleGrabThumbnailPng = () => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) {
      setErrorMsg('Upload a video clip first before capturing a thumbnail frame.');
      return;
    }
    try {
      const capSec = playheadTimeRef.current;
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = canvasDimensions.width || 1280;
      thumbCanvas.height = canvasDimensions.height || 720;
      drawVideoFrameToCanvas(thumbCanvas, vid, capSec, false);
      thumbCanvas.toBlob((blob) => {
        if (!blob) {
          setErrorMsg('Could not capture frame thumbnail. Try seeking slightly forward.');
          return;
        }
        triggerBlobDownload(
          blob,
          `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-thumbnail.png`,
        );
        setInfoMsg(`Saved thumbnail frame (.PNG) at ${capSec.toFixed(1)}s.`);
      }, 'image/png');
    } catch {
      setErrorMsg('Could not capture thumbnail frame.');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && videoUrl) {
        e.preventDefault();
        void handleTogglePlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndoTimeline();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const buildCurrentProjectPayload = (extra: Partial<StoredVideoProject> = {}): StoredVideoProject => {
    const existing = savedProjects.find((p) => p.id === currentProjectId);
    const sourceBlob =
      videoBlobRef.current && videoBlobRef.current.size <= MAX_IDB_SOURCE_VIDEO_BYTES
        ? videoBlobRef.current
        : existing?.videoBlob;
    return {
      id: currentProjectId || `proj-${Date.now()}`,
      title: projectTitle,
      videoFileName: videoFileName || 'video.mp4',
      updatedAt: new Date().toISOString(),
      durationSec: Math.max(0.5, totalTimelineDuration || videoDurationSec || 1),
      videoBlob: sourceBlob,
      videoMimeType:
        videoBlobRef.current && videoBlobRef.current.size <= MAX_IDB_SOURCE_VIDEO_BYTES
          ? videoBlobRef.current.type || 'video/mp4'
          : existing?.videoMimeType,
      exportedVideoBlob: existing?.exportedVideoBlob,
      exportedMimeType: existing?.exportedMimeType,
      exportedAt: existing?.exportedAt,
      segments,
      effects: {
        ...effects,
        shakeFrequency: effects.shakeFrequency,
      },
      audioMix: {
        dubbedVoiceVolume,
        originalVocalsVolume,
        backgroundMusicVolume,
        syncOffsetMs,
        voiceTakeId: selectedVoiceTakeId,
      },
      captions,
      burnSubtitles,
      ...extra,
    };
  };

  // Save Project to IndexedDB
  const handleSaveProject = async () => {
    const proj = buildCurrentProjectPayload();
    let res = await saveVideoProjectToIdb(proj);
    if (!res.ok && res.quotaExceeded && proj.videoBlob) {
      res = await saveVideoProjectToIdb({...proj, videoBlob: undefined, videoMimeType: undefined});
    }
    if (res.ok) {
      setCurrentProjectId(proj.id);
      const projs = await loadVideoProjectsFromIdb();
      setSavedProjects(projs);
      setInfoMsg(tKey(uiLanguage, 'videoEditor.projectSaved', {title: projectTitle}));
      onAwardXp?.(10);
    } else {
      setErrorMsg(tKey(uiLanguage, 'videoEditor.projectSaveFailed', {error: res.error || ''}));
    }
  };

  const handleLoadProject = useCallback((proj: StoredVideoProject) => {
    stopPreviewAudio();
    setIsPlaying(false);
    playheadTimeRef.current = 0;
    setPlayheadTimeSec(0);
    setErrorMsg('');

    setCurrentProjectId(proj.id);
    setProjectTitle(proj.title);
    setVideoFileName(proj.videoFileName || '');
    const loadedSegs = proj.segments.map((s, idx) => ({
      id: s.id || `seg-${idx}`,
      name: s.name || `Clip ${idx + 1}`,
      startSec: s.startSec,
      endSec: s.endSec,
      transitionType: s.transitionType,
      transitionDurationSec: s.transitionDurationSec,
      speed: s.speed || 1.0,
    }));
    preserveLoadedSegmentsRef.current = loadedSegs.length > 0;
    setSegments(loadedSegs);
    setActiveSegmentIndex(0);
    setEffects((prev) => ({...prev, ...proj.effects}));
    setDubbedVoiceVolume(proj.audioMix.dubbedVoiceVolume);
    setOriginalVocalsVolume(proj.audioMix.originalVocalsVolume);
    setBackgroundMusicVolume(proj.audioMix.backgroundMusicVolume);
    setSyncOffsetMs(proj.audioMix.syncOffsetMs);
    if (proj.audioMix.voiceTakeId) setSelectedVoiceTakeId(proj.audioMix.voiceTakeId);
    setCaptions(proj.captions || []);
    setBurnSubtitles(proj.burnSubtitles);
    if (proj.durationSec && proj.durationSec > 0) {
      setVideoDurationSec(proj.durationSec);
    }

    const mediaBlob = proj.videoBlob || proj.exportedVideoBlob;
    if (mediaBlob && mediaBlob.size > 0) {
      if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
      }
      videoBlobRef.current = mediaBlob;
      setActiveVideoBlob(mediaBlob);
      const nextUrl = URL.createObjectURL(mediaBlob);
      activeVideoUrlRef.current = nextUrl;
      setMissingMediaNotice('');
      setVideoUrl(nextUrl);
      if (mediaBlob.size <= MAX_AUDIO_DECODE_BYTES) {
        const ctx = new AudioContext();
        void mediaBlob
          .arrayBuffer()
          .then((ab) => ctx.decodeAudioData(ab.slice(0)))
          .then((decoded) => {
            setBackingAudioBuffer(decoded);
            setVideoDurationSec(Math.max(0.5, decoded.duration));
            const mono = decoded.getChannelData(0);
            setVideoLipWindows(detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.015));
          })
          .catch(() => {
            setBackingAudioBuffer(null);
          })
          .finally(() => {
            void ctx.close();
          });
      }
      setInfoMsg(tKey(uiLanguage, 'videoEditor.projectLoaded', {title: proj.title}));
      return;
    }

    if (proj.remoteVideoUrl && proj.remoteVideoUrl.trim()) {
      if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
      }
      videoBlobRef.current = null;
      setActiveVideoBlob(null);
      activeVideoUrlRef.current = proj.remoteVideoUrl.trim();
      setMissingMediaNotice('');
      setVideoUrl(proj.remoteVideoUrl.trim());
      setInfoMsg(tKey(uiLanguage, 'videoEditor.projectLoaded', {title: proj.title}));
      return;
    }

    // No cached blob or remote URL — clear stale preview and display calm re-upload notice
    if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
    }
    activeVideoUrlRef.current = null;
    videoBlobRef.current = null;
    setActiveVideoBlob(null);
    setVideoUrl(null);
    setBackingAudioBuffer(null);
    const fallbackNotice = `Saved timeline "${proj.title}" has no cached video clip (or its local preview expired). Click "+ Upload Video" below to attach "${proj.videoFileName || 'your video'}" and restore the preview.`;
    setMissingMediaNotice(fallbackNotice);
    setInfoMsg(`${tKey(uiLanguage, 'videoEditor.projectLoaded', {title: proj.title})} — re-upload "${proj.videoFileName || 'video'}" to preview.`);
  }, [uiLanguage, stopPreviewAudio]);

  // Auto-load project when navigated here from Progress -> Saved Videos Vault
  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    void loadVideoProjectsFromIdb().then((projs) => {
      if (cancelled) return;
      setSavedProjects(projs);
      const found = projs.find((p) => p.id === selectedProjectId);
      if (found) {
        handleLoadProject(found);
      }
      onProjectLoadedFromExternal?.();
    });
    return () => {
      cancelled = true;
    };
  }, [selectedProjectId, handleLoadProject, onProjectLoadedFromExternal]);

  const handleDeleteProject = async (id: string) => {
    await deleteVideoProjectFromIdb(id);
    const projs = await loadVideoProjectsFromIdb();
    setSavedProjects(projs);
    if (currentProjectId === id) setCurrentProjectId('');
    setInfoMsg(tKey(uiLanguage, 'videoEditor.projectDeleted'));
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      {/* Top Studio Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div className="vf-text-plate-compact inline-block">
          <div className={`${pageTypo.kickerClass} text-[11px] inline-flex items-center gap-2`}>
            <Film className="w-4 h-4 shrink-0 text-amber-300" />
            <span>{t.videoEditorTitle}</span>
          </div>
          <h1 className={`${pageTypo.pageHeroClass} text-2xl sm:text-4xl font-bold mt-1`}>
            {projectTitle === 'Voice & Dub Forge Video Edit'
              ? tKey(uiLanguage, 'videoEditor.defaultEditTitle')
              : projectTitle}
          </h1>
          <p className={`${pageTypo.bodyClass} text-xs leading-relaxed mt-0.5`}>
            {t.videoEditorSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={videoInputRef}
            id="video-editor-upload"
            name="videoEditorUpload"
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            aria-label={tKey(uiLanguage, 'videoEditor.uploadVideoAria')}
            onChange={(e) => void handleVideoFileSelected(e)}
            className="hidden"
          />
          <Tactile3DButton
            type="button"
            data-guide="upload-video-btn-top"
            icon="film"
            iconSize="xs"
            variant="amber"
            onClick={() => videoInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap"
          >
            <span>
              {videoFileName
                ? tKey(uiLanguage, 'videoEditor.replaceVideoBtn')
                : tKey(uiLanguage, 'videoEditor.uploadVideoBtn')}
            </span>
          </Tactile3DButton>

          <Tactile3DButton
            type="button"
            icon="projects"
            iconSize="xs"
            variant="dark"
            onClick={() => void handleSaveProject()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap"
          >
            <span>{tKey(uiLanguage, 'videoEditor.saveProjectBtn')}</span>
          </Tactile3DButton>

          <Tactile3DButton
            type="button"
            data-guide="export-btn"
            icon={isExporting ? undefined : 'video'}
            iconSize="xs"
            variant="dark"
            vfxTone="emerald"
            disabled={isExporting || !videoUrl}
            onClick={() => void handleExportFullVideo('mp4')}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg !border-emerald-500/55 !text-emerald-200 hover:!border-emerald-400 px-3.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>
                  {tKey(uiLanguage, 'videoEditor.exportingPctBtn', {
                    pct: formatLocalePercent(uiLanguage, exportProgressPct),
                  })}
                </span>
              </>
            ) : (
              <span>Export Video (MP4 / WebM)</span>
            )}
          </Tactile3DButton>
          <button
            type="button"
            disabled={isExporting || (!videoUrl && !voiceoverAudioBuffer && dialogueSegments.length === 0)}
            onClick={() => void handleExportMasterWav()}
            className="min-h-[40px] rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-2 text-xs font-bold text-cyan-100 disabled:opacity-40 whitespace-nowrap"
          >
            Export .WAV
          </button>
          <button
            type="button"
            disabled={captions.length === 0}
            onClick={handleExportSrt}
            className="min-h-[40px] rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-bold text-amber-100 disabled:opacity-40 whitespace-nowrap"
          >
            Export .SRT
          </button>
        </div>
      </div>

      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Upload Video', hint: 'MP4 / WebM / MOV', active: !videoUrl},
          {num: 2, label: 'Add Voice, Cuts & FX', active: Boolean(videoUrl)},
          {num: 3, label: 'Export Video / WAV / SRT'},
        ]}
        modeHint={workspaceMode === 'pro' ? 'Studio Mode' : 'Practice Mode'}
      />

      <CosmicProcessSimulation
        active={isExporting}
        phase={videoRenderSim.phase}
        theme="warp_render"
        progressPct={isExporting ? exportProgressPct : undefined}
        label={tKey(uiLanguage, 'videoEditor.exportOverlayLabel')}
        sublabel={exportStatus || tKey(uiLanguage, 'videoEditor.exportOverlaySublabel')}
      />

      <CapCutEffectsToolkit
        defaultExpanded={workspaceMode === 'pro'}
        videoDurationSec={videoDurationSec || 15}
        modeLabel={workspaceMode === 'pro' ? 'Studio Mode' : 'Practice Mode'}
        activeVideoBlob={activeVideoBlob}
        activeVideoFileName={videoFileName}
        activeVideoUrl={videoUrl}
        onApplyAspect={(ar) => setAspectRatio(ar)}
      />

      {/* Notifications */}
      {errorMsg && (
        <div role="alert" className="flex items-center gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-xs sm:text-sm text-red-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{resolveUiMessage(uiLanguage, errorMsg)}</span>
        </div>
      )}
      {infoMsg && (
        <div role="status" className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-200">
          <Check className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{resolveUiMessage(uiLanguage, infoMsg)}</span>
        </div>
      )}

      {/* Persistent Paired Voice & Audio Track Bar */}
      <div
        data-cosmic-theme="cyan-wave"
        className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 space-y-3"
      >
        <CosmicSceneBackdrop variant="video_lip_voice_select" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="vf-text-plate-compact flex flex-wrap items-center gap-2.5 text-xs">
            <Mic className="w-4 h-4 text-amber-300 shrink-0" />
            {voiceoverAudioBuffer ? (
              <>
                <span className={`${timelineHdrTypo.titleClass} text-sm font-bold`}>
                  {t.loadedTakeLbl}:{' '}
                  <span className="text-emerald-200">{voiceoverFileName}</span>
                </span>
                <span className="rounded-md border border-emerald-400/35 bg-emerald-950/50 px-2 py-0.5 text-[11px] font-mono text-emerald-200" dir="ltr">
                  {voiceoverAudioBuffer.duration.toFixed(1)}s
                </span>
              </>
            ) : (
              <span className="text-xs sm:text-sm text-slate-200">
                {t.noTakeSelectedHint}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="video-paired-voice-take" className="sr-only">
              {tKey(uiLanguage, 'videoEditor.pairedVoiceTrackAria')}
            </label>
            <select
              id="video-paired-voice-take"
              name="videoPairedVoiceTake"
              aria-label={tKey(uiLanguage, 'videoEditor.pairedVoiceTrackAria')}
              value={selectedVoiceTakeId}
              onChange={(e) => handleSelectVoiceTake(e.target.value)}
              className="w-full sm:w-auto min-w-0 sm:min-w-[220px] min-h-[36px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs text-white font-medium"
            >
              <option value="">
                {storedRecordings.length > 0
                  ? tKey(uiLanguage, 'videoEditor.noVoiceTrackSaved', {
                      count: formatLocaleNumber(uiLanguage, storedRecordings.length),
                    })
                  : tKey(uiLanguage, 'videoEditor.noRecordedTakesYet')}
              </option>
              {storedRecordings.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.title} ({rec.durationSec?.toFixed(1) || '0'}s)
                </option>
              ))}
            </select>

            {selectedVoiceTakeId && (
              <button
                type="button"
                onClick={() => handleToggleSavedAudioPreview(selectedVoiceTakeId)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap ${
                  previewingAudioId === selectedVoiceTakeId && previewingAudioUrl
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100'
                }`}
              >
                {previewingAudioId === selectedVoiceTakeId && previewingAudioUrl ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {previewingAudioId === selectedVoiceTakeId && previewingAudioUrl
                    ? t.pauseTakeBtn
                    : t.playTakeBtn}
                </span>
              </button>
            )}

            {!selectedVoiceTakeId && voiceoverAudioBuffer && (
              <button
                type="button"
                onClick={() => handleToggleSavedAudioPreview('__uploaded__')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap ${
                  previewingAudioId === '__uploaded__' && previewingAudioUrl
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100'
                }`}
              >
                {previewingAudioId === '__uploaded__' && previewingAudioUrl ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {previewingAudioId === '__uploaded__' && previewingAudioUrl
                    ? t.pauseTakeBtn
                    : t.playTakeBtn}
                </span>
              </button>
            )}

            <input
              ref={voiceInputRef}
              id="video-paired-voice-upload"
              name="voiceTakeUpload"
              type="file"
              accept="audio/*"
              aria-label="Upload dubbed voiceover audio file"
              onChange={(e) => void handleVoiceFileSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => voiceInputRef.current?.click()}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-3 text-xs font-semibold text-slate-100 whitespace-nowrap"
            >
              {tKey(uiLanguage, 'videoEditor.uploadWavBtn')}
            </button>

            {voiceoverAudioBuffer && selectedVoiceTakeId && onSendToVoiceEditor && (
              <button
                type="button"
                onClick={() => onSendToVoiceEditor(selectedVoiceTakeId)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-950/50 hover:bg-cyan-900/60 px-3 text-xs font-semibold text-cyan-100 whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{t.sendToVoiceEditorBtn}</span>
              </button>
            )}

            {!voiceoverAudioBuffer && onOpenDubbing && (
              <button
                type="button"
                onClick={onOpenDubbing}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 px-3 text-xs font-semibold text-amber-100 whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{t.goToDubbingBtn}</span>
              </button>
            )}
          </div>
        </div>

        {(previewingAudioId === selectedVoiceTakeId || previewingAudioId === '__uploaded__') &&
          previewingAudioUrl && (
            <div className="rounded-lg border border-emerald-400/35 bg-[#090E1A]/90 px-3 py-2 flex items-center gap-3">
              <audio
                controls
                autoPlay
                src={previewingAudioUrl}
                onEnded={revokeInlineAudioPreview}
                className="w-full h-8"
              />
              <button
                type="button"
                aria-label={savedMediaCopy.closePreview}
                onClick={revokeInlineAudioPreview}
                className="shrink-0 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 p-1.5 text-slate-200"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

        {voiceoverAudioBuffer && (
          <div className="pt-2 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-3 gap-3 items-center text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVoiceTrackMode('layer')}
                aria-pressed={voiceTrackMode === 'layer'}
                className={`min-h-[32px] px-2.5 py-1 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                  voiceTrackMode === 'layer'
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 bg-[#090C12] text-slate-300 hover:border-slate-500'
                }`}
              >
                {t.layerVideoAudioMode}
              </button>
              <button
                type="button"
                onClick={() => setVoiceTrackMode('replace')}
                aria-pressed={voiceTrackMode === 'replace'}
                className={`min-h-[32px] px-2.5 py-1 rounded-md border font-semibold whitespace-nowrap transition-colors ${
                  voiceTrackMode === 'replace'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                    : 'border-slate-700 bg-[#090C12] text-slate-300 hover:border-slate-500'
                }`}
              >
                {t.replaceVideoAudioMode}
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="video-quick-voice-vol" className="text-slate-300 whitespace-nowrap">
                {tKey(uiLanguage, 'videoEditor.voiceVolLabel')}
              </label>
              <input
                id="video-quick-voice-vol"
                name="quickDubbedVoiceVolume"
                type="range"
                min={0}
                max={150}
                step={5}
                value={dubbedVoiceVolume}
                onChange={(e) => setDubbedVoiceVolume(Number(e.target.value))}
                className="flex-1 studio-slider"
              />
              <span className="font-mono text-amber-300 w-10 text-end">
                {formatLocalePercent(uiLanguage, dubbedVoiceVolume)}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="video-quick-sync-offset" className="text-slate-300 whitespace-nowrap">
                {tKey(uiLanguage, 'videoEditor.offsetLabel')}
              </label>
              <input
                id="video-quick-sync-offset"
                name="quickSyncOffsetMs"
                type="range"
                min={-1200}
                max={1200}
                step={10}
                value={syncOffsetMs}
                onChange={(e) => setSyncOffsetMs(Number(e.target.value))}
                className="flex-1 studio-slider"
              />
              <span className="font-mono text-emerald-300 w-16 text-end vf-ltr-media">
                {formatLocaleMs(uiLanguage, syncOffsetMs, true)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main Dual-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Canvas Player, Controls & Scrubber */}
        <div
          data-cosmic-theme="violet-void"
          className="lg:col-span-7 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
        >
          <CosmicSceneBackdrop variant="video_composite_stage" />
          <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`${stageTypo.titleClass} text-base font-bold`}>
              {tKey(uiLanguage, 'videoEditor.compositePreviewTitle')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {videoFileName && (
                <span className={`${stageTypo.valueClass} vf-ink-warm break-words max-w-full`}>
                  {videoFileName} ({totalTimelineDuration.toFixed(1)}s · {canvasDimensions.width}x{canvasDimensions.height})
                </span>
              )}
              <div className="flex items-center gap-1" role="group" aria-label={tKey(uiLanguage, 'videoEditor.aspectRatioAria')}>
                {(['original', '16:9', '9:16', '1:1', '4:5'] as AspectRatioPreset[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold border transition-colors ${
                      aspectRatio === ar
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-white/10 bg-[#0B101D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ar === 'original' ? tKey(uiLanguage, 'videoEditor.aspectOrig') : ar}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold border border-white/10 bg-[#0B101D] text-cyan-300 hover:border-cyan-400/50"
                  title={tKey(uiLanguage, 'videoEditor.aspectToggleTitle')}
                >
                  {fitMode === 'contain'
                    ? tKey(uiLanguage, 'videoEditor.aspectFit')
                    : tKey(uiLanguage, 'videoEditor.aspectFill')}
                </button>
              </div>
            </div>
          </div>

          {/* Master Canvas Stage (with fallback video element mounted) */}
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.07] bg-black flex items-center justify-center">
            {videoUrl ? (
              <>
                <video
                  ref={videoRef}
                  src={videoUrl}
                  preload="auto"
                  playsInline
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setVideoWidth(el.videoWidth || 1280);
                    setVideoHeight(el.videoHeight || 720);
                    const dur = Math.max(0.5, el.duration || 0);
                    if (dur > 0) {
                      setVideoDurationSec(dur);
                      if (!preserveLoadedSegmentsRef.current) {
                        setSegments((prev) =>
                          prev.length > 0
                            ? prev
                            : [
                                {
                                  id: `seg-${Date.now()}`,
                                  name: 'Main Video',
                                  startSec: 0,
                                  endSec: dur,
                                  transitionType: 'crossfade',
                                  transitionDurationSec: 0.6,
                                  speed: 1.0,
                                },
                              ],
                        );
                      }
                      preserveLoadedSegmentsRef.current = false;
                      // Decode a visible non-black preview frame immediately instead of blank 0.00s
                      if (el.currentTime === 0) {
                        el.currentTime = Math.min(0.12, dur * 0.02);
                      }
                    }
                    if (previewCanvasRef.current) {
                      drawVideoFrameToCanvas(previewCanvasRef.current, el, playheadTimeRef.current, true);
                    }
                  }}
                  onLoadedData={(e) => {
                    if (previewCanvasRef.current) {
                      drawVideoFrameToCanvas(previewCanvasRef.current, e.currentTarget, playheadTimeRef.current, true);
                    }
                  }}
                  onCanPlay={(e) => {
                    if (!isPlaying && previewCanvasRef.current) {
                      drawVideoFrameToCanvas(previewCanvasRef.current, e.currentTarget, playheadTimeRef.current, true);
                    }
                  }}
                  onSeeked={(e) => {
                    if (previewCanvasRef.current) {
                      drawVideoFrameToCanvas(previewCanvasRef.current, e.currentTarget, playheadTimeRef.current, true);
                    }
                  }}
                  onError={() => {
                    if (activeVideoUrlRef.current && activeVideoUrlRef.current.startsWith('blob:')) {
                      URL.revokeObjectURL(activeVideoUrlRef.current);
                    }
                    activeVideoUrlRef.current = null;
                    videoBlobRef.current = null;
                    setActiveVideoBlob(null);
                    setVideoUrl(null);
                    setMissingMediaNotice(
                      `The video preview source expired or could not be decoded. Click "+ Upload Video" to attach "${videoFileName || 'your clip'}" again.`,
                    );
                  }}
                  onEnded={() => {
                    stopPreviewAudio();
                    setIsPlaying(false);
                  }}
                  className="hidden"
                />
                <canvas
                  ref={previewCanvasRef}
                  width={previewDimensions.width}
                  height={previewDimensions.height}
                  className="h-full w-full object-contain cursor-pointer"
                  onClick={() => void handleTogglePlay()}
                />
              </>
            ) : (
              <div className="aspect-video w-full rounded-lg border border-dashed border-sky-400/25 vf-cosmic-subcard flex flex-col items-center justify-center p-6 text-center space-y-3">
                <CosmicSceneBackdrop variant="video_empty_dropzone" />
                <Film className="w-12 h-12 text-amber-300/80" />
                <div className="vf-text-plate-compact space-y-1">
                  <p className={`${emptyTypo.titleClass} text-base font-bold`}>
                    {tKey(uiLanguage, 'videoEditor.noVideoLoadedTitle')}
                  </p>
                  <p className={`${emptyTypo.bodyClass} text-xs max-w-sm`}>
                    {tKey(uiLanguage, 'videoEditor.noVideoLoadedDesc')}
                  </p>
                </div>
                {missingMediaNotice && (
                  <div
                    role="status"
                    className="relative z-10 max-w-md rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-100"
                  >
                    {missingMediaNotice}
                  </div>
                )}
                <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    data-guide="upload-video-btn"
                    onClick={() => videoInputRef.current?.click()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 px-3.5 py-1.5 vf-font-montserrat text-xs font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 transition"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>+ Upload Video</span>
                  </button>
                  {savedProjects.length > 0 && (
                    <button
                      type="button"
                      data-guide="saved-videos-btn"
                      onClick={() => {
                        setActiveTabSection('projects');
                        setSavedMediaSubTab('videos');
                        window.setTimeout(() => {
                          projectsPanelRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
                        }, 40);
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 vf-font-montserrat text-xs font-extrabold vf-ink-dark"
                    >
                      <Video className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {savedMediaCopy.savedVideosTab} ({formatLocaleNumber(uiLanguage, savedProjects.length)})
                      </span>
                    </button>
                  )}
                  {storedRecordings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTabSection('projects');
                        setSavedMediaSubTab('audio');
                        window.setTimeout(() => {
                          projectsPanelRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
                        }, 40);
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30 px-3 py-1.5 vf-font-montserrat text-xs font-bold text-sky-100"
                    >
                      <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {savedMediaCopy.savedAudioTab} ({formatLocaleNumber(uiLanguage, storedRecordings.length)})
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Player Transport & Time Controls */}
          <div className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CosmicSceneBackdrop variant="video_controls_bar" />
            <div className="flex flex-wrap items-center gap-2">
              <Tactile3DButton
                type="button"
                variant="amber"
                disabled={!videoUrl}
                onClick={() => void handleTogglePlay()}
                className="min-h-[38px] min-w-[38px] shrink-0 inline-flex items-center justify-center rounded-lg px-2.5 disabled:opacity-40"
                aria-label={
                  isPlaying
                    ? tKey(uiLanguage, 'videoEditor.pausePreviewAria')
                    : tKey(uiLanguage, 'videoEditor.playPreviewAria')
                }
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </Tactile3DButton>

              <Tactile3DButton
                type="button"
                variant="dark"
                disabled={!videoUrl}
                onClick={() => {
                  stopPreviewAudio();
                  if (videoRef.current) {
                    if (!videoRef.current.paused) videoRef.current.pause();
                    videoRef.current.currentTime = 0;
                    playheadTimeRef.current = 0;
                    setPlayheadTimeSec(0);
                  }
                  setIsPlaying(false);
                }}
                className="min-h-[38px] shrink-0 inline-flex items-center gap-1 rounded-lg px-3 text-xs disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tKey(uiLanguage, 'videoEditor.resetBtn')}</span>
              </Tactile3DButton>

              <Tactile3DButton
                type="button"
                icon="fx"
                iconSize="xs"
                variant="dark"
                disabled={!videoUrl}
                onClick={handleSplitAtPlayhead}
                className="min-h-[38px] shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-amber-300 disabled:opacity-40 whitespace-nowrap"
              >
                <span>
                  {tKey(uiLanguage, 'videoEditor.splitAtCutBtn', {
                    sec: formatLocaleSeconds(uiLanguage, playheadTimeSec, 1),
                  })}
                </span>
              </Tactile3DButton>
            </div>

            <div className="vf-text-plate-compact flex flex-wrap items-center gap-3 shrink-0">
              <div className={`${stageTypo.valueClass} text-xs tabular-nums whitespace-nowrap shrink-0`}>
                <span ref={playheadTextRef} className="vf-ink-warm font-bold">{playheadTimeSec.toFixed(2)}s</span> / {totalTimelineDuration.toFixed(2)}s
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={historyStack.length === 0}
                  onClick={handleUndoTimeline}
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                  title={tKey(uiLanguage, 'videoEditor.undoTitle')}
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={futureStack.length === 0}
                  onClick={handleRedoTimeline}
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                  title={tKey(uiLanguage, 'videoEditor.redoTitle')}
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Scrubber Range Input */}
          <div className="space-y-1">
            <label htmlFor="video-playhead-scrubber" className="sr-only">
              {tKey(uiLanguage, 'videoEditor.seekPlayheadAria')}
            </label>
            <input
              ref={playheadRangeRef}
              id="video-playhead-scrubber"
              name="videoPlayheadScrubber"
              type="range"
              min={0}
              max={totalTimelineDuration || 0}
              step={0.05}
              value={Math.min(playheadTimeSec, totalTimelineDuration || 0)}
              onChange={(e) => {
                const sec = Number(e.target.value);
                playheadTimeRef.current = sec;
                setPlayheadTimeSec(sec);
                const step = resolveTimelineStep(segments, sec, videoDurationSec);
                if (videoRef.current) {
                  videoRef.current.currentTime = step.sourceTimeSec;
                }
              }}
              className="w-full studio-slider"
              aria-label={tKey(uiLanguage, 'videoEditor.seekPlayheadAria')}
            />
          </div>

          {/* Multi-Segment Timeline Tracks Display */}
          <div className="space-y-2 pt-2">
            <div className="vf-text-plate-compact flex items-center justify-between text-xs">
              <span className={`${timelineHdrTypo.titleClass} text-sm font-bold`}>
                {tKey(uiLanguage, 'videoEditor.timelineHeading', {
                  count: formatLocaleNumber(uiLanguage, segments.length),
                })}
              </span>
              <span className={`${timelineHdrTypo.subtitleClass} text-[11px]`}>
                {tKey(uiLanguage, 'videoEditor.timelineHint')}
              </span>
            </div>

            <div className="space-y-2">
              {segments.map((seg, idx) => {
                const segTypo = getCardTypography('video_editor', 3 + idx);
                const segThemeMap: Record<TransitionType, CosmicThemeName> = {
                  crossfade: 'aurora-calm',
                  slide: 'cyan-wave',
                  slide_right: 'cyan-wave',
                  slide_up: 'cyan-wave',
                  zoom: 'violet-void',
                  zoom_out: 'violet-void',
                  flash: 'magma-shatter',
                  black_dip: 'indigo-warp',
                  blur_in: 'aurora-calm',
                  spin: 'plasma-fusion',
                  wipe_left: 'emerald-crown',
                  glitch: 'magma-shatter',
                  none: 'sapphire-prism',
                };
                return (
                <div
                  key={seg.id}
                  data-cosmic-theme={segThemeMap[seg.transitionType]}
                  onClick={() => setActiveSegmentIndex(idx)}
                  className={`rounded-lg border p-3 cursor-pointer transition-colors vf-cosmic-subcard ${
                    activeSegmentIndex === idx
                      ? 'border-amber-500/80 bg-amber-500/12'
                      : 'border-white/[0.08] hover:border-sky-400/35'
                  }`}
                >
                  <CosmicSceneBackdrop variant="voice_trimmer_laser" accentIndex={idx} />
                  <div className="vf-text-plate-compact flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`${segTypo.titleClass} text-sm font-bold`}>
                        {seg.name === 'Clip 1'
                          ? tKey(uiLanguage, 'videoEditor.defaultClipName')
                          : seg.name === 'Main Video'
                            ? tKey(uiLanguage, 'videoEditor.mainVideoName')
                            : seg.name}
                      </span>
                      <span className={`${segTypo.valueClass} vf-ink-warm text-[11px] vf-ltr-media`}>
                        {formatLocaleSeconds(uiLanguage, seg.startSec, 1)} – {formatLocaleSeconds(uiLanguage, seg.endSec, 1)} ({formatLocaleSeconds(uiLanguage, seg.endSec - seg.startSec, 1)})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Transition selector between cuts */}
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`video-seg-transition-${seg.id}`}
                          className="text-[11px] text-slate-400"
                        >
                          {tKey(uiLanguage, 'videoEditor.cutTransitionLabel')}
                        </label>
                        <select
                          id={`video-seg-transition-${seg.id}`}
                          name={`segmentTransition-${idx}`}
                          aria-label={tKey(uiLanguage, 'videoEditor.cutTransitionAria', {name: seg.name})}
                          value={seg.transitionType}
                          onChange={(e) => {
                            const val = e.target.value as TransitionType;
                            const next = [...segments];
                            next[idx] = {...next[idx], transitionType: val};
                            pushTimelineState(next);
                          }}
                          className="rounded border border-slate-700 bg-[#11151E] px-2 py-0.5 text-[11px] text-slate-200 font-medium"
                        >
                          {TRANSITION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {tKey(uiLanguage, TRANSITION_LOCALE_KEY[opt.value], undefined, opt.label)}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={tKey(uiLanguage, 'videoEditor.stackedTransitionAria', {name: seg.name})}
                          value={seg.secondaryTransitionType || 'none'}
                          onChange={(e) => {
                            const val = e.target.value as TransitionType;
                            const next = [...segments];
                            next[idx] = {...next[idx], secondaryTransitionType: val};
                            pushTimelineState(next);
                          }}
                          className="rounded border border-slate-700 bg-[#11151E] px-2 py-0.5 text-[11px] text-amber-300 font-medium"
                          title={tKey(uiLanguage, 'videoEditor.stackSecondFxTitle')}
                        >
                          <option value="none">{tKey(uiLanguage, 'videoEditor.stackSecondFxBtn')}</option>
                          {TRANSITION_OPTIONS.filter((opt) => opt.value !== 'none').map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              + {tKey(uiLanguage, TRANSITION_LOCALE_KEY[opt.value], undefined, opt.label)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Clip Actions */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSegment('left', idx);
                        }}
                        disabled={idx === 0}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                        title={tKey(uiLanguage, 'videoEditor.moveLeftTitle')}
                      >
                        <MoveLeft className="w-3 h-3 rtl-flip" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSegment('right', idx);
                        }}
                        disabled={idx === segments.length - 1}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                        title={tKey(uiLanguage, 'videoEditor.moveRightTitle')}
                      >
                        <MoveRight className="w-3 h-3 rtl-flip" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateSegment(idx);
                        }}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400"
                        title={tKey(uiLanguage, 'videoEditor.duplicateClipTitle')}
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSegment(idx);
                        }}
                        className="p-1 rounded bg-[#11151E] hover:bg-red-950/40 text-red-400"
                        title={tKey(uiLanguage, 'videoEditor.deleteClipTitle')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Fine Clip Trim Controls */}
                  {activeSegmentIndex === idx && (
                    <div className="mt-3 pt-3 border-t border-white/[0.07]/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {[
                        {
                          key: 'startSec' as const,
                          id: `video-seg-trim-start-${seg.id}`,
                          name: `segmentTrimStart-${idx}`,
                          label: tKey(uiLanguage, 'videoEditor.trimStartLabel'),
                          min: 0,
                          max: Math.max(0, seg.endSec - 0.5),
                        },
                        {
                          key: 'endSec' as const,
                          id: `video-seg-trim-end-${seg.id}`,
                          name: `segmentTrimEnd-${idx}`,
                          label: tKey(uiLanguage, 'videoEditor.trimEndLabel'),
                          min: seg.startSec + 0.5,
                          max: videoDurationSec,
                        },
                      ].map((trim) => (
                        <div key={trim.id} className="vf-text-plate-compact">
                          <div className="flex justify-between text-[11px] vf-ink-light">
                            <label htmlFor={trim.id}>{trim.label}</label>
                            <span className="vf-font-montserrat tabular-nums vf-ink-warm font-bold">{seg[trim.key].toFixed(2)}s</span>
                          </div>
                          <input
                            id={trim.id}
                            name={trim.name}
                            type="range"
                            min={trim.min}
                            max={trim.max}
                            step={0.1}
                            value={seg[trim.key]}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setSegments((prev) =>
                                prev.map((s, sIdx) => (sIdx === idx ? {...s, [trim.key]: val} : s)),
                              );
                            }}
                            className="w-full studio-slider"
                          />
                        </div>
                      ))}
                      <div className="vf-text-plate-compact">
                        <div className="flex justify-between text-[11px] vf-ink-light">
                          <label htmlFor={`video-seg-speed-${seg.id}`}>
                            {tKey(uiLanguage, 'videoEditor.clipSpeedLabel')}
                          </label>
                          <span className="vf-font-montserrat tabular-nums vf-ink-warm font-bold">
                            {(seg.speed || 1).toFixed(2)}x
                          </span>
                        </div>
                        <input
                          id={`video-seg-speed-${seg.id}`}
                          name={`segmentSpeed-${idx}`}
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          value={seg.speed || 1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setSegments((prev) =>
                              prev.map((s, sIdx) => (sIdx === idx ? {...s, speed: val} : s)),
                            );
                          }}
                          className="w-full studio-slider"
                        />
                      </div>
                      <div className="vf-text-plate-compact">
                        <div className="flex justify-between text-[11px] vf-ink-light">
                          <label htmlFor={`video-seg-tdur-${seg.id}`}>
                            {tKey(uiLanguage, 'videoEditor.transitionDurationLabel')}
                          </label>
                          <span className="vf-font-montserrat tabular-nums vf-ink-warm font-bold">
                            {(seg.transitionDurationSec || 0.5).toFixed(2)}s
                          </span>
                        </div>
                        <input
                          id={`video-seg-tdur-${seg.id}`}
                          name={`segmentTransitionDur-${idx}`}
                          type="range"
                          min={0.15}
                          max={1.5}
                          step={0.05}
                          value={seg.transitionDurationSec || 0.5}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setSegments((prev) =>
                              prev.map((s, sIdx) => (sIdx === idx ? {...s, transitionDurationSec: val} : s)),
                            );
                          }}
                          className="w-full studio-slider"
                        />
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Feature Tabs (Effects, Lip Sync, Audio Mixer, Subtitles, Projects) */}
        <div
          data-cosmic-theme={
            (
              {
                timeline: 'violet-void',
                effects: 'plasma-fusion',
                lipsync: 'cyan-wave',
                audio: 'emerald-crown',
                sfx_music: 'cyan-wave',
                captions: 'indigo-warp',
                projects: 'aurora-calm',
              } as Record<typeof activeTabSection, CosmicThemeName>
            )[activeTabSection]
          }
          className="lg:col-span-5 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-5"
        >
          <CosmicSceneBackdrop variant="video_tabs_deck" />
          {/* Section Navigation Tabs (flex-wrap + shrink-0 ensures full legible labels across all mobile widths) */}
          <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] pb-3.5">
            <Tactile3DButton
              type="button"
              icon="fx"
              iconSize="xs"
              variant={activeTabSection === 'effects' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('effects')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>{tKey(uiLanguage, 'videoEditor.tabEffects')}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="lipsync"
              iconSize="xs"
              variant={activeTabSection === 'lipsync' ? 'amber' : 'dark'}
              vfxTone="cyan"
              onClick={() => setActiveTabSection('lipsync')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>{tKey(uiLanguage, 'videoEditor.tabLipSync')}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="stems"
              iconSize="xs"
              variant={activeTabSection === 'audio' ? 'amber' : 'dark'}
              vfxTone="emerald"
              onClick={() => setActiveTabSection('audio')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>{tKey(uiLanguage, 'videoEditor.tabStemsMixer')}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="audio"
              iconSize="xs"
              variant={activeTabSection === 'sfx_music' ? 'amber' : 'dark'}
              vfxTone="cyan"
              onClick={() => setActiveTabSection('sfx_music')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>SFX &amp; Music</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="captions"
              iconSize="xs"
              variant={activeTabSection === 'captions' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('captions')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>{tKey(uiLanguage, 'videoEditor.tabCaptions')}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              data-guide="saved-videos-tab"
              icon="projects"
              iconSize="xs"
              variant={activeTabSection === 'projects' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('projects')}
              className="min-h-[36px] shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>
                {tKey(uiLanguage, 'videoEditor.tabProjects', {
                  count: formatLocaleNumber(uiLanguage, savedProjects.length),
                })}
              </span>
            </Tactile3DButton>
          </div>

          <CosmicProcessSimulation
            active={
              isAnalyzingLipSync ||
              isSamplingVisualMotion ||
              isRecognizingVideoScene ||
              isSeparatingStems
            }
            phase={videoAiSim.phase}
            theme={isSeparatingStems ? 'harmonic_stems' : 'star_ignite'}
            compact
            label={
              isSeparatingStems
                ? tKey(uiLanguage, 'videoEditor.simSplittingStems')
                : isAnalyzingLipSync
                  ? tKey(uiLanguage, 'videoEditor.simAligningLip')
                  : isSamplingVisualMotion
                    ? tKey(uiLanguage, 'videoEditor.simScanningFrames')
                    : tKey(uiLanguage, 'videoEditor.simAnalyzingScene')
            }
            sublabel={tKey(uiLanguage, 'videoEditor.simSublabel')}
          />

          <div>
          {/* TAB 1: 4 STACKABLE LIVE EFFECTS */}
          {activeTabSection === 'effects' && (
            <div className="space-y-5">
              <div className="vf-text-plate-compact space-y-2">
                <h3 className={`${pageTypo.sectionHeaderClass} text-base font-bold`}>
                  {tKey(uiLanguage, 'videoEditor.effectsHeading')}
                </h3>
                <p className={`${pageTypo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'videoEditor.effectsDesc')}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {COLOR_GRADING_PRESETS.map((preset) => {
                    const presetLabel = tKey(
                      uiLanguage,
                      `videoEditor.colorPresets.${preset.id}`,
                      undefined,
                      preset.label,
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEffects((p) => ({...p, ...preset.patch}));
                          setInfoMsg(
                            tKey(uiLanguage, 'videoEditor.appliedPresetNotice', {
                              label: presetLabel,
                            }),
                          );
                        }}
                        className="rounded-md border border-white/10 bg-[#11151E] hover:border-amber-400/60 hover:text-amber-300 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors"
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personal Default Video FX & Downloaded Preset Library */}
              <div className="rounded-lg border border-white/[0.08] bg-[#090D18]/85 p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                    <Bookmark className="w-3.5 h-3.5 text-amber-300" />
                    <span>My Default FX &amp; Library ({userVideoPresets.length})</span>
                    {hasDefaultVideoFx && (
                      <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        Default Active
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        saveDefaultVideoFx(effects);
                        setHasDefaultVideoFx(true);
                        setVideoPresetNotice('Saved current video effects as your Default.');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-1 text-[11px] font-bold text-amber-200"
                    >
                      <Star className="w-3 h-3" />
                      <span>Set as Default</span>
                    </button>
                    {hasDefaultVideoFx && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const def = loadDefaultVideoFx();
                            if (def) {
                              setEffects(def);
                              setVideoPresetNotice('Applied your Default video effects.');
                            }
                          }}
                          className="rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 px-2 py-1 text-[11px] font-semibold text-sky-100"
                        >
                          Apply Default
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearDefaultVideoFx();
                            setHasDefaultVideoFx(false);
                            setVideoPresetNotice('Cleared default video effects.');
                          }}
                          className="rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-slate-300"
                        >
                          Clear Default
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={videoPresetName}
                    onChange={(e) => setVideoPresetName(e.target.value)}
                    placeholder="Preset name (e.g., My Reel Grade)"
                    aria-label="Custom video preset name"
                    className="flex-1 min-w-[140px] rounded-md border border-slate-700 bg-[#05070E] px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = saveUserVideoPreset(videoPresetName, effects);
                      setUserVideoPresets(next);
                      setVideoPresetName('');
                      setVideoPresetNotice(`Saved "${next[0]?.name || 'Preset'}" to your Video Preset Library.`);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-slate-950"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  <input
                    ref={videoPresetImportRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      void file.text().then((txt) => {
                        try {
                          const next = parseImportedVideoPresets(txt);
                          setUserVideoPresets(next);
                          setVideoPresetNotice(`Imported video presets (${next.length} total).`);
                        } catch (err) {
                          setVideoPresetNotice(err instanceof Error ? err.message : 'Invalid video preset JSON.');
                        }
                      });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => videoPresetImportRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-xs font-semibold text-slate-100"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Import</span>
                  </button>
                  {userVideoPresets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        downloadPresetJsonFile('voice-dub-forge-video-presets.json', userVideoPresets);
                        setVideoPresetNotice('Downloaded Video Preset Library (.json).');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2 py-1 text-xs font-semibold text-emerald-100"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export</span>
                    </button>
                  )}
                </div>

                {videoPresetNotice && (
                  <p className="text-[11px] text-amber-200">{videoPresetNotice}</p>
                )}

                {userVideoPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {userVideoPresets.map((item) => (
                      <div
                        key={item.id}
                        className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#111728] px-2 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEffects({...item.effects});
                            setVideoPresetNotice(`Applied "${item.name}".`);
                          }}
                          className="text-[11px] font-semibold text-slate-100 hover:text-amber-300 px-0.5"
                        >
                          {item.name}
                        </button>
                        <button
                          type="button"
                          title="Set as Default"
                          aria-label={`Set ${item.name} as default`}
                          onClick={() => {
                            saveDefaultVideoFx(item.effects);
                            setHasDefaultVideoFx(true);
                            setVideoPresetNotice(`"${item.name}" is now your Default Video FX.`);
                          }}
                          className="p-0.5 text-amber-300 hover:text-amber-200"
                        >
                          <Star className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Download preset JSON"
                          aria-label={`Download ${item.name}`}
                          onClick={() => downloadPresetJsonFile(item.name, item)}
                          className="p-0.5 text-emerald-300 hover:text-emerald-200"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete preset"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => setUserVideoPresets(deleteUserVideoPreset(item.id))}
                          className="p-0.5 text-rose-300 hover:text-rose-200"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {VIDEO_FX_GROUPS.map((group, fxIdx) => {
                const fxTypo = fxTypos[fxIdx];
                const fxKeys = FX_GROUP_KEYS[fxIdx];
                return (
                <div
                  key={group.title}
                  data-cosmic-theme={group.theme}
                  className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
                >
                  <CosmicSceneBackdrop variant={group.variant} />
                  <div className="vf-text-plate-compact space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className={`${fxTypo.titleClass} text-sm font-bold`}>
                      {tKey(uiLanguage, fxKeys.titleKey, undefined, group.title)}
                    </span>
                    {'toggle' in group && group.toggle && (
                      <label htmlFor={group.toggle.id} className="flex items-center gap-2 cursor-pointer text-xs vf-ink-light vf-font-poppins font-medium">
                        <input
                          id={group.toggle.id}
                          name={group.toggle.name}
                          type="checkbox"
                          checked={effects[group.toggle.name]}
                          onChange={(e) => setEffects((p) => ({...p, [group.toggle!.name]: e.target.checked}))}
                          className="rounded border-slate-700 bg-[#11151E] text-amber-500 focus:ring-amber-500"
                        />
                        <span>{tKey(uiLanguage, 'videoEditor.activeBadge')}</span>
                      </label>
                    )}
                  </div>
                  <div className="space-y-2 text-xs">
                    {group.sliders.map((sl) => (
                      <div key={sl.id}>
                        <div className="flex justify-between text-[11px] vf-ink-light">
                          <label htmlFor={sl.id} className={fxTypo.bodyClass}>
                            {tKey(uiLanguage, fxKeys.sliderKeys[sl.name] || '', undefined, sl.label)}
                          </label>
                          <span className={`${fxTypo.valueClass} vf-ink-warm font-bold vf-ltr-media`}>
                            {formatLocaleNumber(uiLanguage, effects[sl.name])}{sl.unit}
                          </span>
                        </div>
                        <input
                          id={sl.id}
                          name={sl.name}
                          type="range"
                          min={sl.min}
                          max={sl.max}
                          step={sl.step}
                          value={effects[sl.name]}
                          onChange={(e) => setEffects((p) => ({...p, [sl.name]: Number(e.target.value)}))}
                          className="w-full studio-slider"
                        />
                      </div>
                    ))}
                    {'extraToggle' in group && group.extraToggle && fxKeys.extraToggle && (
                      <div className="flex items-center justify-between pt-1">
                        <span className={`${fxTypo.bodyClass} text-[11px]`}>
                          {tKey(uiLanguage, fxKeys.extraToggle.labelKey, undefined, group.extraToggle.label)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEffects((p) => ({...p, [group.extraToggle!.key]: !p[group.extraToggle!.key]}))
                          }
                          className={`px-2.5 py-1 rounded text-[11px] vf-font-montserrat font-bold border ${
                            effects[group.extraToggle.key]
                              ? 'border-amber-400 bg-amber-400 vf-ink-dark'
                              : 'border-slate-700 bg-[#11151E] vf-ink-light'
                          }`}
                        >
                          {effects[group.extraToggle.key]
                            ? tKey(uiLanguage, fxKeys.extraToggle.onKey, undefined, group.extraToggle.onText)
                            : tKey(uiLanguage, fxKeys.extraToggle.offKey, undefined, group.extraToggle.offText)}
                        </button>
                      </div>
                    )}
                  </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: AI DIALOGUE-TO-LIP TIMING SYNC ENGINE */}
          {activeTabSection === 'lipsync' && (
            <div className="space-y-5">
              <div className="vf-text-plate-compact space-y-1">
                <div className={`${pageTypo.sectionHeaderClass} inline-flex items-center gap-1.5 text-sm font-bold`}>
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>{tKey(uiLanguage, 'videoEditor.lipSyncHeading')}</span>
                </div>
                <p className={`${pageTypo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'videoEditor.lipSyncDesc')}
                </p>
              </div>

              {/* Video Recognition Actions */}
              <div
                data-cosmic-theme="cyan-wave"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-2.5"
              >
                <CosmicSceneBackdrop variant="video_lip_sync" />
                <div className="flex flex-wrap gap-2">
                  <Tactile3DButton
                    type="button"
                    icon={isSamplingVisualMotion ? undefined : 'film'}
                    iconSize="xs"
                    variant="dark"
                    disabled={!videoUrl || isSamplingVisualMotion}
                    onClick={() => void handleDetectVideoLipMotionWindows()}
                    className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-40"
                  >
                    {isSamplingVisualMotion && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
                    <span>
                      {isSamplingVisualMotion
                        ? tKey(uiLanguage, 'videoEditor.scanningFramesBtn')
                        : tKey(uiLanguage, 'videoEditor.detectLipCuesBtn')}
                    </span>
                  </Tactile3DButton>

                  <Tactile3DButton
                    type="button"
                    icon={isRecognizingVideoScene ? undefined : 'custom'}
                    iconSize="xs"
                    variant="active"
                    vfxTone="cyan"
                    disabled={!videoUrl || isRecognizingVideoScene || !canRunVideoAi}
                    onClick={() => void handleAiSceneAndDialogueCues()}
                    className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-40"
                  >
                    {isRecognizingVideoScene && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isRecognizingVideoScene
                        ? tKey(uiLanguage, 'videoEditor.listeningClipBtn')
                        : tKey(uiLanguage, 'videoEditor.aiSceneCuesBtn')}
                    </span>
                  </Tactile3DButton>
                </div>

                {(detectedSceneSummary || detectedAudioTranscript) && (
                  <div className="rounded border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-1 text-[11px]">
                    <CosmicSceneBackdrop variant="video_lip_readout" />
                    <div className="vf-text-plate-compact space-y-1">
                    {detectedSceneSummary && (
                      <p className="vf-ink-white vf-font-poppins">
                        <span className="font-bold vf-ink-warm">
                          {tKey(uiLanguage, 'videoEditor.sceneReadoutLabel')}
                        </span>{' '}
                        {detectedSceneSummary}
                      </p>
                    )}
                    {detectedAudioTranscript && (
                      <p className="vf-ink-light vf-font-raleway">
                        <span className="font-bold vf-ink-emerald">
                          {tKey(uiLanguage, 'videoEditor.heardInAudioLabel')}
                        </span>{' '}
                        {detectedAudioTranscript}
                      </p>
                    )}
                    </div>
                  </div>
                )}
              </div>

              {/* Voiceover Take Selector */}
              <div
                data-cosmic-theme="indigo-warp"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
              >
                <CosmicSceneBackdrop variant="video_lip_voice_select" />
                <label htmlFor="video-lip-voice-take" className={`vf-text-plate-compact inline-block ${getCardTypography('video_editor', 2).titleClass} text-sm font-bold`}>
                  {tKey(uiLanguage, 'videoEditor.selectDubbedTakeAria')}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id="video-lip-voice-take"
                    name="selectedVoiceTakeId"
                    value={selectedVoiceTakeId}
                    onChange={(e) => handleSelectVoiceTake(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-[#11151E] px-3 py-2 text-xs vf-ink-white vf-font-montserrat tabular-nums"
                  >
                    <option value="">
                      {tKey(uiLanguage, 'videoEditor.chooseRecordedTakes', {
                        count: formatLocaleNumber(uiLanguage, storedRecordings.length),
                      })}
                    </option>
                    {storedRecordings.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.title} ({formatLocaleSeconds(uiLanguage, rec.durationSec || 0, 1)})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => voiceInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-xs vf-font-montserrat font-bold vf-ink-white whitespace-nowrap"
                  >
                    {tKey(uiLanguage, 'videoEditor.uploadWavBtn')}
                  </button>
                </div>

                {voiceoverFileName && (
                  <p className="vf-text-plate-compact text-[11px] vf-font-montserrat tabular-nums vf-ink-emerald font-semibold">
                    {t.loadedTakeLbl}: {voiceoverFileName} ({voiceoverAudioBuffer?.duration.toFixed(2)}s)
                  </p>
                )}
              </div>

              {/* 1-Click AI Alignment & Visual Timeline Track */}
              <div
                data-cosmic-theme="cyan-wave"
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 vf-cosmic-subcard p-4 space-y-3"
              >
                <CosmicSceneBackdrop variant="video_lip_align" />
                <div className="vf-text-plate-compact flex items-center justify-between gap-2">
                  <span className={`${lipAlignTypo.titleClass} text-sm font-bold`}>
                    {tKey(uiLanguage, 'videoEditor.autoTimingHeading')}
                  </span>
                  <Tactile3DButton
                    type="button"
                    icon={isAnalyzingLipSync ? undefined : 'lipsync'}
                    iconSize="xs"
                    variant="amber"
                    disabled={isAnalyzingLipSync || !voiceoverAudioBuffer}
                    onClick={() => void handleRunAiLipSync()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold disabled:opacity-40"
                  >
                    {isAnalyzingLipSync && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isAnalyzingLipSync
                        ? tKey(uiLanguage, 'videoEditor.analyzingEnvelopesBtn')
                        : tKey(uiLanguage, 'videoEditor.smartAlignBtn')}
                    </span>
                  </Tactile3DButton>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2">
                    <CosmicSceneBackdrop variant="video_lip_stat_vid" />
                    <div className="vf-text-plate-compact flex items-center justify-between gap-2">
                      <span className={`${lipStatVidTypo.titleClass} text-xs font-bold`}>
                        {tKey(uiLanguage, 'videoEditor.videoCuesLabel')}
                      </span>
                      <span className={`${lipStatVidTypo.valueClass} vf-ink-warm font-extrabold`}>
                        {formatLocaleNumber(uiLanguage, videoLipWindows.length)}
                      </span>
                    </div>
                  </div>
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2">
                    <CosmicSceneBackdrop variant="video_lip_stat_voc" />
                    <div className="vf-text-plate-compact flex items-center justify-between gap-2">
                      <span className={`${lipStatVocTypo.titleClass} text-xs font-bold`}>
                        {tKey(uiLanguage, 'videoEditor.voicePhrasesLabel')}
                      </span>
                      <span className={`${lipStatVocTypo.valueClass} vf-ink-emerald font-extrabold`}>
                        {formatLocaleNumber(uiLanguage, voiceLipWindows.length)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Visual Lip-Alignment Window Track */}
                {(videoLipWindows.length > 0 || voiceLipWindows.length > 0) && (
                  <div className={`rounded-lg border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-2 ${videoAiSim.revealClass}`}>
                    <CosmicSceneBackdrop variant="video_lip_map" />
                    <div className="vf-text-plate-compact flex items-center justify-between text-[11px]">
                      <span className={`${lipAlignTypo.subtitleClass} font-bold`}>
                        {tKey(uiLanguage, 'videoEditor.visualCueMapTitle')}
                      </span>
                      <span className="vf-font-montserrat tabular-nums vf-ink-emerald font-bold vf-ltr-media">
                        {tKey(uiLanguage, 'videoEditor.overlapDeltaStats', {
                          overlap: formatLocalePercent(uiLanguage, lipAlignmentReport.overlapPct),
                          matched: `${formatLocaleNumber(uiLanguage, lipAlignmentReport.matchedCues)}/${formatLocaleNumber(uiLanguage, lipAlignmentReport.totalTargetCues)}`,
                          delta: formatLocaleMs(uiLanguage, lipAlignmentReport.avgDeltaMs),
                        })}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] text-amber-300">
                        {tKey(uiLanguage, 'videoEditor.videoLipWindowsLabel')}
                      </div>
                      <div className="vf-ltr-media relative h-3.5 w-full rounded bg-slate-900 overflow-hidden">
                        {videoLipWindows.map((w, idx) => {
                          const total = Math.max(videoDurationSec, 1);
                          const leftPct = Math.max(0, Math.min(100, (w.startSec / total) * 100));
                          const widthPct = Math.max(1.5, Math.min(100 - leftPct, ((w.endSec - w.startSec) / total) * 100));
                          return (
                            <div
                              key={`vid-win-${idx}`}
                              className="absolute top-0.5 bottom-0.5 rounded-sm bg-amber-400/85"
                              style={{left: `${leftPct}%`, width: `${widthPct}%`}}
                              title={tKey(uiLanguage, 'videoEditor.cueTooltip', {
                                start: formatLocaleSeconds(uiLanguage, w.startSec, 2),
                                end: formatLocaleSeconds(uiLanguage, w.endSec, 2),
                              })}
                            />
                          );
                        })}
                      </div>

                      <div className="text-[10px] text-emerald-300">
                        {tKey(uiLanguage, 'videoEditor.shiftedVoiceoverLabel')}
                      </div>
                      <div className="vf-ltr-media relative h-3.5 w-full rounded bg-slate-900 overflow-hidden">
                        {lipAlignmentReport.shiftedVoiceWindows.map((w, idx) => {
                          const total = Math.max(videoDurationSec, 1);
                          const clippedStart = Math.max(0, w.startSec);
                          const leftPct = Math.max(0, Math.min(100, (clippedStart / total) * 100));
                          const widthPct = Math.max(
                            1.5,
                            Math.min(100 - leftPct, (Math.max(0.05, w.endSec - clippedStart) / total) * 100),
                          );
                          return (
                            <div
                              key={`voc-win-${idx}`}
                              className="absolute top-0.5 bottom-0.5 rounded-sm bg-emerald-400/85"
                              style={{left: `${leftPct}%`, width: `${widthPct}%`}}
                              title={tKey(uiLanguage, 'videoEditor.voiceCueTooltip', {
                                start: formatLocaleSeconds(uiLanguage, w.startSec, 2),
                                end: formatLocaleSeconds(uiLanguage, w.endSec, 2),
                              })}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {lipSyncConfidence !== null && (
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2 text-xs">
                    <CosmicSceneBackdrop variant="video_lip_confidence" />
                    <div className="vf-text-plate-compact flex justify-between">
                      <span className="vf-ink-light vf-font-poppins">
                        {tKey(uiLanguage, 'videoEditor.syncMatchConfidence')}
                      </span>
                      <span className="vf-font-montserrat tabular-nums vf-ink-emerald font-bold">
                        {formatLocalePercent(uiLanguage, Math.round(lipSyncConfidence * 100))}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Fine-Tuning & Manual Nudges */}
              <div
                data-cosmic-theme="emerald-crown"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3 text-xs"
              >
                <CosmicSceneBackdrop variant="video_lip_finetune" />
                <div className="vf-text-plate-compact space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`${lipFinetuneTypo.titleClass} text-sm font-bold`}>
                    {tKey(uiLanguage, 'videoEditor.fineTuneHeading')}
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoSnapLipCue}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 vf-ink-warm vf-font-montserrat font-bold text-[11px]"
                  >
                    {tKey(uiLanguage, 'videoEditor.autoSnapBtn')}
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] vf-ink-light">
                    <label htmlFor="video-lip-sync-offset">
                      {tKey(uiLanguage, 'videoEditor.syncOffsetSliderLabel')}
                    </label>
                    <span className={`${lipFinetuneTypo.valueClass} vf-ink-warm font-bold`}>
                      {syncOffsetMs > 0 ? `+${syncOffsetMs}` : syncOffsetMs} ms
                    </span>
                  </div>
                  <input
                    id="video-lip-sync-offset"
                    name="syncOffsetMs"
                    type="range"
                    min={-1500}
                    max={1500}
                    step={10}
                    value={syncOffsetMs}
                    onChange={(e) => setSyncOffsetMs(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>

                <div className="flex items-center justify-center gap-1.5 pt-1">
                  {[-50, -10, 0, 10, 50].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        setSyncOffsetMs((p) =>
                          delta === 0 ? 0 : Math.max(-1500, Math.min(1500, p + delta)),
                        )
                      }
                      className={`px-2 py-1 rounded bg-[#11151E] border border-slate-700 hover:bg-slate-800 vf-font-montserrat tabular-nums font-bold text-[11px] ${
                        delta === 0 ? 'vf-ink-warm' : 'vf-ink-white'
                      }`}
                    >
                      {delta > 0 ? `+${delta}ms` : `${delta}ms`}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-[11px] vf-ink-light">
                    <label htmlFor="video-lip-pace-stretch">
                      {tKey(uiLanguage, 'videoEditor.olaStretchLabel')}
                    </label>
                    <span className={`${lipFinetuneTypo.valueClass} vf-ink-warm font-bold`}>
                      {formatLocaleNumber(uiLanguage, subtlePaceStretch, {minimumFractionDigits: 2, maximumFractionDigits: 2})}x
                    </span>
                  </div>
                  <input
                    id="video-lip-pace-stretch"
                    name="subtlePaceStretch"
                    type="range"
                    min={0.85}
                    max={1.15}
                    step={0.01}
                    value={subtlePaceStretch}
                    onChange={(e) => setSubtlePaceStretch(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>

                <p className={`${lipFinetuneTypo.bodyClass} text-[11px] pt-1 border-t border-white/[0.07] leading-relaxed`}>
                  {tKey(uiLanguage, 'videoEditor.lipSyncCaveat')}
                </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: STEMS & AUDIO MIXER */}
          {activeTabSection === 'audio' && (
            <div className="space-y-5">
              <div className="vf-text-plate-compact space-y-1">
                <h3 className={`${pageTypo.sectionHeaderClass} text-base font-bold`}>
                  {tKey(uiLanguage, 'videoEditor.stemsMixerHeading')}
                </h3>
                <p className={`${pageTypo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'videoEditor.stemsMixerDesc')}
                </p>
              </div>

              {/* One-Click Auto-Ducking BGM (Podcast / Dubbing Sidechain) */}
              <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-cyan-200 vf-font-poppins">
                    Auto-Duck BGM (Voice Priority)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Dips background music to 22% automatically whenever your dubbed voice speaks (works in preview &amp; export).
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={autoDuckBgm}
                  onClick={() => {
                    const next = !autoDuckBgm;
                    setAutoDuckBgm(next);
                    setInfoMsg(
                      next
                        ? 'Auto-Duck BGM enabled — music dips automatically under spoken dialogue.'
                        : 'Auto-Duck BGM disabled.',
                    );
                  }}
                  className={`shrink-0 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                    autoDuckBgm
                      ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                      : 'border-slate-700 bg-[#11151E] text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {autoDuckBgm ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Stem Separation Action */}
              <div
                data-cosmic-theme="emerald-crown"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
              >
                <CosmicSceneBackdrop variant="video_mixer_stem" />
                <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
                  <span className={`${stemSplitTypo.titleClass} text-sm font-bold`}>
                    {tKey(uiLanguage, 'videoEditor.stemSplitterHeading')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={!backingAudioBuffer || isSeparatingStems}
                      onClick={() => void handlePreserveOriginalBgm()}
                      className={`min-h-[36px] rounded-lg border px-2.5 text-[11px] font-bold disabled:opacity-40 ${
                        bgmPreserved
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                          : 'border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100'
                      }`}
                    >
                      {bgmPreserved ? 'BGM Preserved ✓' : 'Preserve Original BGM'}
                    </button>
                    <Tactile3DButton
                      type="button"
                      data-guide="ai-separate-btn"
                      icon={isSeparatingStems ? undefined : 'stems'}
                      iconSize="xs"
                      variant="amber"
                      vfxTone="emerald"
                      disabled={!backingAudioBuffer || isSeparatingStems}
                      onClick={() => void handleRunStemSeparation()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold disabled:opacity-40"
                    >
                      {isSeparatingStems && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {separatedStems
                          ? tKey(uiLanguage, 'videoEditor.reSeparateStemsBtn')
                          : tKey(uiLanguage, 'videoEditor.separateStemsBtn')}
                      </span>
                    </Tactile3DButton>
                  </div>
                </div>

                {/* Segment-by-Segment Dialogue Clips */}
                <div className="rounded-lg border border-white/10 bg-[#070B14]/85 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300">
                      Segment-by-Segment Dialogue ({dialogueSegments.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleAddDialogueSegment()}
                      className="rounded-md bg-amber-400 hover:bg-amber-300 px-2.5 py-1 text-[11px] font-extrabold text-[#05070E]"
                    >
                      + Add Line at {playheadTimeSec.toFixed(1)}s
                    </button>
                  </div>
                  {dialogueSegments.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      Add individual dialogue segments to edit, replace, mute, or re-time a single line without re-recording the whole video.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {dialogueSegments.map((seg) => (
                        <div
                          key={seg.id}
                          className="rounded-lg border border-white/10 bg-[#0D1322] p-2 space-y-1.5 text-[11px]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={seg.label}
                              onChange={(e) =>
                                setDialogueSegments((prev) =>
                                  prev.map((x) => (x.id === seg.id ? {...x, label: e.target.value} : x)),
                                )
                              }
                              className="w-24 rounded border border-white/15 bg-[#070A12] px-1.5 py-0.5 text-white font-semibold"
                            />
                            <input
                              type="number"
                              step={0.1}
                              min={0}
                              value={seg.startSec}
                              onChange={(e) =>
                                setDialogueSegments((prev) =>
                                  prev.map((x) =>
                                    x.id === seg.id
                                      ? {...x, startSec: Math.max(0, Number(e.target.value) || 0)}
                                      : x,
                                  ),
                                )
                              }
                              className="w-16 rounded border border-white/15 bg-[#070A12] px-1.5 py-0.5 text-amber-300 font-mono"
                              title="Start time (seconds)"
                            />
                            <select
                              value={seg.takeId}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                void decodeAndCacheTakeBuffer(nextId);
                                setDialogueSegments((prev) =>
                                  prev.map((x) => (x.id === seg.id ? {...x, takeId: nextId} : x)),
                                );
                              }}
                              className="flex-1 min-w-[110px] rounded border border-white/15 bg-[#070A12] px-1.5 py-0.5 text-slate-200"
                            >
                              {storedRecordings.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setDialogueSegments((prev) =>
                                  prev.map((x) => (x.id === seg.id ? {...x, muted: !x.muted} : x)),
                                )
                              }
                              className={`rounded px-1.5 py-0.5 font-bold ${
                                seg.muted ? 'bg-rose-500/25 text-rose-200' : 'bg-white/10 text-slate-200'
                              }`}
                            >
                              {seg.muted ? 'Muted' : 'Active'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDialogueSegments((prev) => prev.filter((x) => x.id !== seg.id))
                              }
                              className="rounded px-1.5 py-0.5 text-rose-300 hover:bg-rose-500/20"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {separatedStems && (
                  <div className={`flex items-center gap-2 pt-1 ${videoAiSim.revealClass}`}>
                    <button
                      type="button"
                      onClick={() => handleExportStemWav('vocals')}
                      className="flex-1 py-1.5 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-[11px] vf-font-montserrat font-bold vf-ink-warm"
                    >
                      {tKey(uiLanguage, 'videoEditor.exportVocalsBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportStemWav('instrumental')}
                      className="flex-1 py-1.5 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-[11px] vf-font-montserrat font-bold vf-ink-emerald"
                    >
                      {tKey(uiLanguage, 'videoEditor.exportInstrumentalBtn')}
                    </button>
                  </div>
                )}
              </div>

              {/* 3-Bus Audio Mixer */}
              <div className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-4">
                <CosmicSceneBackdrop variant="video_mixer_3bus" />
                <span className="vf-text-plate-compact inline-block">
                  <span className={`${busDeckTypo.titleClass} text-sm font-bold`}>
                    {tKey(uiLanguage, 'videoEditor.threeBusHeading')}
                  </span>
                </span>

                {[
                  {
                    id: 'video-mix-dubbed-voice',
                    name: 'dubbedVoiceVolume',
                    label: tKey(uiLanguage, 'videoEditor.bus1Label'),
                    target: tKey(uiLanguage, 'videoEditor.bus1Target'),
                    muted: dubbedVoiceMuted,
                    setMuted: setDubbedVoiceMuted,
                    volume: dubbedVoiceVolume,
                    setVolume: setDubbedVoiceVolume,
                    cosmicTheme: 'solar-flare' as CosmicThemeName,
                    sceneVariant: 'video_mixer_bus_dub' as CosmicSceneVariant,
                  },
                  {
                    id: 'video-mix-original-vocals',
                    name: 'originalVocalsVolume',
                    label: tKey(uiLanguage, 'videoEditor.bus2Label'),
                    target: tKey(uiLanguage, 'videoEditor.bus2Target'),
                    muted: originalVocalsMuted,
                    setMuted: setOriginalVocalsMuted,
                    volume: originalVocalsVolume,
                    setVolume: setOriginalVocalsVolume,
                    cosmicTheme: 'cyan-wave' as CosmicThemeName,
                    sceneVariant: 'video_mixer_bus_orig' as CosmicSceneVariant,
                  },
                  {
                    id: 'video-mix-background-music',
                    name: 'backgroundMusicVolume',
                    label: tKey(uiLanguage, 'videoEditor.bus3Label'),
                    target: tKey(uiLanguage, 'videoEditor.bus3Target'),
                    muted: backgroundMusicMuted,
                    setMuted: setBackgroundMusicMuted,
                    volume: backgroundMusicVolume,
                    setVolume: setBackgroundMusicVolume,
                    cosmicTheme: 'emerald-crown' as CosmicThemeName,
                    sceneVariant: 'video_mixer_bus_bgm' as CosmicSceneVariant,
                  },
                ].map((bus, busIdx) => {
                  const busTypo = getCardTypography('video_editor', 4 + busIdx);
                  return (
                  <div
                    key={bus.id}
                    data-cosmic-theme={bus.cosmicTheme}
                    className="vf-cosmic-subcard rounded-lg border border-white/[0.08] p-2.5 space-y-1.5 text-xs"
                  >
                    <CosmicSceneBackdrop variant={bus.sceneVariant} />
                    <div className="vf-text-plate-compact flex items-center justify-between">
                      <label htmlFor={bus.id} className={`${busTypo.titleClass} font-bold`}>
                        {bus.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={
                            bus.muted
                              ? tKey(uiLanguage, 'videoEditor.unmuteBusAria', {target: bus.target})
                              : tKey(uiLanguage, 'videoEditor.muteBusAria', {target: bus.target})
                          }
                          onClick={() => bus.setMuted(!bus.muted)}
                          className={`p-1 rounded ${bus.muted ? 'bg-red-950/60 text-red-400' : 'vf-ink-light'}`}
                        >
                          {bus.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <span className={`${busTypo.valueClass} vf-ink-warm font-bold`}>
                          {bus.muted
                            ? tKey(uiLanguage, 'videoEditor.mutedPill')
                            : formatLocalePercent(uiLanguage, bus.volume)}
                        </span>
                      </div>
                    </div>
                    <input
                      id={bus.id}
                      name={bus.name}
                      type="range"
                      min={0}
                      max={150}
                      step={5}
                      value={bus.volume}
                      disabled={bus.muted}
                      onChange={(e) => bus.setVolume(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: CAPTIONS & SUBTITLES */}
          {activeTabSection === 'captions' && (
            <div className="vf-cosmic-glitter-card rounded-xl p-3 space-y-4">
              <div className="vf-text-plate-compact flex items-center justify-between">
                <span className={`${captionsHdrTypo.titleClass} vf-glitter-text text-base font-bold`}>
                  {tKey(uiLanguage, 'videoEditor.captionsHeading')}
                </span>
                <label htmlFor="video-captions-burn" className="flex items-center gap-2 text-xs vf-ink-light vf-font-poppins cursor-pointer">
                  <input
                    id="video-captions-burn"
                    name="burnSubtitles"
                    type="checkbox"
                    checked={burnSubtitles}
                    onChange={(e) => setBurnSubtitles(e.target.checked)}
                    className="rounded border-slate-700 bg-[#11151E] text-amber-500 focus:ring-amber-500"
                  />
                  <span>{tKey(uiLanguage, 'videoEditor.burnIntoVideoLabel')}</span>
                </label>
              </div>

              {/* Multi-Language Caption Translator (45 Languages, BYOK) */}
              <div className="rounded-lg border border-violet-400/25 bg-violet-500/5 px-3 py-2 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-violet-200">
                  Translate Captions (BYOK):
                </span>
                <select
                  aria-label="Target caption language"
                  value={captionTargetLang}
                  onChange={(e) => setCaptionTargetLang(e.target.value)}
                  className="rounded-md border border-white/15 bg-[#0A0E18] px-2 py-1 text-xs text-slate-100 focus:border-violet-400 focus:outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.name}>
                      {lang.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isTranslatingCaptions || captions.length === 0}
                  onClick={() => void handleTranslateCaptions()}
                  className="vf-stardust-btn inline-flex items-center gap-1.5 rounded-md border border-violet-400/45 bg-violet-500/20 hover:bg-violet-500/30 px-3 py-1 text-xs font-bold text-violet-100 disabled:opacity-40"
                >
                  {isTranslatingCaptions && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{isTranslatingCaptions ? 'Translating…' : 'Translate'}</span>
                </button>
              </div>

              <div className="vf-text-plate-compact flex items-center justify-between text-xs">
                <label htmlFor="video-captions-font-size" className="vf-ink-light vf-font-poppins">
                  {tKey(uiLanguage, 'videoEditor.subtitleFontSizeLabel')}
                </label>
                <div className="flex items-center gap-2 vf-font-montserrat tabular-nums">
                  <input
                    id="video-captions-font-size"
                    name="captionFontSize"
                    type="range"
                    min={18}
                    max={42}
                    step={2}
                    value={captionFontSize}
                    onChange={(e) => setCaptionFontSize(Number(e.target.value))}
                    className="w-28 studio-slider"
                  />
                  <span className="vf-ink-warm font-bold">{captionFontSize}px</span>
                </div>
              </div>

              <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="vf-ink-light vf-font-poppins">
                    {tKey(uiLanguage, 'videoEditor.captionPositionLabel')}
                  </span>
                  {(['bottom', 'center', 'top'] as CaptionPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setCaptionPosition(pos)}
                      className={`rounded px-2 py-0.5 text-[11px] font-bold border ${
                        captionPosition === pos
                          ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                          : 'border-slate-700 bg-[#11151E] text-slate-300'
                      }`}
                    >
                      {pos === 'bottom'
                        ? tKey(uiLanguage, 'videoEditor.posBottom')
                        : pos === 'center'
                          ? tKey(uiLanguage, 'videoEditor.posCenter')
                          : tKey(uiLanguage, 'videoEditor.posTop')}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="vf-ink-light vf-font-poppins">
                    {tKey(uiLanguage, 'videoEditor.captionStyleLabel')}
                  </span>
                  {(['amber', 'white', 'cyan'] as CaptionStylePreset[]).map((sty) => (
                    <button
                      key={sty}
                      type="button"
                      onClick={() => setCaptionStyle(sty)}
                      className={`rounded px-2 py-0.5 text-[11px] font-bold border ${
                        captionStyle === sty
                          ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                          : 'border-slate-700 bg-[#11151E] text-slate-300'
                      }`}
                    >
                      {sty === 'amber'
                        ? tKey(uiLanguage, 'videoEditor.styleAmber')
                        : sty === 'white'
                          ? tKey(uiLanguage, 'videoEditor.styleWhite')
                          : tKey(uiLanguage, 'videoEditor.styleCyan')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {captions.map((cap, idx) => {
                  const capTypo = getCardTypography('video_editor', 2 + idx);
                  return (
                  <div
                    key={cap.id}
                    data-cosmic-theme="indigo-warp"
                    className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-2 text-xs"
                  >
                    <CosmicSceneBackdrop variant="video_captions_constellation" accentIndex={idx} />
                    <div className="vf-text-plate-compact flex items-center justify-between">
                      <span className={`${capTypo.valueClass} vf-ink-warm text-[11px]`}>
                        {cap.startSec.toFixed(1)}s – {cap.endSec.toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete caption cue ${idx + 1}`}
                        onClick={() => setCaptions(captions.filter((_, i) => i !== idx))}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <label htmlFor={`video-caption-text-${cap.id}`} className="sr-only">
                      Caption cue {idx + 1} text
                    </label>
                    <input
                      id={`video-caption-text-${cap.id}`}
                      name={`captionText-${idx}`}
                      type="text"
                      value={cap.text}
                      aria-label={`Caption cue ${idx + 1} text`}
                      onChange={(e) => {
                        const next = [...captions];
                        next[idx] = {...next[idx], text: e.target.value};
                        setCaptions(next);
                      }}
                      className={`w-full rounded border border-slate-700 bg-[#11151E] px-2.5 py-1 text-xs ${capTypo.bodyClass}`}
                    />
                  </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const newCap: VideoCaption = {
                      id: `cap-${Date.now()}`,
                      startSec: playheadTimeSec,
                      endSec: Math.min(totalTimelineDuration, playheadTimeSec + 3),
                      text: 'New subtitle cue text',
                    };
                    setCaptions([...captions, newCap]);
                  }}
                  className="flex-1 py-2 rounded-lg border border-dashed border-sky-400/30 vf-cosmic-subcard hover:bg-slate-800/70 text-xs font-medium text-slate-300 inline-flex items-center justify-center gap-1.5"
                >
                  <CosmicSceneBackdrop variant="video_captions_add" />
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {tKey(uiLanguage, 'videoEditor.addCaptionAtBtn', {
                      sec: formatLocaleSeconds(uiLanguage, playheadTimeSec, 1),
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleAutoDetectCaptionCues}
                  disabled={!videoUrl && !voiceoverAudioBuffer}
                  title="Offline AI-free speech detector: auto-creates timed caption cues from your voice or video audio track"
                  className="vf-stardust-btn px-3 py-2 rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-200 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Auto Cues</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSrt}
                  disabled={captions.length === 0}
                  className="vf-stardust-btn px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-200 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tKey(uiLanguage, 'videoEditor.exportSrtBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportVtt}
                  disabled={captions.length === 0}
                  title="Export captions as WebVTT (.VTT) for web players and YouTube"
                  className="vf-stardust-btn px-3 py-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs font-semibold text-cyan-200 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.VTT</span>
                </button>
                <button
                  type="button"
                  onClick={handleGrabThumbnailPng}
                  disabled={!videoUrl}
                  title="Capture the current composite video frame (with color grade & captions) as a .PNG thumbnail"
                  className="vf-stardust-btn px-3 py-2 rounded-lg border border-violet-400/40 bg-violet-500/10 hover:bg-violet-500/20 text-xs font-semibold text-violet-200 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>.PNG</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 5: SAVED PROJECTS & SAVED AUDIO/VIDEO PLAYER (IndexedDB) */}
          {activeTabSection === 'projects' && (
            <div ref={projectsPanelRef} className="space-y-4">
              <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
                <span className={`${getCardTypography('video_editor', 7).titleClass} text-base font-bold`}>
                  {tKey(uiLanguage, 'videoEditor.savedProjectsHeading')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSaveProject()}
                  className="min-h-[30px] inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2.5 text-xs vf-font-montserrat font-extrabold vf-ink-dark"
                >
                  <Save className="w-3 h-3" />
                  <span>{tKey(uiLanguage, 'videoEditor.saveCurrentBtn')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSavedMediaSubTab('videos')}
                  aria-pressed={savedMediaSubTab === 'videos'}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 vf-font-montserrat text-xs font-bold transition-colors ${
                    savedMediaSubTab === 'videos'
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 bg-[#090C12] text-slate-300 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {savedMediaCopy.savedVideosTab} ({formatLocaleNumber(uiLanguage, savedProjects.length)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSavedMediaSubTab('audio')}
                  aria-pressed={savedMediaSubTab === 'audio'}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 vf-font-montserrat text-xs font-bold transition-colors ${
                    savedMediaSubTab === 'audio'
                      ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                      : 'border-slate-700 bg-[#090C12] text-slate-300 hover:text-white'
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {savedMediaCopy.savedAudioTab} ({formatLocaleNumber(uiLanguage, storedRecordings.length)})
                  </span>
                </button>
              </div>

              {savedMediaSubTab === 'videos' && (
                <>
                  <div className="space-y-2">
                    <label htmlFor="video-project-title" className="block text-xs vf-font-raleway font-semibold vf-ink-light">
                      {tKey(uiLanguage, 'videoEditor.projectTitleLabel')}
                    </label>
                    <input
                      id="video-project-title"
                      name="projectTitle"
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3 py-1.5 text-xs vf-ink-white vf-font-poppins"
                    />
                  </div>

                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {savedProjects.length === 0 ? (
                      <p className="vf-text-plate-compact text-xs vf-ink-light py-3 text-center">
                        {tKey(uiLanguage, 'videoEditor.noSavedProjects')}
                      </p>
                    ) : (
                      savedProjects.map((p, idx) => {
                        const projTypo = getCardTypography('video_editor', 4 + idx);
                        const hasExported = Boolean(p.exportedVideoBlob && p.exportedVideoBlob.size > 0);
                        const hasOriginal = Boolean(p.videoBlob && p.videoBlob.size > 0);
                        const hasPlayable = hasExported || hasOriginal;
                        const isWatching = previewingVideoId === p.id && Boolean(previewingVideoUrl);
                        return (
                          <div
                            key={p.id}
                            data-cosmic-theme="aurora-calm"
                            className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3 space-y-2.5 text-xs"
                          >
                            <CosmicSceneBackdrop variant="video_projects_vault" accentIndex={idx} />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  hasPlayable ? handleToggleSavedVideoPreview(p) : handleLoadProject(p)
                                }
                                className="vf-text-plate-compact text-start min-w-0 flex-1 hover:ring-1 hover:ring-amber-400/40 transition-all"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className={`${projTypo.titleClass} font-bold truncate`}>{p.title}</p>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] vf-font-montserrat font-bold ${
                                      hasExported
                                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                        : hasOriginal
                                          ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                          : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                                    }`}
                                  >
                                    {hasExported
                                      ? savedMediaCopy.exportedBadge
                                      : hasOriginal
                                        ? savedMediaCopy.savedClipBadge
                                        : savedMediaCopy.timelineBadge}
                                  </span>
                                </div>
                                <p className={`${projTypo.valueClass} text-[11px] vf-ink-light`}>
                                  {p.videoFileName} · {p.segments.length} clips ·{' '}
                                  {formatLocaleDate(uiLanguage, p.updatedAt, {month: 'short', day: 'numeric'})}
                                </p>
                              </button>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {hasPlayable && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSavedVideoPreview(p)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-bold vf-font-montserrat ${
                                      isWatching
                                        ? 'bg-slate-700 text-white'
                                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                    }`}
                                  >
                                    {isWatching ? (
                                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <Video className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                    <span>{isWatching ? savedMediaCopy.closePreview : savedMediaCopy.watchVideo}</span>
                                  </button>
                                )}
                                {hasPlayable && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSavedVideo(p)}
                                    aria-label={savedMediaCopy.downloadBtn}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold"
                                  >
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleLoadProject(p)}
                                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 vf-ink-warm vf-font-montserrat font-bold"
                                >
                                  {tKey(uiLanguage, 'videoEditor.loadBtn')}
                                </button>
                                <button
                                  type="button"
                                  aria-label={t.deleteBtn}
                                  onClick={() => void handleDeleteProject(p.id)}
                                  className="p-1.5 rounded hover:bg-red-950/40 text-red-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>

                            {isWatching && previewingVideoUrl && (
                              <div className="pt-2 border-t border-white/[0.08] space-y-2">
                                {hasExported && hasOriginal && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSavedVideoPreview(p, 'exported')}
                                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                                        previewingVideoMode === 'exported'
                                          ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-100'
                                          : 'bg-slate-800 border border-slate-700 text-slate-300'
                                      }`}
                                    >
                                      {savedMediaCopy.exportedMix}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSavedVideoPreview(p, 'original')}
                                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                                        previewingVideoMode === 'original'
                                          ? 'bg-sky-500/25 border border-sky-400/50 text-sky-100'
                                          : 'bg-slate-800 border border-slate-700 text-slate-300'
                                      }`}
                                    >
                                      {savedMediaCopy.originalClip}
                                    </button>
                                  </div>
                                )}
                                <video
                                  controls
                                  autoPlay
                                  playsInline
                                  src={previewingVideoUrl}
                                  className="w-full max-h-64 rounded-lg bg-black border border-white/10"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {savedMediaSubTab === 'audio' && (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {storedRecordings.length === 0 ? (
                    <p className="vf-text-plate-compact text-xs vf-ink-light py-4 text-center">
                      {savedMediaCopy.noSavedAudioYet}
                    </p>
                  ) : (
                    storedRecordings.map((rec, idx) => {
                      const audioTypo = getCardTypography('video_editor', 4 + idx);
                      const isPlayingItem = previewingAudioId === rec.id && Boolean(previewingAudioUrl);
                      const isSelected = selectedVoiceTakeId === rec.id;
                      return (
                        <div
                          key={rec.id}
                          data-cosmic-theme="cyan-wave"
                          className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleSavedAudioPreview(rec.id)}
                              className="vf-text-plate-compact text-start min-w-0 flex-1 hover:ring-1 hover:ring-sky-400/40 transition-all"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className={`${audioTypo.titleClass} font-bold truncate`}>{rec.title}</p>
                                <span className="rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-[10px] vf-font-montserrat font-bold text-sky-200 tabular-nums">
                                  {formatLocaleSeconds(uiLanguage, rec.durationSec || 0)}
                                </span>
                                {isSelected && (
                                  <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                                    {savedMediaCopy.activeBadge}
                                  </span>
                                )}
                              </div>
                              <p className={`${audioTypo.valueClass} text-[11px] vf-ink-light`}>
                                {formatLocaleDate(uiLanguage, rec.timestamp, {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </button>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleSavedAudioPreview(rec.id)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-bold vf-font-montserrat ${
                                  isPlayingItem
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                                }`}
                              >
                                {isPlayingItem ? (
                                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{isPlayingItem ? t.pauseTakeBtn : t.playTakeBtn}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDownloadSavedAudio(rec)}
                                aria-label={savedMediaCopy.downloadBtn}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSelectVoiceTake(rec.id)}
                                className="px-2.5 py-1.5 rounded border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 font-bold vf-font-montserrat"
                              >
                                {savedMediaCopy.useTakeBtn}
                              </button>
                            </div>
                          </div>

                          {isPlayingItem && previewingAudioUrl && (
                            <div className="pt-2 border-t border-white/[0.08]">
                              <audio
                                controls
                                autoPlay
                                src={previewingAudioUrl}
                                onEnded={revokeInlineAudioPreview}
                                className="w-full h-8"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
          {/* TAB 6: SFX & MUSIC FAVORITES VAULT (Inside Video Editor) */}
          {activeTabSection === 'sfx_music' && (
            <div className="max-h-[540px] overflow-y-auto pr-1">
              <MusicEffectsView
                uiLanguage={uiLanguage}
                onAttachAudioToVideo={(payload) => void handleAttachSfxMusicToVideo(payload)}
              />
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
});
