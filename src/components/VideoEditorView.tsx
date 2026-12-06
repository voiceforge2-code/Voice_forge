import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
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
  Subtitles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {Tactile3DButton} from './Studio3DControls';
import {ModeSpatialPanel, type CosmicSignature} from './CosmicSpatialTransition';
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
  detectLipActivityWindows,
  encodeWavFromChannels,
  extractWaveformPeaks,
  processPitchAndPaceChannels,
  separateVocalAndMusicStems,
  triggerBlobDownload,
  type LipActivityWindow,
  type LipAlignmentReport,
  type SeparatedStemsResult,
  type StemPresetId,
  type StemSeparatorSettings,
} from '../utils/audioAnalysis';
import {detectVideoCues, extractMonoWavBase64FromVideo} from '../services/geminiClient';
import {
  deleteVideoProjectFromIdb,
  hasAnyAiProviderConfigured,
  loadVideoProjectsFromIdb,
  saveVideoProjectToIdb,
  type StoredRecordingEntry,
  type StoredVideoProject,
} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';

export type TransitionType = 'crossfade' | 'slide' | 'zoom' | 'flash' | 'none';

export interface VideoSegment {
  id: string;
  name: string;
  startSec: number;
  endSec: number;
  transitionType: TransitionType;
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
  dialoguePunch: boolean;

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

interface VideoEditorViewProps {
  uiLanguage: string;
  storedRecordings?: StoredRecordingEntry[];
  byokKey?: string;
  onAwardXp?: (amount: number) => void;
}

const MAX_VIDEO_FILE_BYTES = 180 * 1024 * 1024;
const MAX_AUDIO_DECODE_BYTES = 60 * 1024 * 1024;

export const VideoEditorView: React.FC<VideoEditorViewProps> = React.memo(({
  uiLanguage,
  storedRecordings = [],
  byokKey,
  onAwardXp,
}) => {
  const t = getUiStrings(uiLanguage);

  // Video Media State
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [videoWidth, setVideoWidth] = useState(1280);
  const [videoHeight, setVideoHeight] = useState(720);
  const [backingAudioBuffer, setBackingAudioBuffer] = useState<AudioBuffer | null>(null);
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

  // Stackable Effects State (4 distinct effect categories layered together)
  const [effects, setEffects] = useState<VideoEffects>({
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
    dialoguePunch: true,

    vignette: 20,
    blur: 0,
    sharpness: 15,
    chromaticFlash: false,
  });

  // Voiceover & AI Dialogue-to-Lip Timing Sync
  const [selectedVoiceTakeId, setSelectedVoiceTakeId] = useState<string>('');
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
    () => Boolean(byokKey) || hasAnyAiProviderConfigured(),
    [byokKey],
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
  const [dubbedVoiceMuted, setDubbedVoiceMuted] = useState(false);
  const [originalVocalsMuted, setOriginalVocalsMuted] = useState(false);
  const [backgroundMusicMuted, setBackgroundMusicMuted] = useState(false);

  // Subtitles / Captions
  const [captions, setCaptions] = useState<VideoCaption[]>([
    {id: 'cap-1', startSec: 1.0, endSec: 4.5, text: 'VoiceForge Studio Dubbing Take'},
  ]);
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [captionFontSize, setCaptionFontSize] = useState(26);

  // Playback & Canvas Render State
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadTimeSec, setPlayheadTimeSec] = useState(0);
  const [activeTabSection, setActiveTabSection] = useState<'timeline' | 'effects' | 'lipsync' | 'audio' | 'captions' | 'projects'>('timeline');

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

  // Saved Projects from IndexedDB
  const [savedProjects, setSavedProjects] = useState<StoredVideoProject[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>('');
  const [projectTitle, setProjectTitle] = useState('VoiceForge Video Edit');

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const playheadTimeRef = useRef<number>(0);
  const lastPlayheadUiTsRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const dubbedSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Load saved projects from IndexedDB on mount
  useEffect(() => {
    void loadVideoProjectsFromIdb().then((projects) => {
      setSavedProjects(projects);
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (playbackRafRef.current) cancelAnimationFrame(playbackRafRef.current);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        void audioContextRef.current.close();
      }
    };
  }, [videoUrl]);

  // Decode Selected User Voiceover Take from Stored Recordings
  useEffect(() => {
    if (!selectedVoiceTakeId) {
      setVoiceoverAudioBuffer(null);
      setVoiceLipWindows([]);
      return;
    }

    const rec = storedRecordings.find((r) => r.id === selectedVoiceTakeId);
    if (!rec) return;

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
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        void ctx.close();
        if (!cancelled) {
          setVoiceoverAudioBuffer(decoded);
          setVoiceoverFileName(rec.title);
          // Auto analyze voice speech envelope
          const mono = decoded.getChannelData(0);
          const windows = detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.018);
          setVoiceLipWindows(windows);
          setInfoMsg(`Voiceover "${rec.title}" loaded (${decoded.duration.toFixed(1)}s).`);
        }
      } catch (err) {
        if (!cancelled) setErrorMsg('Failed to decode selected voice take.');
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
  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setInfoMsg('');

    const allowedExt = /\.(mp4|webm|mov|m4v|mkv)$/i;
    if (file.type && !file.type.startsWith('video/') && !allowedExt.test(file.name)) {
      setErrorMsg('Unsupported video format. Select an MP4, WebM, or MOV video file.');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      setErrorMsg('Video file exceeds 180 MB limit.');
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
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
    }
  };

  // Upload Custom Voiceover File (.wav / .mp3)
  const handleVoiceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const ab = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(ab);
      void ctx.close();
      setVoiceoverAudioBuffer(decoded);
      setVoiceoverFileName(file.name);
      setSelectedVoiceTakeId('');
      const mono = decoded.getChannelData(0);
      const windows = detectLipActivityWindows(mono, decoded.sampleRate, 0.05, 0.018);
      setVoiceLipWindows(windows);
      setInfoMsg(`Custom voiceover "${file.name}" loaded (${decoded.duration.toFixed(1)}s).`);
    } catch {
      setErrorMsg('Failed to decode uploaded voiceover file.');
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
    const curSeg = segments[activeSegmentIndex];
    if (!curSeg) return;

    const cutPoint = playheadTimeSec;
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
    nextSegs.splice(activeSegmentIndex, 1, leftSeg, rightSeg);
    pushTimelineState(nextSegs);
    setActiveSegmentIndex(activeSegmentIndex + 1);
    setInfoMsg(`Clip split at ${cutPoint.toFixed(2)}s into 2 segments.`);
  };

  const handleMoveSegment = (direction: 'left' | 'right') => {
    if (
      (direction === 'left' && activeSegmentIndex === 0) ||
      (direction === 'right' && activeSegmentIndex === segments.length - 1)
    ) {
      return;
    }
    const targetIdx = direction === 'left' ? activeSegmentIndex - 1 : activeSegmentIndex + 1;
    const nextSegs = [...segments];
    const temp = nextSegs[activeSegmentIndex];
    nextSegs[activeSegmentIndex] = nextSegs[targetIdx];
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
      setErrorMsg('Connect any AI provider key in API Setup to run AI scene & speech recognition.');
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

      const alignment = computeOptimalLipAlignment(vWindows, aWindows);
      setSyncOffsetMs(alignment.offsetMs);
      setSubtlePaceStretch(alignment.recommendedPace);
      setLipSyncConfidence(alignment.confidence);
      setInfoMsg(
        `Lip Sync matched (${alignment.overlapPct}% window overlap): Offset ${alignment.offsetMs > 0 ? `+${alignment.offsetMs}` : alignment.offsetMs}ms · Pacing ${alignment.recommendedPace.toFixed(2)}x.`,
      );
      onAwardXp?.(25);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lip sync analysis failed.');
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
    (canvas: HTMLCanvasElement, video: HTMLVideoElement, timeSec: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;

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
      ctx.clearRect(0, 0, w, h);

      // Active segment cut transition envelope
      const activeSegIdx = segments.findIndex(
        (s) => timeSec >= s.startSec && timeSec <= s.endSec,
      );
      const activeSeg = activeSegIdx >= 0 ? segments[activeSegIdx] : undefined;
      let flashAlpha = 0;

      if (activeSeg && activeSeg.transitionType !== 'none') {
        const transDur = Math.max(0.15, activeSeg.transitionDurationSec || 0.5);
        const elapsed = timeSec - activeSeg.startSec;
        if (elapsed >= 0 && elapsed < transDur) {
          const rawProg = Math.min(1, Math.max(0, elapsed / transDur));
          const ease = 1 - Math.pow(1 - rawProg, 3);
          if (activeSeg.transitionType === 'crossfade') {
            ctx.globalAlpha = Math.max(0.15, ease);
          } else if (activeSeg.transitionType === 'slide') {
            ctx.translate((1 - ease) * w * 0.25, 0);
          } else if (activeSeg.transitionType === 'zoom') {
            const scale = 1 + (1 - ease) * 0.22;
            ctx.translate(w / 2, h / 2);
            ctx.scale(scale, scale);
            ctx.translate(-w / 2, -h / 2);
          } else if (activeSeg.transitionType === 'flash') {
            flashAlpha = (1 - ease) * 0.72;
          }
        }
      }

      if (shakeX !== 0 || shakeY !== 0) {
        ctx.translate(shakeX, shakeY);
      }

      // 1. Color & Cinema Look + Sharpness punch + Blur (skip software filter when neutral)
      const baseContrast = effects.colorEnabled ? effects.contrast : 100;
      const sharpnessBoost = effects.sharpness > 0 ? effects.sharpness * 0.18 : 0;
      const contrast = Math.round(baseContrast + sharpnessBoost);
      const saturation = effects.colorEnabled ? effects.saturation : 100;
      const brightness = effects.colorEnabled ? effects.brightness : 100;
      const blur = effects.blur;

      if (contrast === 100 && saturation === 100 && brightness === 100 && blur === 0) {
        ctx.filter = 'none';
      } else {
        ctx.filter = `contrast(${contrast}%) saturate(${saturation}%) brightness(${brightness}%) blur(${blur}px)`;
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();

      if (flashAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Teal-Orange Cinema LUT Grade Overlay
      if (effects.colorEnabled && effects.tealOrange) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        const lutGrad = ctx.createLinearGradient(0, 0, w, h);
        lutGrad.addColorStop(0, 'rgba(0, 168, 150, 0.18)'); // Teal shadows
        lutGrad.addColorStop(1, 'rgba(247, 127, 0, 0.18)'); // Orange highlights
        ctx.fillStyle = lutGrad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // 2. Glow / Bloom / Dreamy Highlight
      if (effects.glowEnabled && effects.glowIntensity > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.filter = `blur(${effects.glowRadius}px) brightness(130%)`;
        ctx.globalAlpha = effects.glowIntensity / 100;
        ctx.drawImage(video, 0, 0, w, h);
        ctx.restore();
      }

      // 4. Vignette Darkness
      if (effects.vignette > 0) {
        ctx.save();
        const rad = ctx.createRadialGradient(
          w / 2,
          h / 2,
          Math.min(w, h) * 0.28,
          w / 2,
          h / 2,
          Math.max(w, h) * 0.72,
        );
        rad.addColorStop(0, 'rgba(0,0,0,0)');
        rad.addColorStop(1, `rgba(0,0,0,${effects.vignette / 100})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Chromatic Glitch / Flash
      if (effects.chromaticFlash) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(video, 4, 0, w, h);
        ctx.drawImage(video, -4, 0, w, h);
        ctx.restore();
      }

      // Burn Captions / Subtitles
      if (burnSubtitles) {
        const activeCap = captions.find(
          (c) => timeSec >= c.startSec && timeSec <= c.endSec,
        );
        if (activeCap) {
          ctx.save();
          ctx.font = `bold ${captionFontSize}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';

          const text = activeCap.text;
          const textX = w / 2;
          const textY = h - 36;
          const metrics = ctx.measureText(text);
          const bgPad = 12;

          // Subtitle box background
          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          ctx.beginPath();
          ctx.roundRect(
            textX - metrics.width / 2 - bgPad,
            textY - captionFontSize - bgPad / 2,
            metrics.width + bgPad * 2,
            captionFontSize + bgPad + 4,
            6,
          );
          ctx.fill();

          // Subtitle stroke & fill
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 3;
          ctx.strokeText(text, textX, textY);
          ctx.fillStyle = '#F59E0B'; // Amber studio gold
          ctx.fillText(text, textX, textY);
          ctx.restore();
        }
      }
    },
    [effects, burnSubtitles, captions, captionFontSize, segments],
  );

  // Playback Loop for Canvas (draws at display refresh without 60fps React re-renders)
  useEffect(() => {
    const vid = videoRef.current;
    const canvas = previewCanvasRef.current;
    if (!vid || !canvas) return;

    if (!isPlaying) {
      playheadTimeRef.current = playheadTimeSec;
      drawVideoFrameToCanvas(canvas, vid, playheadTimeSec);
      return;
    }

    let rafId = 0;
    const renderLoop = () => {
      const curTime = vid.currentTime;
      playheadTimeRef.current = curTime;
      drawVideoFrameToCanvas(canvas, vid, curTime);

      const now = performance.now();
      if (now - lastPlayheadUiTsRef.current >= 100) {
        lastPlayheadUiTsRef.current = now;
        setPlayheadTimeSec(curTime);
      }

      if (!vid.paused && !vid.ended) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, drawVideoFrameToCanvas]);

  // Redraw static canvas when scrubbed or effects change while paused
  useEffect(() => {
    if (isPlaying) return;
    const vid = videoRef.current;
    const canvas = previewCanvasRef.current;
    if (!vid || !canvas) return;
    playheadTimeRef.current = playheadTimeSec;
    drawVideoFrameToCanvas(canvas, vid, playheadTimeSec);
  }, [isPlaying, playheadTimeSec, drawVideoFrameToCanvas]);

  const connectScheduledVoiceover = (
    ctx: AudioContext,
    destination: AudioNode,
  ): AudioBufferSourceNode | null => {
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
    const gain = ctx.createGain();
    gain.gain.value = dubbedVoiceMuted ? 0 : Math.max(0, dubbedVoiceVolume / 100);
    vSrc.connect(gain);
    gain.connect(destination);
    if (syncOffsetMs >= 0) {
      vSrc.start(ctx.currentTime + syncOffsetMs / 1000);
    } else {
      const skipSec = Math.min(Math.max(0, (vSrc.buffer?.duration ?? 0) - 0.05), Math.abs(syncOffsetMs) / 1000);
      vSrc.start(ctx.currentTime, skipSec);
    }
    return vSrc;
  };

  // Master Playback Toggle
  const handleTogglePlay = async () => {
    const vid = videoRef.current;
    if (!vid) return;

    if (isPlaying) {
      vid.pause();
      if (dubbedSourceRef.current) {
        try {
          dubbedSourceRef.current.stop();
        } catch {}
        dubbedSourceRef.current = null;
      }
      setIsPlaying(false);
    } else {
      try {
        await vid.play();
        setIsPlaying(true);
        if (voiceoverAudioBuffer) {
          const ctx = new AudioContext();
          audioContextRef.current = ctx;
          dubbedSourceRef.current = connectScheduledVoiceover(ctx, ctx.destination);
        }
      } catch {
        setErrorMsg('Video playback blocked. Tap play again.');
      }
    }
  };

  // Full-Duration WebM Export with Canvas + WebAudio
  const handleExportFullVideo = async () => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) {
      setErrorMsg('Import a video clip first before exporting.');
      return;
    }

    setIsExporting(true);
    setExportProgressPct(5);
    setExportStatus('Setting up full-duration audio buses & canvas encoder...');
    setErrorMsg('');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoWidth || 1280;
      canvas.height = videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable.');

      const mixCtx = new AudioContext();
      const dest = mixCtx.createMediaStreamDestination();

      // Bus 1: Stem Backing Music
      if (backingAudioBuffer) {
        const musicSrc = mixCtx.createBufferSource();
        if (stemEnabled && separatedStems) {
          const mixedStems = applyStemMixChannels(separatedStems, stemSettings);
          const stemBuf = mixCtx.createBuffer(
            mixedStems.length,
            mixedStems[0].length,
            separatedStems.sampleRate,
          );
          for (let c = 0; c < mixedStems.length; c++) {
            stemBuf.copyToChannel(mixedStems[c], c);
          }
          musicSrc.buffer = stemBuf;
        } else {
          musicSrc.buffer = backingAudioBuffer;
        }
        const bGain = mixCtx.createGain();
        bGain.gain.value = backgroundMusicMuted ? 0 : backgroundMusicVolume / 100;
        musicSrc.connect(bGain);
        bGain.connect(dest);
        musicSrc.start(0);
      }

      // Bus 2: Synchronized Voiceover Take
      connectScheduledVoiceover(mixCtx, dest);

      const stream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...stream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const recorderMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(combinedStream, {mimeType: recorderMime});
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      await new Promise<void>((resolve, reject) => {
        let rafId = 0;
        let finished = false;
        const totalDurSec = videoDurationSec;

        const finish = () => {
          if (finished) return;
          finished = true;
          if (recorder.state !== 'inactive') recorder.stop();
          vid.pause();
        };

        recorder.onstop = () => {
          cancelAnimationFrame(rafId);
          const webmBlob = new Blob(chunks, {type: 'video/webm'});
          triggerBlobDownload(
            webmBlob,
            `${videoFileName.replace(/\.[^/.]+$/, '') || 'voiceforge'}-master-dub-${Date.now()}.webm`,
          );
          void mixCtx.close();
          resolve();
        };

        recorder.onerror = (e) => {
          cancelAnimationFrame(rafId);
          void mixCtx.close();
          reject(e);
        };

        let lastExportUiTs = 0;
        const drawLoop = () => {
          drawVideoFrameToCanvas(canvas, vid, vid.currentTime);
          const nowTs = performance.now();
          if (nowTs - lastExportUiTs >= 200) {
            lastExportUiTs = nowTs;
            const pct = Math.min(99, Math.round((vid.currentTime / Math.max(0.1, totalDurSec)) * 100));
            setExportProgressPct(pct);
            setExportStatus(`Rendering ${vid.currentTime.toFixed(1)}s / ${totalDurSec.toFixed(1)}s (${pct}%)...`);
          }

          if (!finished) {
            rafId = requestAnimationFrame(drawLoop);
          }
        };

        vid.currentTime = 0;
        recorder.start();
        drawLoop();
        void vid.play().catch(() => {});

        window.setTimeout(finish, Math.round(totalDurSec * 1000) + 700);
      });

      setExportProgressPct(100);
      setExportStatus('Full-duration master video (.webm) rendered and downloaded.');
      onAwardXp?.(35);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  // Save Project to IndexedDB
  const handleSaveProject = async () => {
    const proj: StoredVideoProject = {
      id: currentProjectId || `proj-${Date.now()}`,
      title: projectTitle,
      videoFileName: videoFileName || 'video.mp4',
      updatedAt: new Date().toISOString(),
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
    };

    const res = await saveVideoProjectToIdb(proj);
    if (res.ok) {
      setCurrentProjectId(proj.id);
      const projs = await loadVideoProjectsFromIdb();
      setSavedProjects(projs);
      setInfoMsg(`Project "${projectTitle}" saved locally.`);
      onAwardXp?.(10);
    } else {
      setErrorMsg(`Save failed: ${res.error}`);
    }
  };

  const handleLoadProject = (proj: StoredVideoProject) => {
    setCurrentProjectId(proj.id);
    setSegments(
      proj.segments.map((s, idx) => ({
        id: s.id || `seg-${idx}`,
        name: s.name || `Clip ${idx + 1}`,
        startSec: s.startSec,
        endSec: s.endSec,
        transitionType: s.transitionType,
        transitionDurationSec: s.transitionDurationSec,
        speed: s.speed || 1.0,
      })),
    );
    setEffects((prev) => ({...prev, ...proj.effects}));
    setDubbedVoiceVolume(proj.audioMix.dubbedVoiceVolume);
    setOriginalVocalsVolume(proj.audioMix.originalVocalsVolume);
    setBackgroundMusicVolume(proj.audioMix.backgroundMusicVolume);
    setSyncOffsetMs(proj.audioMix.syncOffsetMs);
    if (proj.audioMix.voiceTakeId) setSelectedVoiceTakeId(proj.audioMix.voiceTakeId);
    setCaptions(proj.captions || []);
    setBurnSubtitles(proj.burnSubtitles);
    setInfoMsg(`Loaded project "${proj.title}".`);
  };

  const handleDeleteProject = async (id: string) => {
    await deleteVideoProjectFromIdb(id);
    const projs = await loadVideoProjectsFromIdb();
    setSavedProjects(projs);
    if (currentProjectId === id) setCurrentProjectId('');
    setInfoMsg('Project deleted from storage.');
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      {/* Top Studio Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400">
            <Film className="w-4 h-4 shrink-0" />
            <span>{t.videoEditorTitle}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100 mt-1">
            {projectTitle}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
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
            aria-label="Upload video file"
            onChange={(e) => void handleVideoFileSelected(e)}
            className="hidden"
          />
          <Tactile3DButton
            type="button"
            icon="film"
            iconSize="xs"
            variant="amber"
            onClick={() => videoInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap"
          >
            <span>{videoFileName ? 'Replace Video Clip' : 'Upload Video (.MP4 / .WebM)'}</span>
          </Tactile3DButton>

          <Tactile3DButton
            type="button"
            icon="projects"
            iconSize="xs"
            variant="dark"
            onClick={() => void handleSaveProject()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap"
          >
            <span>Save Project</span>
          </Tactile3DButton>

          <Tactile3DButton
            type="button"
            icon={isExporting ? undefined : 'video'}
            iconSize="xs"
            variant="dark"
            vfxTone="emerald"
            disabled={isExporting || !videoUrl}
            onClick={() => void handleExportFullVideo()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg !border-emerald-500/55 !text-emerald-200 hover:!border-emerald-400 px-4 py-2 text-xs sm:text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Exporting ({exportProgressPct}%)...</span>
              </>
            ) : (
              <span>Export Video (.WebM)</span>
            )}
          </Tactile3DButton>
        </div>
      </div>

      <CosmicProcessSimulation
        active={isExporting}
        phase={videoRenderSim.phase}
        theme="warp_render"
        progressPct={isExporting ? exportProgressPct : undefined}
        label="Warping Composite Timeline & 3-Bus Mix (.WebM)..."
        sublabel={exportStatus || 'Encoding 30fps live canvas effects, captions & synchronized buses'}
      />

      {/* Notifications */}
      {errorMsg && (
        <div role="alert" className="flex items-center gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3.5 text-xs sm:text-sm text-red-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}
      {infoMsg && (
        <div role="status" className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-200">
          <Check className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Main Dual-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Canvas Player, Controls & Scrubber */}
        <div
          data-cosmic-theme="violet-void"
          className="lg:col-span-7 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
        >
          <CosmicSceneBackdrop variant="video_composite_stage" />
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Composite Preview</span>
            {videoFileName && (
              <span className="font-mono text-amber-400 truncate max-w-[280px]">
                {videoFileName} ({videoDurationSec}s · {videoWidth}x{videoHeight})
              </span>
            )}
          </div>

          {/* Master Canvas Stage (with fallback video element mounted) */}
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.07] bg-black flex items-center justify-center">
            {videoUrl ? (
              <>
                <video
                  ref={videoRef}
                  src={videoUrl}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setVideoWidth(el.videoWidth || 1280);
                    setVideoHeight(el.videoHeight || 720);
                    const dur = Math.max(0.5, el.duration || 0);
                    if (dur > 0) {
                      setVideoDurationSec(dur);
                      setSegments([
                        {
                          id: `seg-${Date.now()}`,
                          name: 'Main Video',
                          startSec: 0,
                          endSec: dur,
                          transitionType: 'crossfade',
                          transitionDurationSec: 0.6,
                          speed: 1.0,
                        },
                      ]);
                    }
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden"
                />
                <canvas
                  ref={previewCanvasRef}
                  width={videoWidth}
                  height={videoHeight}
                  className="h-full w-full object-contain cursor-pointer"
                  onClick={() => void handleTogglePlay()}
                />
              </>
            ) : (
              <div className="aspect-video w-full rounded-lg border border-dashed border-sky-400/25 vf-cosmic-subcard flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Film className="w-12 h-12 text-slate-600" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-200">No video clip loaded yet</p>
                  <p className="text-xs text-slate-400 max-w-sm">
                    Upload an MP4, WebM, or MOV clip to trim segments, layer live effects, and match dialogue with AI lip-sync.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Player Transport & Time Controls */}
          <div className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Tactile3DButton
                type="button"
                variant="amber"
                disabled={!videoUrl}
                onClick={() => void handleTogglePlay()}
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg px-2.5 disabled:opacity-40"
                aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </Tactile3DButton>

              <Tactile3DButton
                type="button"
                variant="dark"
                disabled={!videoUrl}
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    playheadTimeRef.current = 0;
                    setPlayheadTimeSec(0);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-lg px-3 text-xs disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </Tactile3DButton>

              <Tactile3DButton
                type="button"
                icon="fx"
                iconSize="xs"
                variant="dark"
                disabled={!videoUrl}
                onClick={handleSplitAtPlayhead}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-amber-300 disabled:opacity-40"
              >
                <span>Split at Cut ({playheadTimeSec.toFixed(1)}s)</span>
              </Tactile3DButton>
            </div>

            <div className="flex items-center gap-3">
              <div className="font-mono text-xs text-slate-300">
                <span className="text-amber-400">{playheadTimeSec.toFixed(2)}s</span> / {videoDurationSec.toFixed(2)}s
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={historyStack.length === 0}
                  onClick={handleUndoTimeline}
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                  title="Undo timeline cut (Ctrl+Z)"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={futureStack.length === 0}
                  onClick={handleRedoTimeline}
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                  title="Redo timeline cut (Ctrl+Y)"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Scrubber Range Input */}
          <div className="space-y-1">
            <label htmlFor="video-playhead-scrubber" className="sr-only">
              Seek video playhead
            </label>
            <input
              id="video-playhead-scrubber"
              name="videoPlayheadScrubber"
              type="range"
              min={0}
              max={videoDurationSec || 0}
              step={0.05}
              value={playheadTimeSec}
              onChange={(e) => {
                const sec = Number(e.target.value);
                playheadTimeRef.current = sec;
                setPlayheadTimeSec(sec);
                if (videoRef.current) {
                  videoRef.current.currentTime = sec;
                }
              }}
              className="w-full studio-slider"
              aria-label="Seek video playhead"
            />
          </div>

          {/* Multi-Segment Timeline Tracks Display */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Multi-Clip Timeline ({segments.length} segment{segments.length > 1 ? 's' : ''})
              </span>
              <span className="text-[11px] text-slate-400">Click a clip to select &amp; edit transition</span>
            </div>

            <div className="space-y-2">
              {segments.map((seg, idx) => {
                const segThemeMap: Record<TransitionType, CosmicThemeName> = {
                  crossfade: 'aurora-calm',
                  slide: 'cyan-wave',
                  zoom: 'violet-void',
                  flash: 'magma-shatter',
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
                  <CosmicSceneBackdrop variant="voice_trimmer_laser" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">{seg.name}</span>
                      <span className="font-mono text-[11px] text-amber-400">
                        {seg.startSec.toFixed(1)}s – {seg.endSec.toFixed(1)}s ({(seg.endSec - seg.startSec).toFixed(1)}s)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Transition selector between cuts */}
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`video-seg-transition-${seg.id}`}
                          className="text-[11px] text-slate-400"
                        >
                          Cut Transition:
                        </label>
                        <select
                          id={`video-seg-transition-${seg.id}`}
                          name={`segmentTransition-${idx}`}
                          aria-label={`Cut transition for ${seg.name}`}
                          value={seg.transitionType}
                          onChange={(e) => {
                            const val = e.target.value as TransitionType;
                            const next = [...segments];
                            next[idx] = {...next[idx], transitionType: val};
                            pushTimelineState(next);
                          }}
                          className="rounded border border-slate-700 bg-[#11151E] px-2 py-0.5 text-[11px] text-slate-200 font-medium"
                        >
                          <option value="crossfade">Crossfade / Dissolve</option>
                          <option value="slide">Slide / Wipe</option>
                          <option value="zoom">Zoom In/Out Punch</option>
                          <option value="flash">Flash / Glitch Cut</option>
                          <option value="none">Hard Cut (None)</option>
                        </select>
                      </div>

                      {/* Clip Actions */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSegment('left');
                        }}
                        disabled={idx === 0}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                        title="Move Clip Left"
                      >
                        <MoveLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveSegment('right');
                        }}
                        disabled={idx === segments.length - 1}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                        title="Move Clip Right"
                      >
                        <MoveRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateSegment(idx);
                        }}
                        className="p-1 rounded bg-[#11151E] hover:bg-slate-800 text-slate-400"
                        title="Duplicate Clip"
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
                        title="Delete Clip"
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
                          label: 'Trim Start',
                          min: 0,
                          max: Math.max(0, seg.endSec - 0.5),
                        },
                        {
                          key: 'endSec' as const,
                          id: `video-seg-trim-end-${seg.id}`,
                          name: `segmentTrimEnd-${idx}`,
                          label: 'Trim End',
                          min: seg.startSec + 0.5,
                          max: videoDurationSec,
                        },
                      ].map((trim) => (
                        <div key={trim.id}>
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <label htmlFor={trim.id}>{trim.label}</label>
                            <span className="font-mono text-amber-400">{seg[trim.key].toFixed(2)}s</span>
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
                captions: 'indigo-warp',
                projects: 'aurora-calm',
              } as Record<typeof activeTabSection, CosmicThemeName>
            )[activeTabSection]
          }
          className="lg:col-span-5 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-5"
        >
          {/* Section Navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-white/[0.07] pb-3.5 overflow-x-auto no-scrollbar">
            <Tactile3DButton
              type="button"
              icon="fx"
              iconSize="xs"
              variant={activeTabSection === 'effects' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('effects')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>Effects (4)</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="lipsync"
              iconSize="xs"
              variant={activeTabSection === 'lipsync' ? 'amber' : 'dark'}
              vfxTone="cyan"
              onClick={() => setActiveTabSection('lipsync')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>Lip-Sync &amp; Timing</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="stems"
              iconSize="xs"
              variant={activeTabSection === 'audio' ? 'amber' : 'dark'}
              vfxTone="emerald"
              onClick={() => setActiveTabSection('audio')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>Stems &amp; Mixer</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="captions"
              iconSize="xs"
              variant={activeTabSection === 'captions' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('captions')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>Captions</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="projects"
              iconSize="xs"
              variant={activeTabSection === 'projects' ? 'amber' : 'dark'}
              onClick={() => setActiveTabSection('projects')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <span>Projects ({savedProjects.length})</span>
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
                ? 'Isolating Dialogue & Music Stems...'
                : isAnalyzingLipSync
                  ? 'Aligning Lip Windows with OLA Stretch...'
                  : isSamplingVisualMotion
                    ? 'Scanning Frame Luminance & Lip Cadence...'
                    : 'Analyzing Video Scene & Speech Cues...'
            }
            sublabel="Computing frame motion vectors, speech energy & phase stems"
          />

          <ModeSpatialPanel
            modeKey={activeTabSection}
            signature={
              (
                {
                  timeline: 'gates',
                  effects: 'nova',
                  lipsync: 'nebula',
                  audio: 'singularity',
                  captions: 'constellation',
                  projects: 'astrolabe',
                } as Record<typeof activeTabSection, CosmicSignature>
              )[activeTabSection]
            }
          >
          {/* TAB 1: 4 STACKABLE LIVE EFFECTS */}
          {activeTabSection === 'effects' && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-100">Layered Live Effects</h3>
                <p className="text-xs text-slate-400">
                  Layer all 4 visual effects simultaneously. All active layers render live on Canvas and in the exported WebM.
                </p>
              </div>

              {(
                [
                  {
                    title: '1. Color & Cinema Look',
                    toggle: {id: 'video-fx-color-enabled', name: 'colorEnabled' as const},
                    sliders: [
                      {id: 'video-fx-contrast', name: 'contrast' as const, label: 'Contrast', min: 50, max: 180, step: 5, unit: '%'},
                      {id: 'video-fx-saturation', name: 'saturation' as const, label: 'Saturation', min: 0, max: 200, step: 5, unit: '%'},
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
                    toggle: {id: 'video-fx-glow-enabled', name: 'glowEnabled' as const},
                    sliders: [
                      {id: 'video-fx-glow-intensity', name: 'glowIntensity' as const, label: 'Glow Intensity', min: 0, max: 100, step: 5, unit: '%'},
                      {id: 'video-fx-glow-radius', name: 'glowRadius' as const, label: 'Glow Diffusion Radius', min: 5, max: 40, step: 1, unit: 'px'},
                    ],
                  },
                  {
                    title: '3. Motion Shake & Punch',
                    toggle: {id: 'video-fx-shake-enabled', name: 'shakeEnabled' as const},
                    sliders: [
                      {id: 'video-fx-shake-intensity', name: 'shakeIntensity' as const, label: 'Shake Amplitude', min: 0, max: 40, step: 2, unit: 'px'},
                      {id: 'video-fx-shake-frequency', name: 'shakeFrequency' as const, label: 'Shake Frequency', min: 2, max: 20, step: 1, unit: ' Hz'},
                    ],
                  },
                  {
                    title: '4. Vignette, Blur & Chromatic Flash',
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
                ] as const
              ).map((group, fxIdx) => {
                const fxThemes: CosmicThemeName[] = [
                  'sapphire-prism',
                  'solar-flare',
                  'magma-shatter',
                  'plasma-fusion',
                ];
                const fxVariants: CosmicSceneVariant[] = [
                  'video_fx_cinema',
                  'video_fx_bloom',
                  'video_fx_quake',
                  'video_fx_chromatic',
                ];
                return (
                <div
                  key={group.title}
                  data-cosmic-theme={fxThemes[fxIdx]}
                  className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
                >
                  <CosmicSceneBackdrop variant={fxVariants[fxIdx]} />
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">{group.title}</span>
                    {'toggle' in group && group.toggle && (
                      <label htmlFor={group.toggle.id} className="flex items-center gap-2 cursor-pointer text-xs text-slate-400">
                        <input
                          id={group.toggle.id}
                          name={group.toggle.name}
                          type="checkbox"
                          checked={effects[group.toggle.name]}
                          onChange={(e) => setEffects((p) => ({...p, [group.toggle!.name]: e.target.checked}))}
                          className="rounded border-slate-700 bg-[#11151E] text-amber-500 focus:ring-amber-500"
                        />
                        <span>Active</span>
                      </label>
                    )}
                  </div>
                  <div className="space-y-2 text-xs">
                    {group.sliders.map((sl) => (
                      <div key={sl.id}>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <label htmlFor={sl.id}>{sl.label}</label>
                          <span className="font-mono text-amber-400">{effects[sl.name]}{sl.unit}</span>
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
                    {'extraToggle' in group && group.extraToggle && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-300">{group.extraToggle.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEffects((p) => ({...p, [group.extraToggle!.key]: !p[group.extraToggle!.key]}))
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                            effects[group.extraToggle.key]
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-slate-700 bg-[#11151E] text-slate-400'
                          }`}
                        >
                          {effects[group.extraToggle.key] ? group.extraToggle.onText : group.extraToggle.offText}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: AI DIALOGUE-TO-LIP TIMING SYNC ENGINE */}
          {activeTabSection === 'lipsync' && (
            <div className="space-y-5">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                  <Zap className="w-4 h-4" />
                  <span>AI Dialogue-to-Lip Timing &amp; Pacing Engine</span>
                </div>
                <p className="text-xs text-slate-400">
                  Detect target speech/motion windows directly from video frames or audio, align voiceover timing with pitch-preserving OLA stretch (0.85x–1.15x), and generate scene beat captions.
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
                    <span>{isSamplingVisualMotion ? 'Scanning Frames...' : 'Detect Lip / Motion Cues'}</span>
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
                    <span>{isRecognizingVideoScene ? 'Listening to Clip...' : 'AI Scene & Speech Cues'}</span>
                  </Tactile3DButton>
                </div>

                {(detectedSceneSummary || detectedAudioTranscript) && (
                  <div className="rounded border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-1 text-[11px]">
                    {detectedSceneSummary && (
                      <p className="text-slate-200">
                        <span className="font-semibold text-amber-300">Scene Readout:</span>{' '}
                        {detectedSceneSummary}
                      </p>
                    )}
                    {detectedAudioTranscript && (
                      <p className="text-slate-400">
                        <span className="font-semibold text-emerald-300">Heard in Raw Audio:</span>{' '}
                        {detectedAudioTranscript}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Voiceover Take Selector */}
              <div
                data-cosmic-theme="indigo-warp"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
              >
                <CosmicSceneBackdrop variant="voice_stem_fission" />
                <label htmlFor="video-lip-voice-take" className="block text-xs font-semibold text-slate-200">
                  Select Dubbed Voice Take
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id="video-lip-voice-take"
                    name="selectedVoiceTakeId"
                    value={selectedVoiceTakeId}
                    onChange={(e) => setSelectedVoiceTakeId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-700 bg-[#11151E] px-3 py-2 text-xs text-slate-100 font-mono"
                  >
                    <option value="">-- Choose from {storedRecordings.length} Recorded Takes --</option>
                    {storedRecordings.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.title} ({rec.durationSec?.toFixed(1) || '0'}s)
                      </option>
                    ))}
                  </select>

                  <input
                    ref={voiceInputRef}
                    id="video-lip-voice-upload"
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
                    className="px-3 py-2 rounded-lg border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-xs font-medium text-slate-300 whitespace-nowrap"
                  >
                    Upload .WAV
                  </button>
                </div>

                {voiceoverFileName && (
                  <p className="text-[11px] font-mono text-emerald-400">
                    Active Voice: {voiceoverFileName} ({voiceoverAudioBuffer?.duration.toFixed(2)}s)
                  </p>
                )}
              </div>

              {/* 1-Click AI Alignment & Visual Timeline Track */}
              <div
                data-cosmic-theme="cyan-wave"
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 vf-cosmic-subcard p-4 space-y-3"
              >
                <CosmicSceneBackdrop variant="video_lip_sync" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">Auto Dialogue-to-Lip Timing</span>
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
                    <span>{isAnalyzingLipSync ? 'Analyzing Envelopes...' : '1-Click Smart Align'}</span>
                  </Tactile3DButton>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2 flex items-center justify-between">
                    <span className="text-slate-400">Video Cues:</span>
                    <span className="font-mono text-amber-400">{videoLipWindows.length}</span>
                  </div>
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2 flex items-center justify-between">
                    <span className="text-slate-400">Voice Phrases:</span>
                    <span className="font-mono text-emerald-400">{voiceLipWindows.length}</span>
                  </div>
                </div>

                {/* Live Visual Lip-Alignment Window Track */}
                {(videoLipWindows.length > 0 || voiceLipWindows.length > 0) && (
                  <div className={`rounded-lg border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-2 ${videoAiSim.revealClass}`}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 font-semibold">Visual Cue Alignment Map</span>
                      <span className="font-mono text-emerald-400">
                        {lipAlignmentReport.overlapPct}% overlap · {lipAlignmentReport.matchedCues}/{lipAlignmentReport.totalTargetCues} matched · Δ {lipAlignmentReport.avgDeltaMs}ms
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] text-amber-300">Video Lip / Speech Windows</div>
                      <div className="relative h-3.5 w-full rounded bg-slate-900 overflow-hidden">
                        {videoLipWindows.map((w, idx) => {
                          const total = Math.max(videoDurationSec, 1);
                          const leftPct = Math.max(0, Math.min(100, (w.startSec / total) * 100));
                          const widthPct = Math.max(1.5, Math.min(100 - leftPct, ((w.endSec - w.startSec) / total) * 100));
                          return (
                            <div
                              key={`vid-win-${idx}`}
                              className="absolute top-0.5 bottom-0.5 rounded-sm bg-amber-400/85"
                              style={{left: `${leftPct}%`, width: `${widthPct}%`}}
                              title={`Video cue ${w.startSec.toFixed(2)}s - ${w.endSec.toFixed(2)}s`}
                            />
                          );
                        })}
                      </div>

                      <div className="text-[10px] text-emerald-300">Shifted &amp; Stretched Voiceover Take</div>
                      <div className="relative h-3.5 w-full rounded bg-slate-900 overflow-hidden">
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
                              title={`Voice cue ${w.startSec.toFixed(2)}s - ${w.endSec.toFixed(2)}s`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {lipSyncConfidence !== null && (
                  <div className="rounded vf-cosmic-subcard border border-white/[0.08] p-2 text-xs flex justify-between">
                    <span className="text-slate-400">Sync Match Confidence:</span>
                    <span className="font-mono text-emerald-400">{Math.round(lipSyncConfidence * 100)}%</span>
                  </div>
                )}
              </div>

              {/* Fine-Tuning & Manual Nudges */}
              <div
                data-cosmic-theme="emerald-crown"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3 text-xs"
              >
                <CosmicSceneBackdrop variant="voice_trimmer_laser" />
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-200">A/V Sync Offset Fine-Tune</span>
                  <button
                    type="button"
                    onClick={handleAutoSnapLipCue}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium text-[11px]"
                  >
                    Auto-Snap to First Lip Cue
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <label htmlFor="video-lip-sync-offset">Sync Offset (positive delays voice, negative trims lead-in)</label>
                    <span className="font-mono text-amber-400">
                      {syncOffsetMs > 0 ? `+${syncOffsetMs}` : syncOffsetMs} ms
                    </span>
                  </div>
                  <input
                    id="video-lip-sync-offset"
                    name="syncOffsetMs"
                    type="range"
                    min={-1200}
                    max={1200}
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
                          delta === 0 ? 0 : Math.max(-1200, Math.min(1200, p + delta)),
                        )
                      }
                      className={`px-2 py-1 rounded bg-[#11151E] border border-slate-700 hover:bg-slate-800 font-mono text-[11px] ${
                        delta === 0 ? 'text-amber-300' : ''
                      }`}
                    >
                      {delta > 0 ? `+${delta}ms` : `${delta}ms`}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <label htmlFor="video-lip-pace-stretch">Subtle OLA Pace Stretch</label>
                    <span className="font-mono text-amber-400">{subtlePaceStretch.toFixed(2)}x</span>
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

                <p className="text-[11px] text-slate-500 pt-1 border-t border-white/[0.07] leading-relaxed">
                  Note: Timing sync aligns speech envelope and pace using OLA stretching and 3-bus mixing; video faces are not modified.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: STEMS & AUDIO MIXER */}
          {activeTabSection === 'audio' && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-100">Vocal &amp; Music Stem Mixer</h3>
                <p className="text-xs text-slate-400">
                  Separate dialogue vocals from backing music, then balance all 3 tracks.
                </p>
              </div>

              {/* Stem Separation Action */}
              <div
                data-cosmic-theme="emerald-crown"
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-3"
              >
                <CosmicSceneBackdrop variant="voice_stem_fission" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">Stem Splitter</span>
                  <Tactile3DButton
                    type="button"
                    icon={isSeparatingStems ? undefined : 'stems'}
                    iconSize="xs"
                    variant="amber"
                    vfxTone="emerald"
                    disabled={!backingAudioBuffer || isSeparatingStems}
                    onClick={() => void handleRunStemSeparation()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-bold disabled:opacity-40"
                  >
                    {isSeparatingStems && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{separatedStems ? 'Re-Separate Stems' : 'Separate Vocals & Music'}</span>
                  </Tactile3DButton>
                </div>

                {separatedStems && (
                  <div className={`flex items-center gap-2 pt-1 ${videoAiSim.revealClass}`}>
                    <button
                      type="button"
                      onClick={() => handleExportStemWav('vocals')}
                      className="flex-1 py-1.5 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-[11px] font-medium text-amber-300"
                    >
                      Export Vocals (.WAV)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportStemWav('instrumental')}
                      className="flex-1 py-1.5 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 text-[11px] font-medium text-emerald-300"
                    >
                      Export Instrumental (.WAV)
                    </button>
                  </div>
                )}
              </div>

              {/* 3-Bus Audio Mixer */}
              <div className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-4">
                <span className="text-xs font-semibold text-slate-200">3-Bus Track Volume Mixer</span>

                {[
                  {
                    id: 'video-mix-dubbed-voice',
                    name: 'dubbedVoiceVolume',
                    label: '1. Dubbed Voiceover',
                    target: 'dubbed voiceover',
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
                    label: '2. Original Video Vocals',
                    target: 'original video vocals',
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
                    label: '3. Background Music & Ambience',
                    target: 'background music',
                    muted: backgroundMusicMuted,
                    setMuted: setBackgroundMusicMuted,
                    volume: backgroundMusicVolume,
                    setVolume: setBackgroundMusicVolume,
                    cosmicTheme: 'emerald-crown' as CosmicThemeName,
                    sceneVariant: 'video_mixer_bus_bgm' as CosmicSceneVariant,
                  },
                ].map((bus) => (
                  <div
                    key={bus.id}
                    data-cosmic-theme={bus.cosmicTheme}
                    className="vf-cosmic-subcard rounded-lg border border-white/[0.08] p-2.5 space-y-1.5 text-xs"
                  >
                    <CosmicSceneBackdrop variant={bus.sceneVariant} />
                    <div className="flex items-center justify-between">
                      <label htmlFor={bus.id} className="text-slate-300 font-medium">
                        {bus.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={bus.muted ? `Unmute ${bus.target}` : `Mute ${bus.target}`}
                          onClick={() => bus.setMuted(!bus.muted)}
                          className={`p-1 rounded ${bus.muted ? 'bg-red-950/60 text-red-400' : 'text-slate-400'}`}
                        >
                          {bus.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                        <span className="font-mono text-amber-400">{bus.muted ? 'MUTED' : `${bus.volume}%`}</span>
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
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: CAPTIONS & SUBTITLES */}
          {activeTabSection === 'captions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100">Dialogue Captions</span>
                <label htmlFor="video-captions-burn" className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    id="video-captions-burn"
                    name="burnSubtitles"
                    type="checkbox"
                    checked={burnSubtitles}
                    onChange={(e) => setBurnSubtitles(e.target.checked)}
                    className="rounded border-slate-700 bg-[#11151E] text-amber-500 focus:ring-amber-500"
                  />
                  <span>Burn into Video</span>
                </label>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label htmlFor="video-captions-font-size" className="text-slate-400">
                  Subtitle Font Size:
                </label>
                <div className="flex items-center gap-2 font-mono">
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
                  <span className="text-amber-400">{captionFontSize}px</span>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {captions.map((cap, idx) => (
                  <div
                    key={cap.id}
                    data-cosmic-theme="indigo-warp"
                    className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-2.5 space-y-2 text-xs"
                  >
                    <CosmicSceneBackdrop variant="video_captions_constellation" />
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-amber-400 text-[11px]">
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
                      className="w-full rounded border border-slate-700 bg-[#11151E] px-2.5 py-1 text-xs text-slate-100"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  const newCap: VideoCaption = {
                    id: `cap-${Date.now()}`,
                    startSec: playheadTimeSec,
                    endSec: Math.min(videoDurationSec, playheadTimeSec + 3),
                    text: 'New subtitle cue text',
                  };
                  setCaptions([...captions, newCap]);
                }}
                className="w-full py-2 rounded-lg border border-dashed border-sky-400/30 vf-cosmic-subcard hover:bg-slate-800/70 text-xs font-medium text-slate-300 inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>Add Caption Cue at {playheadTimeSec.toFixed(1)}s</span>
              </button>
            </div>
          )}

          {/* TAB 5: SAVED PROJECTS (IndexedDB) */}
          {activeTabSection === 'projects' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100">Saved Projects</span>
                <button
                  type="button"
                  onClick={() => void handleSaveProject()}
                  className="min-h-[30px] inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2.5 text-xs font-bold text-slate-950"
                >
                  <Save className="w-3 h-3" />
                  <span>Save Current</span>
                </button>
              </div>

              <div className="space-y-2">
                <label htmlFor="video-project-title" className="block text-xs font-medium text-slate-400">
                  Project Title
                </label>
                <input
                  id="video-project-title"
                  name="projectTitle"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3 py-1.5 text-xs text-slate-100"
                />
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {savedProjects.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 text-center">
                    No saved projects yet. Click &ldquo;Save Project&rdquo; to store your cuts and effects.
                  </p>
                ) : (
                  savedProjects.map((p) => (
                    <div
                      key={p.id}
                      data-cosmic-theme="aurora-calm"
                      className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3 flex items-center justify-between text-xs"
                    >
                      <CosmicSceneBackdrop variant="video_projects_vault" />
                      <div>
                        <p className="font-semibold text-slate-200">{p.title}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {p.segments.length} clips · {new Date(p.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleLoadProject(p)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(p.id)}
                          className="p-1 rounded hover:bg-red-950/40 text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
          </ModeSpatialPanel>
        </div>
      </div>
    </div>
  );
});
