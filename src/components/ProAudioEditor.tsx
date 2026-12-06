import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Clock,
  Download,
  Layers,
  Loader2,
  Redo2,
  RotateCcw,
  Sliders,
  Square,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop, type CosmicThemeName} from './CosmicFeatureScenes';
import {type FxPresetId} from '../data/voiceCatalog';
import {
  FX_PRESETS,
  STEM_PRESETS,
  applyBrickwallLimiter,
  applyFormantTiltChannel,
  applyRoboticRingModChannel,
  applySmoothNoiseGate,
  applyStemMixChannels,
  applyWetDryMixChannels,
  audioBufferToChannels,
  buildFxChainSettings,
  buildStemSeparatorSettings,
  computeTrimSamples,
  cutSegmentWithCrossfade,
  encodeMp3FromChannels,
  encodeWavFromChannels,
  extractWaveformPeaks,
  processPitchAndPaceChannels,
  separateVocalAndMusicStems,
  triggerBlobDownload,
  type FxChainSettings,
  type SeparatedStemsResult,
  type StemPresetId,
  type StemSeparatorSettings,
  type VocalAcousticDiagnostics,
} from '../utils/audioAnalysis';
import {getUiStrings} from '../utils/i18n';

export interface StudioTake {
  id: string;
  title: string;
  createdAt: string;
  durationSec: number;
  audioBuffer: AudioBuffer;
  blob: Blob;
  mimeType: string;
  avgPitchHz: number;
  pitchStability: number;
  peakDb: number;
  diagnostics?: VocalAcousticDiagnostics;
}

interface ProAudioEditorProps {
  uiLanguage?: string;
  take: StudioTake | null;
  defaultPresetId: FxPresetId;
  videoElement: HTMLVideoElement | null;
  hasCustomVideo: boolean;
  backingAudioBuffer: AudioBuffer | null;
  originalVideoMixPct: number;
  onChangeOriginalVideoMix: (pct: number) => void;
  onUpdateTakeBuffer: (takeId: string, updatedBuffer: AudioBuffer) => void;
  onAwardXp?: (amount: number) => void;
}

const reverbImpulseCache = new Map<string, [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]>();

function createReverbImpulse(ctx: BaseAudioContext, seconds = 1.4, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const key = `${rate}:${length}:${decay}`;
  let channels = reverbImpulseCache.get(key);
  if (!channels) {
    const left = new Float32Array(new ArrayBuffer(length * 4));
    const right = new Float32Array(new ArrayBuffer(length * 4));
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      left[i] = (Math.random() * 2 - 1) * env;
      right[i] = (Math.random() * 2 - 1) * env;
    }
    channels = [left, right];
    reverbImpulseCache.set(key, channels);
  }
  const impulse = ctx.createBuffer(2, length, rate);
  impulse.copyToChannel(channels[0], 0);
  impulse.copyToChannel(channels[1], 1);
  return impulse;
}

function bufferToChannels(buffer: AudioBuffer): Float32Array<ArrayBuffer>[] {
  const chs: Float32Array<ArrayBuffer>[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    const copy = new Float32Array(new ArrayBuffer(src.length * 4));
    copy.set(src);
    chs.push(copy);
  }
  return chs;
}

function channelsToAudioBuffer(
  ctx: BaseAudioContext,
  channels: Float32Array[],
  sampleRate: number,
): AudioBuffer {
  const chCount = Math.max(1, channels.length);
  const length = Math.max(1, channels[0]?.length || 1);
  const buf = ctx.createBuffer(chCount, length, sampleRate);
  for (let c = 0; c < chCount; c++) {
    const src = channels[c] || channels[0];
    const copy = new Float32Array(new ArrayBuffer(length * 4));
    copy.set(src.subarray(0, length));
    buf.copyToChannel(copy, c);
  }
  return buf;
}

export const ProAudioEditor: React.FC<ProAudioEditorProps> = React.memo(({
  uiLanguage = 'English',
  take,
  defaultPresetId,
  videoElement,
  hasCustomVideo,
  backingAudioBuffer,
  originalVideoMixPct,
  onChangeOriginalVideoMix,
  onUpdateTakeBuffer,
  onAwardXp,
}) => {
  const t = getUiStrings(uiLanguage);
  const [fx, setFx] = useState<FxChainSettings>(() => buildFxChainSettings(defaultPresetId));
  const [trimStartRatio, setTrimStartRatio] = useState(0);
  const [trimEndRatio, setTrimEndRatio] = useState(1);
  const [splitStartRatio, setSplitStartRatio] = useState(0.4);
  const [splitEndRatio, setSplitEndRatio] = useState(0.55);
  const [syncOffsetMs, setSyncOffsetMs] = useState(0);
  const [isABComparing, setIsABComparing] = useState(false);

  // Undo / Redo waveform edit history
  const [undoStack, setUndoStack] = useState<AudioBuffer[]>([]);
  const [redoStack, setRedoStack] = useState<AudioBuffer[]>([]);

  // CapCut-style Vocal Remover & Music Stem Separator state
  const [stemEnabled, setStemEnabled] = useState(false);
  const [stemSourceChoice, setStemSourceChoice] = useState<'backing' | 'take'>(
    backingAudioBuffer ? 'backing' : 'take',
  );
  const [stemSettings, setStemSettings] = useState<StemSeparatorSettings>(() =>
    buildStemSeparatorSettings('balanced'),
  );
  const [separatedStems, setSeparatedStems] = useState<SeparatedStemsResult | null>(null);
  const [isSeparatingStems, setIsSeparatingStems] = useState(false);

  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exportFormat, setExportFormat] = useState<'wav' | 'mp3' | 'webm'>('wav');

  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const backingPreviewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const previewSyncTimerRef = useRef<number | null>(null);
  const exportSim = useCosmicSimulation(isExporting, Boolean(exportStatus), false);
  const stemSim = useCosmicSimulation(isSeparatingStems, Boolean(separatedStems), false);

  useEffect(() => {
    setFx((prev) => ({
      ...buildFxChainSettings(defaultPresetId),
      backgroundVolume: prev.backgroundVolume,
    }));
  }, [defaultPresetId]);

  useEffect(() => {
    setTrimStartRatio(0);
    setTrimEndRatio(1);
    setUndoStack([]);
    setRedoStack([]);
    setExportStatus('');
  }, [take?.id]);

  useEffect(() => {
    if (backingAudioBuffer) {
      setStemSourceChoice('backing');
    } else {
      setStemSourceChoice('take');
    }
    setSeparatedStems(null);
  }, [backingAudioBuffer, take?.id]);

  useEffect(() => {
    if (hasCustomVideo) {
      setExportFormat('webm');
    } else {
      setExportFormat((prev) => (prev === 'webm' ? 'wav' : prev));
    }
  }, [hasCustomVideo]);

  const clearPreviewNodes = () => {
    if (previewSyncTimerRef.current) {
      window.clearTimeout(previewSyncTimerRef.current);
      previewSyncTimerRef.current = null;
    }
    [previewSrcRef, backingPreviewSrcRef].forEach((ref) => {
      if (ref.current) {
        try {
          ref.current.stop();
        } catch {
          // ignore
        }
        ref.current = null;
      }
    });
  };

  useEffect(() => {
    return () => {
      clearPreviewNodes();
      if (previewCtxRef.current) void previewCtxRef.current.close();
    };
  }, []);

  const peaks = useMemo(() => {
    if (!take) return [];
    const mono = take.audioBuffer.getChannelData(0);
    return extractWaveformPeaks(mono, 84);
  }, [take]);

  const stopPreview = () => {
    clearPreviewNodes();
    if (videoElement && !videoElement.paused) {
      videoElement.pause();
    }
    setIsPlayingPreview(false);
  };

  const runStemSeparation = (sourceChoice = stemSourceChoice): SeparatedStemsResult | null => {
    const targetBuf =
      sourceChoice === 'backing' && backingAudioBuffer
        ? backingAudioBuffer
        : take?.audioBuffer || backingAudioBuffer;
    if (!targetBuf) return null;

    setIsSeparatingStems(true);
    try {
      const channels = bufferToChannels(targetBuf);
      const result = separateVocalAndMusicStems(channels, targetBuf.sampleRate);
      setSeparatedStems(result);
      setStemEnabled(true);
      stemSim.triggerPulse();
      return result;
    } finally {
      setIsSeparatingStems(false);
    }
  };

  const handleSelectStemPreset = (preset: StemPresetId) => {
    const next = buildStemSeparatorSettings(preset);
    setStemSettings(next);
    if (!separatedStems) {
      runStemSeparation();
    } else {
      setStemEnabled(true);
    }
  };

  const handleExportStemWav = (kind: 'instrumental' | 'vocals') => {
    const stems = separatedStems || runStemSeparation();
    if (!stems) return;
    const rawChannels = kind === 'instrumental' ? stems.instrumentalChannels : stems.vocalsChannels;
    const limited = applyBrickwallLimiter(rawChannels, -1.5, stems.sampleRate);
    const wavBytes = encodeWavFromChannels(limited, stems.sampleRate);
    const blob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
    triggerBlobDownload(blob, `voiceforge-${kind}-stem-${Date.now()}.wav`);
    setExportStatus(
      `${kind === 'instrumental' ? 'Music / Instrumental' : 'Isolated Vocals'} stem (.WAV) downloaded.`,
    );
    onAwardXp?.(15);
  };

  /**
   * Step 1 of Vocal FX Signal Routing:
   * Trim -> Smooth Attack/Hold/Release Noise Gate -> Independent OLA Pitch Shift + Playback Pace.
   */
  const buildTrimmedPitchPacedVoice = (
    ctx: BaseAudioContext,
    sourceBuffer: AudioBuffer,
    bypassFx = false,
  ): AudioBuffer => {
    const {startSample, endSample} = computeTrimSamples(
      sourceBuffer.length,
      trimStartRatio,
      trimEndRatio,
      Math.floor(sourceBuffer.sampleRate * 0.2),
    );
    const rawTrimChannels: Float32Array[] = [];
    for (let ch = 0; ch < sourceBuffer.numberOfChannels; ch++) {
      rawTrimChannels.push(sourceBuffer.getChannelData(ch).slice(startSample, endSample));
    }

    if (bypassFx) {
      return channelsToAudioBuffer(ctx, rawTrimChannels, sourceBuffer.sampleRate);
    }

    const gatedChannels = rawTrimChannels.map((slice) =>
      applySmoothNoiseGate(slice, fx.noiseGateThresholdDb, sourceBuffer.sampleRate),
    );

    const stretchedChannels = processPitchAndPaceChannels(
      gatedChannels,
      fx.pitchSemitones,
      fx.paceRate,
      sourceBuffer.sampleRate,
    );

    const formantChannels = stretchedChannels.map((ch) =>
      applyFormantTiltChannel(ch, fx.formantTilt, sourceBuffer.sampleRate),
    );

    const synthChannels =
      fx.roboticModHz && fx.roboticModHz > 0
        ? formantChannels.map((ch) =>
            applyRoboticRingModChannel(ch, fx.roboticModHz || 0, sourceBuffer.sampleRate),
          )
        : formantChannels;

    const wetPct = Math.max(0, Math.min(100, fx.wetDryMix ?? 100));
    if (wetPct < 100) {
      const paceMatchedDry =
        Math.abs(fx.paceRate - 1) > 0.01
          ? processPitchAndPaceChannels(rawTrimChannels, 0, fx.paceRate, sourceBuffer.sampleRate)
          : rawTrimChannels;
      const blended = applyWetDryMixChannels(paceMatchedDry, synthChannels, wetPct);
      return channelsToAudioBuffer(ctx, blended, sourceBuffer.sampleRate);
    }

    return channelsToAudioBuffer(ctx, synthChannels, sourceBuffer.sampleRate);
  };

  /**
   * Connects Dialogue Voice FX chain ONLY (EQ -> Compressor -> Reverb -> Voice Gain).
   * Note: PlaybackRate / Pitch already processed cleanly via OLA without coupling pitch & speed!
   */
  const connectVoiceFxGraph = (
    ctx: BaseAudioContext,
    source: AudioBufferSourceNode,
    destination: AudioNode,
    bypassFx = false,
  ) => {
    if (bypassFx) {
      const rawGain = ctx.createGain();
      rawGain.gain.value = 1;
      source.connect(rawGain);
      rawGain.connect(destination);
      return;
    }

    const bassEq = ctx.createBiquadFilter();
    bassEq.type = 'lowshelf';
    bassEq.frequency.value = 160;
    bassEq.gain.value = fx.eqBassDb;

    const clarityEq = ctx.createBiquadFilter();
    clarityEq.type = 'peaking';
    clarityEq.frequency.value = 3400;
    clarityEq.Q.value = 1.1;
    clarityEq.gain.value = fx.eqClarityDb;

    const compressor = ctx.createDynamicsCompressor();
    const compFactor = fx.compressorAmount / 100;
    compressor.threshold.value = -10 - compFactor * 28;
    compressor.ratio.value = 1 + compFactor * 10;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    const wetRatio = (fx.reverbMix / 100) * ((fx.wetDryMix ?? 100) / 100);
    dryGain.gain.value = 1 - wetRatio * 0.45;
    wetGain.gain.value = wetRatio * 0.65;

    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, 1.4, 2.5);

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = fx.voiceVolume / 100;

    source.connect(bassEq);
    bassEq.connect(clarityEq);
    clarityEq.connect(compressor);

    compressor.connect(dryGain);
    dryGain.connect(voiceGain);

    compressor.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(voiceGain);

    voiceGain.connect(destination);
  };

  const renderProcessedVoiceOffline = async (sourceBuffer: AudioBuffer): Promise<AudioBuffer> => {
    const tempCtx = new AudioContext({sampleRate: sourceBuffer.sampleRate});
    const prepared = buildTrimmedPitchPacedVoice(tempCtx, sourceBuffer);
    await tempCtx.close();

    // +1.6s reverb tail padding so cinematic reverb decays cleanly
    const reverbPadSamples = Math.floor(prepared.sampleRate * 1.6);
    const outLength = Math.max(1, prepared.length + reverbPadSamples);
    const offline = new OfflineAudioContext(
      prepared.numberOfChannels,
      outLength,
      prepared.sampleRate,
    );

    const src = offline.createBufferSource();
    src.buffer = prepared;
    connectVoiceFxGraph(offline, src, offline.destination);
    src.start(0);

    const rendered = await offline.startRendering();
    const limitedChannels = applyBrickwallLimiter(
      bufferToChannels(rendered),
      -1.5,
      rendered.sampleRate,
    );
    const finalizeCtx = new AudioContext({sampleRate: rendered.sampleRate});
    const finalBuf = channelsToAudioBuffer(finalizeCtx, limitedChannels, rendered.sampleRate);
    await finalizeCtx.close();
    return finalBuf;
  };

  const buildMixedStemBuffer = (ctx: BaseAudioContext): AudioBuffer | null => {
    if (!stemEnabled || !separatedStems) return null;
    const mixedChannels = applyStemMixChannels(separatedStems, stemSettings);
    const limited = applyBrickwallLimiter(mixedChannels, -1.5, separatedStems.sampleRate);
    return channelsToAudioBuffer(ctx, limited, separatedStems.sampleRate);
  };

  const handleTogglePreview = async () => {
    if (!take && !backingAudioBuffer) return;
    if (isPlayingPreview) {
      stopPreview();
      return;
    }

    const ctx =
      previewCtxRef.current && previewCtxRef.current.state !== 'closed'
        ? previewCtxRef.current
        : new AudioContext();
    previewCtxRef.current = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    // Master limiter / compressor node in live preview so levels stay clean
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.92;
    masterGain.connect(ctx.destination);

    // Track A: Stem-separated backing track (if stem separator enabled)
    const stemBuffer = buildMixedStemBuffer(ctx);
    const playBackingViaStems = Boolean(stemBuffer && stemSourceChoice === 'backing');

    if (stemBuffer && (stemSourceChoice === 'backing' || !take)) {
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = stemBuffer;
      const bGain = ctx.createGain();
      bGain.gain.value = hasCustomVideo ? Math.max(0.15, originalVideoMixPct / 100) : 1.0;
      bSrc.connect(bGain);
      bGain.connect(masterGain);
      backingPreviewSrcRef.current = bSrc;
      const bgStartDelay = syncOffsetMs < 0 ? Math.abs(syncOffsetMs) / 1000 : 0;
      bSrc.start(ctx.currentTime + bgStartDelay);
    }

    // Track B: Dubbed Vocal FX chain (or raw Dry bypass when A/B compare is toggled on)
    if (take) {
      const voiceInput =
        stemEnabled && stemSourceChoice === 'take' && stemBuffer
          ? stemBuffer
          : buildTrimmedPitchPacedVoice(ctx, take.audioBuffer, isABComparing);

      const vSrc = ctx.createBufferSource();
      vSrc.buffer = voiceInput;
      if (stemEnabled && stemSourceChoice === 'take') {
        vSrc.connect(masterGain);
      } else {
        connectVoiceFxGraph(ctx, vSrc, masterGain, isABComparing);
      }

      vSrc.onended = () => {
        setIsPlayingPreview(false);
        if (backingPreviewSrcRef.current) {
          try {
            backingPreviewSrcRef.current.stop();
          } catch {
            // ignore
          }
        }
        if (videoElement && !videoElement.paused) {
          videoElement.pause();
        }
      };
      previewSrcRef.current = vSrc;

      const voiceDelaySec = syncOffsetMs > 0 ? syncOffsetMs / 1000 : 0;
      const voiceTrimStartSec = syncOffsetMs < 0 && !hasCustomVideo ? 0 : 0;
      vSrc.start(ctx.currentTime + voiceDelaySec, voiceTrimStartSec);
    }

    if (videoElement && hasCustomVideo) {
      videoElement.currentTime = 0;
      // Mute native video element audio during preview if stem separator is replacing backing audio cleanly
      videoElement.volume = playBackingViaStems
        ? 0
        : Math.max(0, Math.min(1, originalVideoMixPct / 100));
      const vidDelayMs = syncOffsetMs < 0 ? Math.abs(syncOffsetMs) : 0;
      if (vidDelayMs > 0) {
        previewSyncTimerRef.current = window.setTimeout(() => {
          void videoElement.play().catch(() => {});
        }, vidDelayMs);
      } else {
        void videoElement.play().catch(() => {});
      }
    }

    setIsPlayingPreview(true);
  };

  const handleApplyTrimAndCut = (mode: 'trim' | 'cut-middle') => {
    if (!take) return;
    const src = take.audioBuffer;
    const sr = src.sampleRate;
    const chCount = src.numberOfChannels;
    const ctx = new AudioContext({sampleRate: sr});

    // Push current buffer onto Undo stack before destructive edit
    setUndoStack((prev) => [...prev.slice(-9), src]);
    setRedoStack([]);

    if (mode === 'trim') {
      const {startSample, endSample} = computeTrimSamples(
        src.length,
        trimStartRatio,
        trimEndRatio,
        Math.floor(sr * 0.25),
      );
      const nextLen = Math.max(1, endSample - startSample);
      const nextBuf = ctx.createBuffer(chCount, nextLen, sr);
      for (let ch = 0; ch < chCount; ch++) {
        nextBuf.copyToChannel(src.getChannelData(ch).slice(startSample, endSample), ch);
      }
      onUpdateTakeBuffer(take.id, nextBuf);
      setTrimStartRatio(0);
      setTrimEndRatio(1);
      setExportStatus('Trim applied cleanly to take (Undo available).');
    } else {
      const {startSample: cutStart, endSample: cutEnd} = computeTrimSamples(
        src.length,
        splitStartRatio,
        splitEndRatio,
        Math.floor(sr * 0.1),
      );
      const processedChannels: Float32Array<ArrayBuffer>[] = [];
      for (let ch = 0; ch < chCount; ch++) {
        processedChannels.push(
          cutSegmentWithCrossfade(src.getChannelData(ch), cutStart, cutEnd, sr, 15),
        );
      }
      const nextBuf = channelsToAudioBuffer(ctx, processedChannels, sr);
      onUpdateTakeBuffer(take.id, nextBuf);
      setExportStatus('Red section removed with 15ms equal-power crossfade (Undo available).');
    }
    exportSim.triggerPulse();
    void ctx.close();
  };

  const handleUndo = () => {
    if (!take || undoStack.length === 0) return;
    const prevBuf = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-9), take.audioBuffer]);
    onUpdateTakeBuffer(take.id, prevBuf);
    setExportStatus('Undid last waveform edit.');
  };

  const handleRedo = () => {
    if (!take || redoStack.length === 0) return;
    const nextBuf = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-9), take.audioBuffer]);
    onUpdateTakeBuffer(take.id, nextBuf);
    setExportStatus('Redid waveform edit.');
  };

  const executeRenderAndExport = async () => {
    if (!take) return;
    setIsExporting(true);
    setExportStatus('Rendering studio master (OLA pitch/pace + -1.5dB limiter)...');
    try {
      const renderedVoice =
        stemEnabled && stemSourceChoice === 'take' && separatedStems
          ? (() => {
              const tmp = new OfflineAudioContext(
                separatedStems.vocalsChannels.length,
                separatedStems.vocalsChannels[0]?.length || 1,
                separatedStems.sampleRate,
              );
              const chs = applyBrickwallLimiter(
                applyStemMixChannels(separatedStems, stemSettings),
                -1.5,
                separatedStems.sampleRate,
              );
              return channelsToAudioBuffer(tmp, chs, separatedStems.sampleRate);
            })()
          : await renderProcessedVoiceOffline(take.audioBuffer);

      if (exportFormat === 'webm' && hasCustomVideo && videoElement) {
        const canvas = document.createElement('canvas');
        canvas.width = videoElement.videoWidth || 1280;
        canvas.height = videoElement.videoHeight || 720;
        const cctx = canvas.getContext('2d');
        const mixCtx = new AudioContext({sampleRate: renderedVoice.sampleRate});
        const dest = mixCtx.createMediaStreamDestination();

        // Mix Dubbed Vocal Bus (shifted cleanly by A/V Sync Offset)
        const voiceSrc = mixCtx.createBufferSource();
        voiceSrc.buffer = renderedVoice;
        voiceSrc.connect(dest);

        // Mix Original / Stem-Separated Backing Audio cleanly on separate bus
        let backingSrc: AudioBufferSourceNode | null = null;
        if (backingAudioBuffer) {
          const backingGain = mixCtx.createGain();
          backingGain.gain.value = Math.max(0, Math.min(1, originalVideoMixPct / 100));
          const stemBuf = stemSourceChoice === 'backing' ? buildMixedStemBuffer(mixCtx) : null;
          backingSrc = mixCtx.createBufferSource();
          backingSrc.buffer = stemBuf || backingAudioBuffer;
          backingSrc.connect(backingGain);
          backingGain.connect(dest);
        }

        const videoStream = canvas.captureStream(30);
        const combinedStream = new MediaStream([
          ...videoStream.getVideoTracks(),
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

        const fullVideoDurMs =
          Number.isFinite(videoElement.duration) && videoElement.duration > 0.5
            ? Math.round(videoElement.duration * 1000)
            : 0;
        const voiceDurMs = Math.round(
          (renderedVoice.duration + Math.max(0, syncOffsetMs) / 1000) * 1000,
        );
        const fullRenderMs = Math.max(fullVideoDurMs, voiceDurMs, 1000);

        await new Promise<void>((resolve) => {
          let rafId = 0;
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
            videoElement.pause();
          };

          recorder.onstop = () => {
            cancelAnimationFrame(rafId);
            const webmBlob = new Blob(chunks, {type: 'video/webm'});
            triggerBlobDownload(webmBlob, `voiceforge-dub-${Date.now()}.webm`);
            void mixCtx.close();
            resolve();
          };

          const drawFrame = () => {
            if (cctx) {
              cctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
            }
            if (!finished) {
              rafId = requestAnimationFrame(drawFrame);
            }
          };

          videoElement.currentTime = 0;
          // Mute native element while recording backingSrc directly into MediaStreamDestination if decoded
          videoElement.volume = backingSrc
            ? 0
            : Math.max(0, Math.min(1, originalVideoMixPct / 100));

          const voiceDelaySec = syncOffsetMs > 0 ? syncOffsetMs / 1000 : 0;
          const videoDelayMs = syncOffsetMs < 0 ? Math.abs(syncOffsetMs) : 0;

          recorder.start();
          drawFrame();
          voiceSrc.start(mixCtx.currentTime + voiceDelaySec);
          if (backingSrc) {
            backingSrc.start(mixCtx.currentTime + videoDelayMs / 1000);
          }

          if (videoDelayMs > 0) {
            window.setTimeout(() => {
              void videoElement.play().catch(() => {});
            }, videoDelayMs);
          } else {
            void videoElement.play().catch(() => {});
          }

          window.setTimeout(finish, fullRenderMs + 250);
        });

        setExportStatus(
          `Full-length dubbed video (.webm · ${(fullRenderMs / 1000).toFixed(1)}s) rendered and downloaded.`,
        );
        onAwardXp?.(20);
      } else {
        const channels = audioBufferToChannels(renderedVoice);

        if (exportFormat === 'mp3') {
          const mp3Bytes = encodeMp3FromChannels(channels, renderedVoice.sampleRate, 128);
          const mp3Blob = new Blob([mp3Bytes.buffer as ArrayBuffer], {type: 'audio/mpeg'});
          triggerBlobDownload(mp3Blob, `voiceforge-master-${Date.now()}.mp3`);
          setExportStatus('Studio master (.mp3) rendered and downloaded.');
        } else {
          const wavBytes = encodeWavFromChannels(channels, renderedVoice.sampleRate);
          const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
          triggerBlobDownload(wavBlob, `voiceforge-master-${Date.now()}.wav`);
          setExportStatus('Studio master (.wav) rendered and downloaded.');
        }
        onAwardXp?.(20);
      }
    } catch (err) {
      setExportStatus(
        err instanceof Error ? `Export failed: ${err.message}` : 'Export failed',
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (!take && !backingAudioBuffer) {
    return (
      <section
        data-cosmic-theme="cyan-wave"
        className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-6 text-center text-sm text-slate-400"
      >
        <CosmicSceneBackdrop variant="voice_trimmer_laser" />
        <p>{t.proEditorEmptyHint}</p>
      </section>
    );
  }

  return (
    <section
      data-cosmic-theme="cyan-wave"
      aria-labelledby="pro-editor-heading"
      className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
        <div>
          <h2 id="pro-editor-heading" className="font-display text-xl font-semibold text-slate-100">
            {t.proEditorHeading}
          </h2>
          <p className="text-sm text-slate-400">
            {take ? (
              <>
                Active Take: <strong className="text-slate-200">{take.title}</strong> ·{' '}
                <span className="font-mono tabular-nums">{take.audioBuffer.duration.toFixed(2)}s</span>
              </>
            ) : (
              'Backing audio track loaded — use Vocal Remover below or record a take'
            )}{' '}
            · Formats: <span className="font-mono text-slate-300">.WAV / .MP3{hasCustomVideo ? ' / .WebM' : ''}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {take && (
            <Tactile3DButton
              type="button"
              icon="fx"
              iconSize="xs"
              variant={isABComparing ? 'active' : 'dark'}
              onClick={() => {
                if (isPlayingPreview) stopPreview();
                setIsABComparing((prev) => !prev);
              }}
              aria-pressed={isABComparing}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <span>{isABComparing ? 'A/B: Original Dry' : 'A/B: Changed FX'}</span>
            </Tactile3DButton>
          )}

          <Tactile3DButton
            type="button"
            icon={isPlayingPreview ? undefined : 'audio'}
            iconSize="xs"
            variant={isPlayingPreview ? 'active' : 'dark'}
            vfxTone="cyan"
            onClick={() => void handleTogglePreview()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0"
          >
            {isPlayingPreview ? (
              <>
                <Square className="w-4 h-4 fill-current text-amber-400" />
                <span>{t.stopPreview}</span>
              </>
            ) : (
              <span>{t.previewEditedMix}</span>
            )}
          </Tactile3DButton>

          {take && (
            <>
              <label htmlFor="pro-export-format" className="sr-only">
                Export format
              </label>
              <select
                id="pro-export-format"
                name="exportFormat"
                aria-label="Export format"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'wav' | 'mp3' | 'webm')}
                className="min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs font-medium text-slate-200"
              >
                {hasCustomVideo && <option value="webm">Full Dubbed Video (.WebM)</option>}
                <option value="wav">Lossless Audio (.WAV)</option>
                <option value="mp3">Compressed Audio (.MP3)</option>
              </select>

              <Tactile3DButton
                type="button"
                icon={isExporting ? undefined : 'voice'}
                iconSize="xs"
                variant="amber"
                disabled={isExporting}
                onClick={() => void executeRenderAndExport()}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.renderingBtn}</span>
                  </>
                ) : (
                  <span>{t.renderExportBtn}</span>
                )}
              </Tactile3DButton>
            </>
          )}
        </div>
      </div>

      <CosmicProcessSimulation
        active={isExporting || isSeparatingStems}
        phase={isExporting ? exportSim.phase : stemSim.phase}
        theme={isSeparatingStems || stemSim.phase === 'igniting' ? 'harmonic_stems' : 'warp_render'}
        compact
        label={
          isExporting
            ? 'Rendering OLA Master & -1.5 dB Limiter...'
            : 'Splitting Harmonic Vocal & Music Stems...'
        }
        sublabel="Applying DSP FX rack, phase isolation & brickwall ceiling protection"
      />

      {/* Waveform Trimmer, Splitter & Undo/Redo */}
      {take && (
        <div
          data-cosmic-theme="cyan-wave"
          className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-4 space-y-4"
        >
          <CosmicSceneBackdrop variant="voice_trimmer_laser" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-200">
              {t.trimSectionTitle}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-400 tabular-nums" dir="ltr">
                Trim: {(trimStartRatio * take.audioBuffer.duration).toFixed(2)}s –{' '}
                {(trimEndRatio * take.audioBuffer.duration).toFixed(2)}s
              </span>
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                aria-label="Undo last waveform cut or trim"
                className="min-h-[32px] inline-flex items-center gap-1 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t.undoBtn}</span>
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                aria-label="Redo waveform cut or trim"
                className="min-h-[32px] inline-flex items-center gap-1 rounded border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 disabled:opacity-40"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>{t.redoBtn}</span>
              </button>
            </div>
          </div>

          <div
            className={`relative h-24 w-full rounded-lg border border-white/[0.08] vf-cosmic-subcard px-2 flex items-center gap-[2px] overflow-hidden ${exportSim.revealClass}`}
            aria-label="Audio waveform trimmer visualization"
          >
            {peaks.map((amp, i) => {
              const ratio = i / peaks.length;
              const inTrim = ratio >= trimStartRatio && ratio <= trimEndRatio;
              const inCutZone = ratio >= splitStartRatio && ratio <= splitEndRatio;
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-[1px] transition-colors ${
                    inCutZone
                      ? 'bg-red-500/80'
                      : inTrim
                        ? 'bg-amber-400'
                        : 'bg-slate-700/60'
                  }`}
                  style={{height: `${Math.max(8, Math.round(amp * 88))}%`}}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                id: 'trim-start',
                name: 'trimStartRatio',
                label: 'Lead Silence Trim',
                value: trimStartRatio,
                min: 0,
                max: Math.max(0.05, trimEndRatio - 0.1),
                onChange: setTrimStartRatio,
              },
              {
                id: 'trim-end',
                name: 'trimEndRatio',
                label: 'Tail Noise Trim',
                value: trimEndRatio,
                min: Math.min(0.95, trimStartRatio + 0.1),
                max: 1,
                onChange: setTrimEndRatio,
              },
              {
                id: 'split-start',
                name: 'splitStartRatio',
                label: 'Cut Start',
                value: splitStartRatio,
                min: 0,
                max: Math.max(0.05, splitEndRatio - 0.05),
                onChange: setSplitStartRatio,
              },
              {
                id: 'split-end',
                name: 'splitEndRatio',
                label: 'Cut End',
                value: splitEndRatio,
                min: Math.min(0.95, splitStartRatio + 0.05),
                max: 1,
                onChange: setSplitEndRatio,
              },
            ].map((s) => (
              <div key={s.id} className="space-y-2">
                <div className="flex justify-between text-xs text-slate-400">
                  <label htmlFor={s.id}>{s.label}</label>
                  <span className="font-mono tabular-nums">{Math.round(s.value * 100)}%</span>
                </div>
                <input
                  id={s.id}
                  name={s.name}
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={0.01}
                  value={s.value}
                  onChange={(e) => s.onChange(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Tactile3DButton
              type="button"
              icon="fx"
              iconSize="xs"
              variant="dark"
              onClick={() => handleApplyTrimAndCut('trim')}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              <span>{t.applyTrimBtn}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="fx"
              iconSize="xs"
              variant="dark"
              vfxTone="amber"
              onClick={() => handleApplyTrimAndCut('cut-middle')}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium !border-red-500/45 !text-red-200"
            >
              <span>{t.cutRedZoneBtn}</span>
            </Tactile3DButton>
            <button
              type="button"
              onClick={() => {
                setTrimStartRatio(0);
                setTrimEndRatio(1);
                setSyncOffsetMs(0);
                setFx(buildFxChainSettings(defaultPresetId));
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 px-2.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetFxBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* CapCut-Style Vocal Remover & Music/Instrumental Stem Separator */}
      <div
        data-cosmic-theme="emerald-crown"
        className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-4 space-y-4"
      >
        <CosmicSceneBackdrop variant="voice_stem_fission" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>{t.stemSeparatorHeading}</span>
            </div>
            <p className="text-xs text-slate-400">
              {t.stemSeparatorDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {backingAudioBuffer && take && (
              <>
                <label htmlFor="pro-stem-source" className="sr-only">
                  Stem separation source track
                </label>
                <select
                  id="pro-stem-source"
                  name="stemSourceChoice"
                  aria-label="Stem separation source track"
                  value={stemSourceChoice}
                onChange={(e) => {
                  const next = e.target.value as 'backing' | 'take';
                  setStemSourceChoice(next);
                  setSeparatedStems(null);
                  setStemEnabled(false);
                }}
                className="min-h-[36px] rounded-md border border-slate-700 bg-[#11151E] px-2.5 text-xs text-slate-200"
              >
                <option value="backing">Uploaded Video / Backing Audio</option>
                <option value="take">Active Vocal / Imported Track</option>
              </select>
              </>
            )}

            <Tactile3DButton
              type="button"
              icon={isSeparatingStems ? undefined : 'stems'}
              iconSize="xs"
              variant={stemEnabled ? 'active' : 'amber'}
              vfxTone="emerald"
              disabled={isSeparatingStems}
              onClick={() => {
                if (stemEnabled) {
                  setStemEnabled(false);
                } else {
                  runStemSeparation();
                }
              }}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs ${
                stemEnabled ? '!border-emerald-400/70 !text-emerald-300' : ''
              }`}
            >
              {isSeparatingStems && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{stemEnabled ? t.stemActiveBtn : t.stemSeparateBtn}</span>
            </Tactile3DButton>
          </div>
        </div>

        {/* One-Tap Presets */}
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(STEM_PRESETS) as StemPresetId[]).map((presetKey) => {
            const isSelected = stemEnabled && stemSettings.preset === presetKey;
            return (
              <Tactile3DButton
                key={presetKey}
                type="button"
                icon="stems"
                iconSize="xs"
                variant={isSelected ? 'amber' : 'dark'}
                vfxTone="emerald"
                onClick={() => handleSelectStemPreset(presetKey)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
              >
                <span>{STEM_PRESETS[presetKey].label}</span>
              </Tactile3DButton>
            );
          })}
        </div>

        {/* Stem Sliders: Vocals & Music/BG */}
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${stemSim.revealClass}`}>
          {[
            {
              id: 'pro-stem-vocals-gain',
              name: 'stemVocalGainPct',
              label: t.vocalsStemLbl,
              gainPct: stemSettings.vocalGainPct,
              muted: stemSettings.vocalMuted,
              solo: stemSettings.vocalSolo,
              accentClass: 'text-amber-400',
              onToggleMute: () =>
                setStemSettings((s) => ({...s, vocalMuted: !s.vocalMuted, vocalSolo: false})),
              onToggleSolo: () =>
                setStemSettings((s) => ({...s, vocalSolo: !s.vocalSolo, vocalMuted: false})),
              onChangeGain: (v: number) =>
                setStemSettings((s) => ({...s, vocalGainPct: v, vocalMuted: v === 0})),
            },
            {
              id: 'pro-stem-music-gain',
              name: 'stemMusicGainPct',
              label: t.musicStemLbl,
              gainPct: stemSettings.musicGainPct,
              muted: stemSettings.musicMuted,
              solo: stemSettings.musicSolo,
              accentClass: 'text-emerald-400',
              onToggleMute: () =>
                setStemSettings((s) => ({...s, musicMuted: !s.musicMuted, musicSolo: false})),
              onToggleSolo: () =>
                setStemSettings((s) => ({...s, musicSolo: !s.musicSolo, musicMuted: false})),
              onChangeGain: (v: number) =>
                setStemSettings((s) => ({...s, musicGainPct: v, musicMuted: v === 0})),
            },
          ].map((stem, stemIdx) => (
            <div
              key={stem.id}
              data-cosmic-theme={stem.id === 'pro-stem-vocals-gain' ? 'solar-flare' : 'cyan-wave'}
              className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-2.5"
            >
              <CosmicSceneBackdrop variant="voice_fx_rack" accentIndex={stemIdx + 1} />
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={stem.id} className="text-xs font-semibold text-slate-100">
                  {stem.label}
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={stem.onToggleMute}
                    aria-pressed={stem.muted}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium border ${
                      stem.muted
                        ? 'border-red-500/50 bg-red-500/20 text-red-300'
                        : 'border-slate-700 bg-[#090C12] text-slate-300'
                    }`}
                  >
                    {stem.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    <span>{t.muteBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stem.onToggleSolo}
                    aria-pressed={stem.solo}
                    className={`rounded px-2 py-1 text-[11px] font-medium border ${
                      stem.solo
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-[#090C12] text-slate-300'
                    }`}
                  >
                    {t.soloBtn}
                  </button>
                  <span className={`font-mono text-xs ${stem.accentClass} tabular-nums ml-1`}>
                    {stem.gainPct}%
                  </span>
                </div>
              </div>
              <input
                id={stem.id}
                name={stem.name}
                type="range"
                dir="ltr"
                aria-label={stem.label}
                min={0}
                max={150}
                step={5}
                value={stem.gainPct}
                onChange={(e) => {
                  stem.onChangeGain(Number(e.target.value));
                  if (!separatedStems) runStemSeparation();
                }}
                className="w-full studio-slider"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-400">
            Browser separation uses stereo mid-side phase and EQ splitting (best on stereo files).
            {separatedStems && !separatedStems.isStereoSource && ' Mono input detected—using vocal-band filtering.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportStemWav('instrumental')}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-300"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportInstrumentalBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportStemWav('vocals')}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11151E] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-amber-300"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportVocalsBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time Voice FX Rack & Multi-Track Volume / Sync Balancer */}
      {take && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sliders className="w-4 h-4 text-amber-400" />
              <span>{t.fxRackTitle}</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(FX_PRESETS) as FxPresetId[]).map((presetKey) => (
                <Tactile3DButton
                  key={presetKey}
                  type="button"
                  icon="fx"
                  iconSize="xs"
                  variant={fx.presetId === presetKey ? 'amber' : 'dark'}
                  onClick={() => setFx(buildFxChainSettings(presetKey))}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap"
                >
                  <span>{FX_PRESETS[presetKey].label}</span>
                </Tactile3DButton>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                id: 'fx-pitch',
                name: 'fxPitchSemitones',
                label: 'Pitch Shift (OLA)',
                display: `${fx.pitchSemitones > 0 ? `+${fx.pitchSemitones}` : fx.pitchSemitones} st`,
                valClass: 'text-amber-400',
                min: -12,
                max: 12,
                step: 0.5,
                value: fx.pitchSemitones,
                onChange: (v: number) => setFx((p) => ({...p, pitchSemitones: v})),
                minLbl: '-12 st Villain',
                maxLbl: '+12 st Anime',
              },
              {
                id: 'fx-pace',
                name: 'fxPaceRate',
                label: 'Playback Pace',
                display: `${fx.paceRate.toFixed(2)}x`,
                valClass: 'text-amber-400',
                min: 0.5,
                max: 2.0,
                step: 0.05,
                value: fx.paceRate,
                onChange: (v: number) => setFx((p) => ({...p, paceRate: v})),
                minLbl: '0.50x Slow',
                maxLbl: '2.00x Fast',
              },
              {
                id: 'fx-formant',
                name: 'fxFormantTilt',
                label: 'Formant / Tone Tilt',
                display: `${fx.formantTilt > 0 ? `+${fx.formantTilt}` : fx.formantTilt}`,
                valClass: 'text-amber-400',
                min: -10,
                max: 10,
                step: 1,
                value: fx.formantTilt,
                onChange: (v: number) => setFx((p) => ({...p, formantTilt: v})),
                minLbl: 'Deep Chest',
                maxLbl: 'Bright Air',
              },
              {
                id: 'fx-wetdry',
                name: 'fxWetDryMix',
                label: 'Wet / Dry Blend',
                display: `${fx.wetDryMix}%`,
                valClass: 'text-amber-400',
                min: 0,
                max: 100,
                step: 5,
                value: fx.wetDryMix,
                onChange: (v: number) => setFx((p) => ({...p, wetDryMix: v})),
                minLbl: '0% Original',
                maxLbl: '100% FX',
              },
              {
                id: 'fx-clarity',
                name: 'fxEqClarityDb',
                label: 'Studio EQ Clarity',
                display: `${fx.eqClarityDb > 0 ? `+${fx.eqClarityDb}` : fx.eqClarityDb} dB`,
                valClass: 'text-slate-200',
                min: -6,
                max: 12,
                step: 1,
                value: fx.eqClarityDb,
                onChange: (v: number) => setFx((p) => ({...p, eqClarityDb: v})),
                minLbl: 'Soft',
                maxLbl: 'Broadcast Crisp',
              },
              {
                id: 'fx-bass',
                name: 'fxEqBassDb',
                label: 'Warm Bass EQ',
                display: `${fx.eqBassDb > 0 ? `+${fx.eqBassDb}` : fx.eqBassDb} dB`,
                valClass: 'text-slate-200',
                min: -6,
                max: 12,
                step: 1,
                value: fx.eqBassDb,
                onChange: (v: number) => setFx((p) => ({...p, eqBassDb: v})),
                minLbl: 'Thin',
                maxLbl: 'Sub Chest',
              },
              {
                id: 'fx-gate',
                name: 'fxNoiseGateThresholdDb',
                label: 'Noise Gate Cleaner',
                display: `${fx.noiseGateThresholdDb} dB`,
                valClass: 'text-slate-200',
                min: -60,
                max: -20,
                step: 1,
                value: fx.noiseGateThresholdDb,
                onChange: (v: number) => setFx((p) => ({...p, noiseGateThresholdDb: v})),
                minLbl: 'Open',
                maxLbl: 'Tight Gate',
              },
              {
                id: 'fx-comp',
                name: 'fxCompressorAmount',
                label: 'Compressor',
                display: `${fx.compressorAmount}%`,
                valClass: 'text-slate-200',
                min: 0,
                max: 100,
                step: 5,
                value: fx.compressorAmount,
                onChange: (v: number) => setFx((p) => ({...p, compressorAmount: v})),
                minLbl: 'Dynamic',
                maxLbl: 'Consistent',
              },
              {
                id: 'fx-reverb',
                name: 'fxReverbMix',
                label: 'Cinematic Reverb',
                display: `${fx.reverbMix}%`,
                valClass: 'text-slate-200',
                min: 0,
                max: 100,
                step: 2,
                value: fx.reverbMix,
                onChange: (v: number) => setFx((p) => ({...p, reverbMix: v})),
                minLbl: 'Dry Booth',
                maxLbl: 'Grand Hall',
              },
              {
                id: 'mix-voice',
                name: 'fxVoiceVolume',
                label: 'Dubbed Voice Gain',
                display: `${fx.voiceVolume}%`,
                valClass: 'text-amber-400',
                min: 0,
                max: 150,
                step: 5,
                value: fx.voiceVolume,
                onChange: (v: number) => setFx((p) => ({...p, voiceVolume: v})),
                minLbl: 'Mute',
                maxLbl: '+Boost',
              },
              {
                id: 'mix-bg',
                name: 'originalVideoMixPct',
                label: 'Original Video Mix',
                display: `${originalVideoMixPct}%`,
                valClass: 'text-slate-200',
                min: 0,
                max: 100,
                step: 5,
                value: originalVideoMixPct,
                onChange: onChangeOriginalVideoMix,
                minLbl: '0% Mute Orig',
                maxLbl: '100% Keep BG',
              },
              {
                id: 'av-sync-offset',
                name: 'syncOffsetMs',
                label: 'A/V Sync Offset',
                hasClock: true,
                display: `${syncOffsetMs > 0 ? `+${syncOffsetMs}` : syncOffsetMs} ms`,
                valClass: 'text-amber-400',
                min: -500,
                max: 500,
                step: 10,
                value: syncOffsetMs,
                onChange: setSyncOffsetMs,
                minLbl: '-500ms Earlier',
                maxLbl: '+500ms Delay',
              },
            ].map((ctl, ctlIdx) => {
              const rackThemes: CosmicThemeName[] = [
                'cyan-wave',
                'solar-flare',
                'violet-void',
                'emerald-crown',
                'plasma-fusion',
                'sapphire-prism',
                'indigo-warp',
                'gold-core',
                'aurora-calm',
                'crimson-duel',
                'cyan-wave',
                'magma-shatter',
              ];
              return (
              <div
                key={ctl.id}
                data-cosmic-theme={rackThemes[ctlIdx % rackThemes.length]}
                className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 space-y-2"
              >
                <CosmicSceneBackdrop variant="voice_fx_rack" accentIndex={ctlIdx} />
                <div className="flex justify-between text-xs">
                  <label htmlFor={ctl.id} className="inline-flex items-center gap-1 text-slate-300">
                    {ctl.hasClock && <Clock className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{ctl.label}</span>
                  </label>
                  <span className={`font-mono ${ctl.valClass} tabular-nums`}>{ctl.display}</span>
                </div>
                <input
                  id={ctl.id}
                  name={ctl.name}
                  type="range"
                  min={ctl.min}
                  max={ctl.max}
                  step={ctl.step}
                  value={ctl.value}
                  onChange={(e) => ctl.onChange(Number(e.target.value))}
                  className="w-full studio-slider"
                />
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>{ctl.minLbl}</span>
                  <span>{ctl.maxLbl}</span>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {exportStatus && (
        <p className="text-xs font-medium text-emerald-400" role="status">
          {exportStatus}
        </p>
      )}
    </section>
  );
});
