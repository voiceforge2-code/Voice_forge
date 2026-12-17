import {Mp3Encoder} from '@breezystack/lamejs';
import type {
  AcousticDiagnosticSummary,
  CoachingPillarItem,
  FxPresetId,
  VocalBreakFinding,
  VoiceAnalysisReport,
} from '../data/voiceCatalog';

export interface FxChainSettings {
  presetId: FxPresetId;
  pitchSemitones: number; // -12 to +12
  paceRate: number; // 0.5 to 2.0
  formantTilt: number; // -10 (warm chest) to +10 (bright presence)
  wetDryMix: number; // 0 to 100 (%)
  roboticModHz?: number; // 0 (off) to 90 Hz subtle ring modulation
  eqClarityDb: number; // -6 to +12
  eqBassDb: number; // -6 to +12
  noiseGateThresholdDb: number; // -60 to -20
  compressorAmount: number; // 0 to 100
  reverbMix: number; // 0 to 100
  voiceVolume: number; // 0 to 150 (%)
  backgroundVolume: number; // 0 to 100 (%)
  deEsserAmount?: number; // 0 to 100 (%) sibilance reduction at 6.5kHz
  fadeInSec?: number; // 0 to 2.0s smooth intro fade
  fadeOutSec?: number; // 0 to 2.0s smooth outro fade
}

export type StemPresetId = 'remove_vocals' | 'isolate_vocals' | 'balanced';

export interface StemSeparatorSettings {
  preset: StemPresetId;
  vocalGainPct: number; // 0 to 150
  musicGainPct: number; // 0 to 150
  vocalMuted: boolean;
  musicMuted: boolean;
  vocalSolo: boolean;
  musicSolo: boolean;
}

export interface SeparatedStemsResult {
  vocalsChannels: Float32Array[];
  instrumentalChannels: Float32Array[];
  sampleRate: number;
  isStereoSource: boolean;
}

export const STEM_PRESETS: Record<
  StemPresetId,
  {label: string; description: string; vocalGainPct: number; musicGainPct: number}
> = {
  remove_vocals: {
    label: 'Remove Vocals (Instrumental)',
    description: 'Suppresses center vocals and keeps music & backing ambience',
    vocalGainPct: 0,
    musicGainPct: 100,
  },
  isolate_vocals: {
    label: 'Isolate Vocals',
    description: 'Highlights center speech / vocals and lowers backing instruments',
    vocalGainPct: 105,
    musicGainPct: 0,
  },
  balanced: {
    label: 'Balanced Mix',
    description: 'Blends vocals and music stems cleanly at natural levels',
    vocalGainPct: 85,
    musicGainPct: 85,
  },
};

export function buildStemSeparatorSettings(preset: StemPresetId = 'balanced'): StemSeparatorSettings {
  const p = STEM_PRESETS[preset] || STEM_PRESETS.balanced;
  return {
    preset,
    vocalGainPct: p.vocalGainPct,
    musicGainPct: p.musicGainPct,
    vocalMuted: p.vocalGainPct === 0,
    musicMuted: p.musicGainPct === 0,
    vocalSolo: false,
    musicSolo: false,
  };
}

export const FX_PRESETS: Record<FxPresetId, {label: string; settings: FxChainSettings}> = {
  natural_clean: {
    label: 'Natural (Clean)',
    settings: {
      presetId: 'natural_clean',
      pitchSemitones: 0,
      paceRate: 1.0,
      formantTilt: 0,
      wetDryMix: 100,
      roboticModHz: 0,
      eqClarityDb: 2,
      eqBassDb: 1,
      noiseGateThresholdDb: -50,
      compressorAmount: 35,
      reverbMix: 6,
      voiceVolume: 100,
      backgroundVolume: 35,
    },
  },
  trailer_sub_bass: {
    label: 'Deep Villain / Monster',
    settings: {
      presetId: 'trailer_sub_bass',
      pitchSemitones: -4.5,
      paceRate: 0.9,
      formantTilt: -5,
      wetDryMix: 100,
      roboticModHz: 0,
      eqClarityDb: 2,
      eqBassDb: 8,
      noiseGateThresholdDb: -45,
      compressorAmount: 78,
      reverbMix: 24,
      voiceVolume: 112,
      backgroundVolume: 30,
    },
  },
  anime_crisp: {
    label: 'High / Anime Character',
    settings: {
      presetId: 'anime_crisp',
      pitchSemitones: 3.5,
      paceRate: 1.05,
      formantTilt: 5,
      wetDryMix: 100,
      roboticModHz: 0,
      eqClarityDb: 6,
      eqBassDb: -1,
      noiseGateThresholdDb: -48,
      compressorAmount: 62,
      reverbMix: 10,
      voiceVolume: 108,
      backgroundVolume: 40,
    },
  },
  radio_broadcast: {
    label: 'Radio / Walkie-Talkie',
    settings: {
      presetId: 'radio_broadcast',
      pitchSemitones: 0,
      paceRate: 1.0,
      formantTilt: 3,
      wetDryMix: 100,
      roboticModHz: 0,
      eqClarityDb: 7,
      eqBassDb: -4,
      noiseGateThresholdDb: -40,
      compressorAmount: 88,
      reverbMix: 4,
      voiceVolume: 115,
      backgroundVolume: 25,
    },
  },
  robot_synth: {
    label: 'Robot / Synth',
    settings: {
      presetId: 'robot_synth',
      pitchSemitones: -1.5,
      paceRate: 0.98,
      formantTilt: 2,
      wetDryMix: 92,
      roboticModHz: 44,
      eqClarityDb: 6,
      eqBassDb: 2,
      noiseGateThresholdDb: -44,
      compressorAmount: 82,
      reverbMix: 18,
      voiceVolume: 110,
      backgroundVolume: 30,
    },
  },
  warm_narrator: {
    label: 'Warm Narrator / Podcast',
    settings: {
      presetId: 'warm_narrator',
      pitchSemitones: -1,
      paceRate: 0.96,
      formantTilt: -2,
      wetDryMix: 92,
      roboticModHz: 0,
      eqClarityDb: 3,
      eqBassDb: 5,
      noiseGateThresholdDb: -48,
      compressorAmount: 65,
      reverbMix: 8,
      voiceVolume: 108,
      backgroundVolume: 35,
    },
  },
  soft_whisper: {
    label: 'Soft Whisper / ASMR',
    settings: {
      presetId: 'soft_whisper',
      pitchSemitones: 0.5,
      paceRate: 0.92,
      formantTilt: 6,
      wetDryMix: 88,
      roboticModHz: 0,
      eqClarityDb: 8,
      eqBassDb: -4,
      noiseGateThresholdDb: -56,
      compressorAmount: 72,
      reverbMix: 18,
      voiceVolume: 105,
      backgroundVolume: 25,
    },
  },
  cinematic_hall: {
    label: 'Cinematic Hall',
    settings: {
      presetId: 'cinematic_hall',
      pitchSemitones: -1,
      paceRate: 0.95,
      formantTilt: -1,
      wetDryMix: 100,
      roboticModHz: 0,
      eqClarityDb: 2,
      eqBassDb: 3,
      noiseGateThresholdDb: -48,
      compressorAmount: 50,
      reverbMix: 38,
      voiceVolume: 105,
      backgroundVolume: 45,
    },
  },
};

export function buildFxChainSettings(presetId: FxPresetId): FxChainSettings {
  return {...(FX_PRESETS[presetId] || FX_PRESETS.natural_clean).settings};
}

export function createNeutralFxChainSettings(backgroundVolume = 35): FxChainSettings {
  return {
    ...buildFxChainSettings('natural_clean'),
    eqClarityDb: 0,
    eqBassDb: 0,
    noiseGateThresholdDb: -60,
    compressorAmount: 0,
    reverbMix: 0,
    voiceVolume: 100,
    backgroundVolume,
    deEsserAmount: 0,
    fadeInSec: 0,
    fadeOutSec: 0,
  };
}

export interface LiveFxNodeTargets {
  bassEqDb: number;
  clarityEqDb: number;
  compressorThresholdDb: number;
  compressorRatio: number;
  dryGain: number;
  wetGain: number;
  voiceGain: number;
  backingGain: number;
}

/**
 * Computes real-time WebAudio node parameter targets from the active FX chain and mix sliders.
 */
export function computeLiveFxNodeTargets(
  fx: FxChainSettings,
  isABComparing: boolean,
  originalVideoMixPct: number,
  hasCustomVideo = false,
): LiveFxNodeTargets {
  const clampedBg = Math.max(0, Math.min(1.5, (originalVideoMixPct || 0) / 100));
  const backingGain = hasCustomVideo ? clampedBg : 1.0;

  if (isABComparing) {
    return {
      bassEqDb: 0,
      clarityEqDb: 0,
      compressorThresholdDb: 0,
      compressorRatio: 1,
      dryGain: 1,
      wetGain: 0,
      voiceGain: 1,
      backingGain,
    };
  }

  const compFactor = Math.max(0, Math.min(1, (fx.compressorAmount || 0) / 100));
  const wetRatio =
    (Math.max(0, Math.min(100, fx.reverbMix || 0)) / 100) *
    (Math.max(0, Math.min(100, fx.wetDryMix ?? 100)) / 100);

  return {
    bassEqDb: fx.eqBassDb || 0,
    clarityEqDb: fx.eqClarityDb || 0,
    compressorThresholdDb: -10 - compFactor * 28,
    compressorRatio: 1 + compFactor * 10,
    dryGain: 1 - wetRatio * 0.45,
    wetGain: wetRatio * 0.65,
    voiceGain: Math.max(0, Math.min(1.8, (fx.voiceVolume ?? 100) / 100)),
    backingGain,
  };
}

export function computeDeEsserGainDb(fx: FxChainSettings, isABComparing: boolean): number {
  if (isABComparing) return 0;
  const amt = Math.max(0, Math.min(100, Number(fx.deEsserAmount) || 0));
  return -((amt / 100) * 12);
}

/**
 * Smooth raised-cosine Fade In / Fade Out on PCM audio.
 */
export function applyFadeInOutChannel(
  input: Float32Array,
  fadeInSec: number,
  fadeOutSec: number,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const n = input.length;
  const out = new Float32Array(new ArrayBuffer(n * 4));
  out.set(input);
  if (n === 0 || sampleRate <= 0) return out;
  const inSamples = Math.min(Math.floor(n * 0.48), Math.max(0, Math.round((fadeInSec || 0) * sampleRate)));
  const outSamples = Math.min(Math.floor(n * 0.48), Math.max(0, Math.round((fadeOutSec || 0) * sampleRate)));
  for (let i = 0; i < inSamples; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / Math.max(1, inSamples)));
    out[i] *= gain;
  }
  for (let i = 0; i < outSamples; i++) {
    const idx = n - 1 - i;
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / Math.max(1, outSamples)));
    out[idx] *= gain;
  }
  return out;
}

/**
 * Normalizes multi-channel PCM peak level to targetDb (default -1.0 dBFS broadcast headroom).
 */
export function normalizeChannelsToTargetDb(
  channels: Float32Array[],
  targetDb = -1.0,
): Float32Array<ArrayBuffer>[] {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  const targetAmp = Math.pow(10, targetDb / 20);
  const scale = peak > 1e-5 ? Math.min(12, targetAmp / peak) : 1;
  return channels.map((ch) => {
    const out = new Float32Array(new ArrayBuffer(ch.length * 4));
    for (let i = 0; i < ch.length; i++) {
      out[i] = Math.max(-1, Math.min(1, ch[i] * scale));
    }
    return out;
  });
}

/**
 * Detects leading and trailing silence below thresholdDb and returns normalized [startRatio, endRatio].
 */
export function detectSilenceTrimRatios(
  channel: Float32Array,
  sampleRate: number,
  thresholdDb = -42,
): {startRatio: number; endRatio: number} {
  if (channel.length === 0 || sampleRate <= 0) return {startRatio: 0, endRatio: 1};
  const threshAmp = Math.pow(10, thresholdDb / 20);
  const padSamples = Math.floor(sampleRate * 0.08);
  let first = 0;
  while (first < channel.length && Math.abs(channel[first]) < threshAmp) {
    first++;
  }
  let last = channel.length - 1;
  while (last > first && Math.abs(channel[last]) < threshAmp) {
    last--;
  }
  if (first >= last) return {startRatio: 0, endRatio: 1};
  const startSample = Math.max(0, first - padSamples);
  const endSample = Math.min(channel.length, last + padSamples);
  const minSpan = Math.floor(sampleRate * 0.25);
  if (endSample - startSample < minSpan) return {startRatio: 0, endRatio: 1};
  return {
    startRatio: Number((startSample / channel.length).toFixed(3)),
    endRatio: Number((endSample / channel.length).toFixed(3)),
  };
}

/**
 * Pure PCM Formant / Spectral Tone Tilt filter (-10 warm chest .. +10 bright presence).
 */
export function applyFormantTiltChannel(
  input: Float32Array,
  formantTilt: number,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const n = input.length;
  const out = new Float32Array(new ArrayBuffer(n * 4));
  const clampedTilt = Math.max(-10, Math.min(10, Number(formantTilt) || 0));
  if (n === 0 || Math.abs(clampedTilt) < 0.1) {
    out.set(input);
    return out;
  }

  // First-order pivot around 950 Hz separating warmth (<950Hz) and presence (>950Hz)
  const dt = 1 / Math.max(8000, sampleRate);
  const rc = 1 / (2 * Math.PI * 950);
  const alpha = dt / (rc + dt);
  const warmBoost = clampedTilt < 0 ? (-clampedTilt / 10) * 0.55 : -(clampedTilt / 10) * 0.25;
  const brightBoost = clampedTilt > 0 ? (clampedTilt / 10) * 0.55 : (clampedTilt / 10) * 0.2;

  let lp = 0;
  for (let i = 0; i < n; i++) {
    const x = input[i] ?? 0;
    lp = lp + alpha * (x - lp);
    const hp = x - lp;
    const shaped = x + lp * warmBoost + hp * brightBoost;
    out[i] = Math.max(-1, Math.min(1, shaped));
  }
  return out;
}

/**
 * Optional metallic/robotic ring modulation for synth character voices.
 */
export function applyRoboticRingModChannel(
  input: Float32Array,
  modHz: number,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const n = input.length;
  const out = new Float32Array(new ArrayBuffer(n * 4));
  const freq = Math.max(0, Math.min(120, Number(modHz) || 0));
  if (n === 0 || freq <= 0 || sampleRate <= 0) {
    out.set(input);
    return out;
  }
  const twoPiF = (2 * Math.PI * freq) / sampleRate;
  for (let i = 0; i < n; i++) {
    const carrier = 0.52 + 0.48 * Math.sin(twoPiF * i);
    out[i] = (input[i] ?? 0) * carrier;
  }
  return out;
}

/**
 * Blends dry (unprocessed) and wet (effected) audio channels cleanly by wetDryPct [0..100].
 */
export function applyWetDryMixChannels(
  dryChannels: Float32Array[],
  wetChannels: Float32Array[],
  wetDryPct: number,
): Float32Array<ArrayBuffer>[] {
  const wetRatio = Math.max(0, Math.min(100, Number(wetDryPct) || 0)) / 100;
  const dryRatio = 1 - wetRatio;
  const chCount = Math.max(dryChannels.length, wetChannels.length);
  const out: Float32Array<ArrayBuffer>[] = [];

  for (let ch = 0; ch < chCount; ch++) {
    const dArr = dryChannels[ch] || dryChannels[0] || new Float32Array(0);
    const wArr = wetChannels[ch] || wetChannels[0] || dArr;
    const len = Math.max(dArr.length, wArr.length);
    const mixed = new Float32Array(new ArrayBuffer(len * 4));
    for (let i = 0; i < len; i++) {
      const d = i < dArr.length ? dArr[i] : 0;
      const w = i < wArr.length ? wArr[i] : 0;
      mixed[i] = d * dryRatio + w * wetRatio;
    }
    out.push(mixed);
  }
  return out;
}

/**
 * Computes RMS decibel level (-60 to 0 dB) from a normalized PCM Float32Array.
 */
export function computeRmsDb(buffer: Float32Array): number {
  if (buffer.length === 0) return -60;
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms <= 1e-6) return -60;
  const db = 20 * Math.log10(rms);
  return Math.max(-60, Math.min(0, Math.round(db * 10) / 10));
}

/**
 * Autocorrelation pitch detection tuned for human voice (65 Hz - 480 Hz).
 * Returns null when signal is silent or unvoiced/noisy.
 */
export function detectPitchAutocorrelation(
  buffer: Float32Array,
  sampleRate: number,
): number | null {
  const n = buffer.length;
  if (n < 256 || sampleRate <= 0) return null;

  let rms = 0;
  for (let i = 0; i < n; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / n);
  if (rms < 0.012) return null; // Silence gate

  const minLag = Math.floor(sampleRate / 480);
  const maxLag = Math.min(Math.floor(n / 2), Math.floor(sampleRate / 65));
  if (maxLag <= minLag) return null;

  let zeroLagCorr = 0;
  for (let i = 0; i < n - maxLag; i++) {
    zeroLagCorr += buffer[i] * buffer[i];
  }
  if (zeroLagCorr <= 1e-8) return null;

  const correlations = new Float32Array(maxLag + 1);
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let normA = 0;
    let normB = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      corr += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    const normalized = denom > 1e-8 ? corr / denom : 0;
    correlations[lag] = normalized;
    if (normalized > bestCorr) {
      bestCorr = normalized;
    }
  }

  if (bestCorr < 0.55) {
    return null;
  }

  // Pick the first strong local peak (>= 92% of global max) to avoid octave-halving
  const threshold = bestCorr * 0.92;
  let chosenLag = -1;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (
      correlations[lag] >= threshold &&
      correlations[lag] >= correlations[lag - 1] &&
      correlations[lag] >= correlations[lag + 1]
    ) {
      chosenLag = lag;
      break;
    }
  }
  if (chosenLag === -1) {
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (correlations[lag] === bestCorr) {
        chosenLag = lag;
        break;
      }
    }
  }

  if (chosenLag <= 0) return null;
  const hz = sampleRate / chosenLag;
  if (hz < 65 || hz > 480) return null;
  return Math.round(hz * 10) / 10;
}

/**
 * Computes a 0-100 stability score from recent pitch/volume observations.
 */
export function computeStabilityScore(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length < 2) return 100;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  if (mean <= 0) return 0;
  const variance =
    valid.reduce((acc, val) => acc + (val - mean) * (val - mean), 0) / valid.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.round(Math.max(0, Math.min(100, 100 - cv * 220)));
}

/**
 * Computes safe sample start/end indices from normalized trim ratios [0..1].
 */
export function computeTrimSamples(
  totalSamples: number,
  startRatio: number,
  endRatio: number,
  minSamples = 1,
): {startSample: number; endSample: number} {
  if (totalSamples <= 0) return {startSample: 0, endSample: 0};
  const clampedStart = Math.max(0, Math.min(1, startRatio));
  const clampedEnd = Math.max(clampedStart, Math.min(1, endRatio));
  let startSample = Math.floor(clampedStart * totalSamples);
  let endSample = Math.floor(clampedEnd * totalSamples);
  if (endSample - startSample < minSamples) {
    endSample = Math.min(totalSamples, startSample + minSamples);
    if (endSample - startSample < minSamples) {
      startSample = Math.max(0, endSample - minSamples);
    }
  }
  return {startSample, endSample};
}

/**
 * Smooth Attack / Hold / Release Noise Gate to suppress background hiss cleanly without choppy syllables.
 */
export function applySmoothNoiseGate(
  input: Float32Array,
  thresholdDb: number,
  sampleRate: number,
  options?: {attackMs?: number; holdMs?: number; releaseMs?: number; floorGain?: number},
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(input.length * 4));
  if (input.length === 0) return out;
  if (thresholdDb <= -59) {
    out.set(input);
    return out;
  }

  const thresholdAmp = Math.pow(10, Math.max(-80, Math.min(-10, thresholdDb)) / 20);
  const attackSamples = Math.max(1, Math.floor(((options?.attackMs ?? 5) / 1000) * sampleRate));
  const holdSamples = Math.max(0, Math.floor(((options?.holdMs ?? 45) / 1000) * sampleRate));
  const releaseSamples = Math.max(1, Math.floor(((options?.releaseMs ?? 65) / 1000) * sampleRate));
  const floorGain = options?.floorGain ?? 0.06;

  let env = floorGain;
  let holdCounter = 0;

  for (let i = 0; i < input.length; i++) {
    const absVal = Math.abs(input[i]);
    if (absVal >= thresholdAmp) {
      holdCounter = holdSamples;
      env = Math.min(1, env + (1 - floorGain) / attackSamples);
    } else if (holdCounter > 0) {
      holdCounter -= 1;
      env = Math.min(1, env + (1 - floorGain) / attackSamples);
    } else {
      env = Math.max(floorGain, env - (1 - floorGain) / releaseSamples);
    }
    out[i] = input[i] * env;
  }
  return out;
}

/**
 * Removes [cutStart, cutEnd) from a channel and applies a 15ms equal-power crossfade at the splice boundary.
 */
export function cutSegmentWithCrossfade(
  input: Float32Array,
  cutStart: number,
  cutEnd: number,
  sampleRate: number,
  fadeMs = 15,
): Float32Array<ArrayBuffer> {
  const safeStart = Math.max(0, Math.min(input.length, Math.floor(cutStart)));
  const safeEnd = Math.max(safeStart, Math.min(input.length, Math.floor(cutEnd)));
  const fadeSamples = Math.min(
    Math.floor(((fadeMs || 15) / 1000) * sampleRate),
    safeStart,
    input.length - safeEnd,
  );

  const headEnd = safeStart;
  const tailStart = safeEnd + Math.max(0, fadeSamples);
  const tailLen = Math.max(0, input.length - tailStart);
  const totalLen = Math.max(1, headEnd + tailLen);
  const out = new Float32Array(new ArrayBuffer(totalLen * 4));

  if (headEnd > 0) {
    out.set(input.subarray(0, headEnd), 0);
  }
  if (tailLen > 0) {
    out.set(input.subarray(tailStart), headEnd);
  }

  if (fadeSamples > 1 && headEnd >= fadeSamples && safeEnd + fadeSamples <= input.length) {
    const blendOffset = headEnd - fadeSamples;
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / (fadeSamples - 1);
      const gainOut = Math.cos(t * Math.PI * 0.5);
      const gainIn = Math.sin(t * Math.PI * 0.5);
      const sHead = input[blendOffset + i] || 0;
      const sTail = input[safeEnd + i] || 0;
      out[blendOffset + i] = sHead * gainOut + sTail * gainIn;
    }
  }

  return out;
}

/**
 * Overlap-Add (WSOLA) time scaling without changing pitch.
 * stretchFactor > 1 lengthens duration; stretchFactor < 1 shortens duration.
 */
export function timeStretchOlas(
  input: Float32Array,
  stretchFactor: number,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const n = input.length;
  if (n < 64 || Math.abs(stretchFactor - 1) < 0.005) {
    const copy = new Float32Array(new ArrayBuffer(n * 4));
    copy.set(input);
    return copy;
  }

  const safeFactor = Math.max(0.35, Math.min(3.0, stretchFactor));
  const targetLen = Math.max(64, Math.round(n * safeFactor));
  const out = new Float32Array(new ArrayBuffer(targetLen * 4));
  const normAcc = new Float32Array(targetLen);

  // ~36ms Hann window rounded to even samples
  let winSize = Math.max(256, Math.min(2048, Math.round(sampleRate * 0.036)));
  if (winSize % 2 !== 0) winSize += 1;
  if (winSize > n) {
    const fallback = resampleLinear(input, targetLen);
    return fallback;
  }

  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  const synHop = Math.max(64, Math.floor(winSize / 4));
  const anaHopFloat = synHop / safeFactor;
  const searchRadius = Math.min(Math.floor(winSize * 0.16), Math.floor(sampleRate * 0.004));
  const overlapLen = Math.min(synHop, Math.floor(winSize / 2));

  let synPos = 0;
  let anaPosFloat = 0;

  while (synPos < targetLen) {
    const nominalAna = Math.min(Math.max(0, Math.round(anaPosFloat)), Math.max(0, n - winSize));
    let bestAna = nominalAna;

    if (synPos > 0 && searchRadius > 0 && nominalAna > searchRadius && nominalAna + winSize + searchRadius < n) {
      let bestCorr = -Infinity;
      for (let delta = -searchRadius; delta <= searchRadius; delta += 2) {
        const cand = nominalAna + delta;
        let dot = 0;
        for (let k = 0; k < overlapLen; k += 2) {
          dot += (out[synPos + k] || 0) * input[cand + k];
        }
        if (dot > bestCorr) {
          bestCorr = dot;
          bestAna = cand;
        }
      }
    }

    const writeLimit = Math.min(winSize, targetLen - synPos, n - bestAna);
    for (let i = 0; i < writeLimit; i++) {
      const w = hann[i];
      out[synPos + i] += input[bestAna + i] * w;
      normAcc[synPos + i] += w;
    }

    synPos += synHop;
    anaPosFloat += anaHopFloat;
    if (anaPosFloat > n - winSize && synPos < targetLen) {
      anaPosFloat = Math.max(0, n - winSize);
    }
  }

  for (let i = 0; i < targetLen; i++) {
    if (normAcc[i] > 1e-4) {
      out[i] /= normAcc[i];
    }
  }

  return out;
}

function resampleLinear(input: Float32Array, targetLen: number): Float32Array<ArrayBuffer> {
  const safeLen = Math.max(1, targetLen);
  const out = new Float32Array(new ArrayBuffer(safeLen * 4));
  if (input.length === 0) return out;
  if (input.length === 1) {
    out.fill(input[0]);
    return out;
  }

  const ratio = (input.length - 1) / Math.max(1, safeLen - 1);
  for (let i = 0; i < safeLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(input.length - 1, idx + 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Independent Pitch Shift (semitones) and Playback Pace (0.5x..2.0x) using OLA time-scaling + resampling.
 * Changing pitch preserves duration; changing pace preserves pitch.
 */
export function processPitchAndPaceChannel(
  input: Float32Array,
  pitchSemitones: number,
  paceRate: number,
  sampleRate: number,
): Float32Array<ArrayBuffer> {
  const safePace = Math.max(0.5, Math.min(2.0, Number(paceRate) || 1));
  const safePitch = Math.max(-12, Math.min(12, Number(pitchSemitones) || 0));

  if (Math.abs(safePace - 1) < 0.005 && Math.abs(safePitch) < 0.02) {
    const copy = new Float32Array(new ArrayBuffer(input.length * 4));
    copy.set(input);
    return copy;
  }

  const pitchFactor = Math.pow(2, safePitch / 12);
  // First time-stretch by pitchFactor / paceRate (pitch stays unchanged),
  // then resample by 1 / pitchFactor -> shifts pitch by pitchFactor and sets final duration = N / paceRate!
  const olaStretchRatio = pitchFactor / safePace;
  const stretched = timeStretchOlas(input, olaStretchRatio, sampleRate);

  if (Math.abs(pitchFactor - 1) < 0.005) {
    return stretched;
  }

  const finalLen = Math.max(1, Math.round(input.length / safePace));
  return resampleLinear(stretched, finalLen);
}

export function processPitchAndPaceChannels(
  channels: Float32Array[],
  pitchSemitones: number,
  paceRate: number,
  sampleRate: number,
): Float32Array<ArrayBuffer>[] {
  return channels.map((ch) =>
    processPitchAndPaceChannel(ch, pitchSemitones, paceRate, sampleRate),
  );
}

/**
 * Brickwall peak limiter with smooth gain recovery enforcing a ceiling (default -1.5 dB).
 */
export function applyBrickwallLimiter(
  channels: Float32Array[],
  ceilingDb = -1.5,
  sampleRate = 44100,
): Float32Array<ArrayBuffer>[] {
  if (channels.length === 0) return [];
  const length = channels[0].length;
  const ceiling = Math.pow(10, ceilingDb / 20);
  const outChannels = channels.map(() => new Float32Array(new ArrayBuffer(length * 4)));

  const releaseSamples = Math.max(1, Math.floor(sampleRate * 0.05));
  let gain = 1.0;

  for (let i = 0; i < length; i++) {
    let framePeak = 0;
    for (let ch = 0; ch < channels.length; ch++) {
      const a = Math.abs(channels[ch][i] ?? 0);
      if (a > framePeak) framePeak = a;
    }

    const neededGain = framePeak > ceiling ? ceiling / framePeak : 1.0;
    if (neededGain < gain) {
      gain = neededGain; // instant attack catches transient peaks cleanly
    } else {
      gain = Math.min(1.0, gain + (1.0 - gain) / releaseSamples);
    }

    for (let ch = 0; ch < channels.length; ch++) {
      const s = (channels[ch][i] ?? 0) * gain;
      outChannels[ch][i] = Math.max(-ceiling, Math.min(ceiling, s));
    }
  }

  return outChannels;
}

/**
 * CapCut-style browser Vocal Remover & Music/Instrumental Stem Separator.
 * Uses stereo mid-side phase decomposition + vocal-band IIR weighting (220 Hz - 4.2 kHz)
 * so low sub-bass and stereo sides remain in the Instrumental stem while center vocals isolate cleanly.
 */
export function separateVocalAndMusicStems(
  channels: Float32Array[],
  sampleRate: number,
): SeparatedStemsResult {
  const numSamples = channels[0]?.length || 0;
  const isStereoSource = channels.length >= 2 && numSamples > 0;

  const vocL = new Float32Array(new ArrayBuffer(numSamples * 4));
  const vocR = new Float32Array(new ArrayBuffer(numSamples * 4));
  const instL = new Float32Array(new ArrayBuffer(numSamples * 4));
  const instR = new Float32Array(new ArrayBuffer(numSamples * 4));

  if (numSamples === 0) {
    return {
      vocalsChannels: isStereoSource ? [vocL, vocR] : [vocL],
      instrumentalChannels: isStereoSource ? [instL, instR] : [instL],
      sampleRate,
      isStereoSource,
    };
  }

  // First-order IIR coefficients for vocal band-pass separation
  const dt = 1 / Math.max(8000, sampleRate);
  const rcLowCut = 1 / (2 * Math.PI * 210); // keeps bass (<210 Hz) cleanly in Instrumental
  const alphaHp = rcLowCut / (rcLowCut + dt);

  const rcHighCut = 1 / (2 * Math.PI * 4200); // keeps air (>4.2 kHz) crisp in Instrumental
  const alphaLp = dt / (rcHighCut + dt);

  const envDecay = Math.exp(-1 / Math.max(1, sampleRate * 0.025));
  let hpState = 0;
  let prevMid = 0;
  let lpState = 0;
  let midBandEnv = 0;
  let sideEnv = 0;

  if (!isStereoSource) {
    const mono = channels[0];
    for (let i = 0; i < numSamples; i++) {
      const x = mono[i] ?? 0;
      hpState = alphaHp * (hpState + x - prevMid);
      prevMid = x;
      lpState = lpState + alphaLp * (hpState - lpState);

      const vocalEst = lpState * 0.92;
      vocL[i] = vocalEst;
      instL[i] = x - vocalEst * 0.85;
    }
    return {
      vocalsChannels: [vocL],
      instrumentalChannels: [instL],
      sampleRate,
      isStereoSource: false,
    };
  }

  const left = channels[0];
  const right = channels[1];

  for (let i = 0; i < numSamples; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    const mid = 0.5 * (l + r);
    const side = 0.5 * (l - r);

    // Isolate vocal core frequency band (210 Hz – 4.2 kHz) within the center Mid channel
    hpState = alphaHp * (hpState + mid - prevMid);
    prevMid = mid;
    lpState = lpState + alphaLp * (hpState - lpState);

    const midBand = lpState;
    midBandEnv = midBandEnv * envDecay + (1 - envDecay) * Math.abs(midBand);
    sideEnv = sideEnv * envDecay + (1 - envDecay) * Math.abs(side);

    // Center-band vocal weight [0.75..1.0]: keeps center vocal isolation & removal strong even during loud wide-stereo music
    const totalEnergy = midBandEnv + sideEnv * 0.25 + 1e-6;
    const centerRatio = Math.max(0.75, Math.min(1.0, 0.78 + 0.22 * (midBandEnv / totalEnergy)));
    const vocalComponent = midBand * centerRatio;

    vocL[i] = vocalComponent;
    vocR[i] = vocalComponent;

    // Preserve sub-bass (<210Hz) + top air (>4.2kHz) + stereo side ambience in Instrumental
    const midResidual = mid - vocalComponent;
    instL[i] = midResidual + side;
    instR[i] = midResidual - side;
  }

  return {
    vocalsChannels: [vocL, vocR],
    instrumentalChannels: [instL, instR],
    sampleRate,
    isStereoSource: true,
  };
}

/**
 * Applies stem gain, mute, and solo controls to separated Vocals and Music/Instrumental stems.
 */
export function applyStemMixChannels(
  stems: SeparatedStemsResult,
  settings: StemSeparatorSettings,
): Float32Array<ArrayBuffer>[] {
  const hasSolo = settings.vocalSolo || settings.musicSolo;
  const playVocals = hasSolo ? settings.vocalSolo : !settings.vocalMuted;
  const playMusic = hasSolo ? settings.musicSolo : !settings.musicMuted;

  const vGain = playVocals ? Math.max(0, Math.min(1.5, settings.vocalGainPct / 100)) : 0;
  const mGain = playMusic ? Math.max(0, Math.min(1.5, settings.musicGainPct / 100)) : 0;

  const chCount = Math.max(stems.vocalsChannels.length, stems.instrumentalChannels.length);
  const numSamples = stems.vocalsChannels[0]?.length || stems.instrumentalChannels[0]?.length || 0;
  const out: Float32Array<ArrayBuffer>[] = [];

  for (let ch = 0; ch < chCount; ch++) {
    const vArr = stems.vocalsChannels[ch] || stems.vocalsChannels[0];
    const mArr = stems.instrumentalChannels[ch] || stems.instrumentalChannels[0];
    const buf = new Float32Array(new ArrayBuffer(numSamples * 4));
    for (let i = 0; i < numSamples; i++) {
      buf[i] = (vArr?.[i] ?? 0) * vGain + (mArr?.[i] ?? 0) * mGain;
    }
    out.push(buf);
  }
  return out;
}

/**
 * Triggers a safe file download with delayed ObjectURL revocation (1500ms) for Android WebView & Safari reliability.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Language-calibrated ideal speaking pace ranges (WPM or equivalent word units/min).
 */
export function getLanguageWpmRange(language: string): {min: number; max: number; ideal: number} {
  const norm = language.trim().toLowerCase();
  if (norm.includes('japanese') || norm.includes('mandarin') || norm.includes('chinese')) {
    return {min: 105, max: 165, ideal: 135};
  }
  if (norm.includes('korean') || norm.includes('thai')) {
    return {min: 100, max: 160, ideal: 130};
  }
  if (
    norm.includes('hindi') ||
    norm.includes('tamil') ||
    norm.includes('telugu') ||
    norm.includes('bengali') ||
    norm.includes('marathi') ||
    norm.includes('urdu')
  ) {
    return {min: 100, max: 165, ideal: 132};
  }
  if (norm.includes('spanish') || norm.includes('french') || norm.includes('italian')) {
    return {min: 115, max: 180, ideal: 148};
  }
  return {min: 95, max: 175, ideal: 135};
}

function clampMetric(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.max(min, Math.min(max, num)));
}

/**
 * Validates and clamps AI voice analysis scores into bounded studio ranges.
 */
export function clampAnalysisReport(
  raw: Partial<VoiceAnalysisReport>,
  language: string,
  fallbackTelemetry?: {pitchStability?: number},
): VoiceAnalysisReport {
  const wpmCal = getLanguageWpmRange(language);
  const fallbackStab = clampMetric(fallbackTelemetry?.pitchStability, 0, 100, 75);

  const missingElements = Array.isArray(raw.missingElements)
    ? raw.missingElements
        .filter((item) => item && typeof item.area === 'string' && typeof item.finding === 'string')
        .slice(0, 8)
        .map((item) => ({
          area: item.area.trim() || 'Vocal Delivery',
          severity: ['high', 'medium', 'low'].includes(String(item.severity).toLowerCase())
            ? String(item.severity).toLowerCase()
            : 'medium',
          finding: item.finding.trim(),
          fixAction: (item.fixAction || 'Practice steady breath support and clear articulation.').trim(),
        }))
    : [];

  const detectedBreaks: VocalBreakFinding[] | undefined = Array.isArray(raw.detectedBreaks)
    ? raw.detectedBreaks
        .filter((b) => b && typeof b.summary === 'string')
        .slice(0, 10)
        .map((b, idx) => ({
          id: typeof b.id === 'string' && b.id.trim() ? b.id : `brk-${idx}`,
          startSec: Number.isFinite(Number(b.startSec)) ? Math.max(0, Number(b.startSec)) : 0,
          endSec: Number.isFinite(Number(b.endSec)) ? Math.max(0, Number(b.endSec)) : 0,
          type: (
            ['voice_crack', 'pitch_dropout', 'breath_drop', 'thin_strain', 'clipping_peak'].includes(
              String(b.type),
            )
              ? b.type
              : 'voice_crack'
          ) as VocalBreakFinding['type'],
          severity: (
            ['high', 'medium', 'low'].includes(String(b.severity).toLowerCase())
              ? String(b.severity).toLowerCase()
              : 'medium'
          ) as VocalBreakFinding['severity'],
          pitchJumpSt: Number.isFinite(Number(b.pitchJumpSt)) ? Number(b.pitchJumpSt) : undefined,
          dbDrop: Number.isFinite(Number(b.dbDrop)) ? Number(b.dbDrop) : undefined,
          summary: b.summary.trim(),
          physicalFix: (b.physicalFix || 'Anchor breath low in your diaphragm before raising volume.').trim(),
        }))
    : undefined;

  const coachingPillars: CoachingPillarItem[] | undefined = Array.isArray(raw.coachingPillars)
    ? raw.coachingPillars
        .filter((p) => p && typeof p.pillar === 'string' && typeof p.insight === 'string')
        .slice(0, 6)
        .map((p) => ({
          pillar: p.pillar.trim(),
          status: (
            ['strong', 'needs_work', 'critical'].includes(String(p.status).toLowerCase())
              ? String(p.status).toLowerCase()
              : 'needs_work'
          ) as CoachingPillarItem['status'],
          insight: p.insight.trim(),
          drillFix: (p.drillFix || 'Rehearse the line on steady airflow before adding push.').trim(),
        }))
    : undefined;

  const rawTarget = raw.targetMetrics as {vocalDynamics?: unknown; airPressure?: unknown} | undefined;
  const rawUser = raw.userMetrics as {vocalDynamics?: unknown; airPressure?: unknown} | undefined;

  return {
    overallScore: clampMetric(raw.overallScore, 0, 100, 72),
    estimatedWpm: clampMetric(raw.estimatedWpm ?? raw.userMetrics?.wpm, 40, 240, wpmCal.ideal),
    directorNote:
      typeof raw.directorNote === 'string' && raw.directorNote.trim()
        ? raw.directorNote.trim()
        : 'Maintain steady diaphragmatic vocal projection through sentence endings.',
    demoCoachingCue:
      typeof raw.demoCoachingCue === 'string' && raw.demoCoachingCue.trim()
        ? raw.demoCoachingCue.trim()
        : 'Deliver clearly with grounded chest resonance and intentional pauses.',
    spokenCoachScript:
      typeof raw.spokenCoachScript === 'string' && raw.spokenCoachScript.trim()
        ? raw.spokenCoachScript.trim()
        : undefined,
    analysisMode: raw.analysisMode,
    modelUsed: raw.modelUsed,
    detectedBreaks,
    coachingPillars,
    acousticSummary: raw.acousticSummary,
    missingElements,
    targetMetrics: {
      wpm: clampMetric(raw.targetMetrics?.wpm, 60, 220, wpmCal.ideal),
      pitchStability: clampMetric(raw.targetMetrics?.pitchStability, 50, 100, 88),
      vocalDynamics: clampMetric(rawTarget?.vocalDynamics ?? rawTarget?.airPressure, 50, 100, 85),
      clarity: clampMetric(raw.targetMetrics?.clarity, 50, 100, 90),
      emotionMatch: clampMetric(raw.targetMetrics?.emotionMatch, 50, 100, 88),
    },
    userMetrics: {
      wpm: clampMetric(raw.userMetrics?.wpm ?? raw.estimatedWpm, 40, 240, wpmCal.ideal),
      pitchStability: clampMetric(raw.userMetrics?.pitchStability, 0, 100, fallbackStab),
      vocalDynamics: clampMetric(rawUser?.vocalDynamics ?? rawUser?.airPressure, 0, 100, 70),
      clarity: clampMetric(raw.userMetrics?.clarity, 0, 100, 74),
      emotionMatch: clampMetric(raw.userMetrics?.emotionMatch, 0, 100, 70),
    },
  };
}

/**
 * Extracts normalized waveform peak bins (0..1) for visual waveform rendering.
 */
export function extractWaveformPeaks(samples: Float32Array, bins = 96): number[] {
  if (samples.length === 0 || bins <= 0) return Array(Math.max(1, bins)).fill(0.05);
  const step = Math.max(1, Math.floor(samples.length / bins));
  const peaks: number[] = [];
  for (let i = 0; i < bins; i++) {
    const start = i * step;
    const end = Math.min(samples.length, start + step);
    let maxAmp = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(samples[j]);
      if (a > maxAmp) maxAmp = a;
    }
    peaks.push(Math.max(0.04, Math.min(1, maxAmp)));
  }
  return peaks;
}

function writeWavHeader(
  view: DataView,
  numChannels: number,
  sampleRate: number,
  dataSize: number,
): void {
  const blockAlign = numChannels * 2;
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
}

/**
 * Extracts raw Float32Array channel views from any AudioBuffer-like object.
 */
export function audioBufferToChannels(buffer: {
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}): Float32Array[] {
  return Array.from({length: buffer.numberOfChannels}, (_, ch) => buffer.getChannelData(ch));
}

/**
 * Encodes multi-channel Float32Array PCM buffers into a standard 16-bit RIFF WAV Uint8Array.
 */
export function encodeWavFromChannels(
  channels: Float32Array[],
  sampleRate: number,
): Uint8Array {
  const numChannels = Math.max(1, channels.length);
  const numSamples = channels[0]?.length || 0;
  const dataSize = numSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeWavHeader(view, numChannels, sampleRate, dataSize);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch]?.[i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Encodes mono or stereo Float32Array PCM buffers into a standard MP3 Uint8Array cleanly in the browser.
 */
export function encodeMp3FromChannels(
  channels: Float32Array[],
  sampleRate: number,
  kbps = 128,
): Uint8Array {
  const numChannels = Math.min(2, Math.max(1, channels.length));
  const numSamples = channels[0]?.length || 0;
  const encoder = new Mp3Encoder(numChannels, sampleRate, kbps);
  const blockSize = 1152;

  const toInt16 = (input: Float32Array): Int16Array => {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i] ?? 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };

  const left = toInt16(channels[0] || new Float32Array(0));
  const right = numChannels === 2 ? toInt16(channels[1] || channels[0]) : undefined;

  const mp3Chunks: Uint8Array[] = [];
  for (let i = 0; i < numSamples; i += blockSize) {
    const leftChunk = left.subarray(i, i + blockSize);
    const encoded = right
      ? encoder.encodeBuffer(leftChunk, right.subarray(i, i + blockSize))
      : encoder.encodeBuffer(leftChunk);
    if (encoded.length > 0) {
      mp3Chunks.push(new Uint8Array(encoded));
    }
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(new Uint8Array(flushed));
  }

  const totalBytes = mp3Chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of mp3Chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export function parsePcmSampleRate(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d{4,6})/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000) {
      return parsed;
    }
  }
  return 24000;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function ensureWavAudioBase64(
  base64Audio: string,
  mimeType?: string,
): {audioBase64: string; mimeType: string} {
  const bytes = base64ToBytes(base64Audio);
  const hasRiffHeader =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45;

  if (hasRiffHeader) {
    return {audioBase64: base64Audio, mimeType: 'audio/wav'};
  }

  const sampleRate = parsePcmSampleRate(mimeType);
  const wavBuffer = new ArrayBuffer(44 + bytes.length);
  writeWavHeader(new DataView(wavBuffer), 1, sampleRate, bytes.length);
  const outBytes = new Uint8Array(wavBuffer);
  outBytes.set(bytes, 44);

  return {
    audioBase64: bytesToBase64(outBytes),
    mimeType: 'audio/wav',
  };
}

export interface LipActivityWindow {
  startSec: number;
  endSec: number;
  peakRms: number;
}

export interface AcousticFramePoint {
  timeSec: number;
  pitchHz: number | null;
  db: number;
  strainRatio: number;
  voiced: boolean;
  breakFlag: boolean;
}

export interface VocalAcousticDiagnostics extends AcousticDiagnosticSummary {
  breakEvents: VocalBreakFinding[];
  timeline: AcousticFramePoint[];
}

export interface TakeComparisonDelta {
  scoreDelta: number;
  constancyDelta: number;
  stabilityDelta: number;
  breakCountDelta: number;
  breathSupportDelta: number;
  dynamicRangeDelta: number;
  headline: string;
}

export interface LipAlignmentReport {
  offsetMs: number;
  recommendedPace: number;
  confidence: number;
  overlapPct: number;
  matchedCues: number;
  totalTargetCues: number;
  avgDeltaMs: number;
  shiftedVoiceWindows: LipActivityWindow[];
}

/**
 * Computes frame-by-frame raw vocal forensics directly from PCM samples (no transcript required):
 * detects voice cracks/octave breaks, pitch dropouts, breath-tail fade drops, thin/strained
 * projection, clipping peaks, chest warmth balance, and vocal constancy.
 */
export function analyzeVocalPerformanceFrames(
  samples: Float32Array,
  sampleRate: number,
  options?: {targetPitchMinHz?: number; targetPitchMaxHz?: number},
): VocalAcousticDiagnostics {
  const durationSec = sampleRate > 0 ? Math.round((samples.length / sampleRate) * 100) / 100 : 0;
  if (samples.length < 512 || sampleRate <= 0) {
    return {
      durationSec,
      avgPitchHz: 0,
      minPitchHz: 0,
      maxPitchHz: 0,
      pitchRangeSemitones: 0,
      pitchStability: 0,
      constancyScore: 0,
      avgDb: -60,
      peakDb: -60,
      dynamicRangeDb: 0,
      breathSupportScore: 0,
      strainIndex: 0,
      chestWarmthRatio: 50,
      activeSpeechRatio: 0,
      phraseCount: 0,
      pauseCount: 0,
      endingDropCount: 0,
      clippingCount: 0,
      micDistanceStatus: 'too_far_quiet',
      breakEvents: [],
      timeline: [],
    };
  }

  const winSize = Math.min(samples.length, Math.max(1024, Math.floor(sampleRate * 0.045)));
  const hopSize = Math.max(512, Math.floor(sampleRate * 0.045));
  const timeline: AcousticFramePoint[] = [];
  const rawPitchList: number[] = [];
  const activeDbList: number[] = [];
  const strainList: number[] = [];
  let clippingCount = 0;

  // First-order spectral tilt estimator per frame (derivative energy vs fundamental RMS)
  for (let offset = 0; offset + winSize <= samples.length; offset += hopSize) {
    const frame = samples.subarray(offset, offset + winSize);
    const db = computeRmsDb(frame);
    const pitch = detectPitchAutocorrelation(frame, sampleRate);

    let peakAbs = 0;
    let diffSq = 0;
    let rmsSq = 0;
    for (let i = 0; i < frame.length; i++) {
      const s = frame[i];
      const abs = Math.abs(s);
      if (abs > peakAbs) peakAbs = abs;
      rmsSq += s * s;
      if (i > 0) {
        const d = s - frame[i - 1];
        diffSq += d * d;
      }
    }
    const rms = Math.sqrt(rmsSq / frame.length);
    const diffRms = Math.sqrt(diffSq / Math.max(1, frame.length - 1));
    // Normalized high-frequency slope / brightness index (higher = thinner/more strained when loud)
    const strainRatio = rms > 0.01 ? Math.min(1.5, diffRms / (rms * 1.414)) : 0;

    if (peakAbs >= 0.97) {
      clippingCount += 1;
    }

    const voiced = db > -38 && pitch !== null;
    if (voiced && pitch !== null) {
      rawPitchList.push(pitch);
    }
    if (db > -40) {
      activeDbList.push(db);
      strainList.push(strainRatio);
    }

    timeline.push({
      timeSec: Math.round((offset / sampleRate) * 100) / 100,
      pitchHz: pitch,
      db,
      strainRatio: Math.round(strainRatio * 100) / 100,
      voiced,
      breakFlag: false,
    });
  }

  const breakEvents: VocalBreakFinding[] = [];
  const addBreak = (evt: VocalBreakFinding) => {
    // Merge close events within 0.25s of same type
    const prev = breakEvents[breakEvents.length - 1];
    if (prev && prev.type === evt.type && evt.startSec - prev.endSec <= 0.25) {
      prev.endSec = Math.max(prev.endSec, evt.endSec);
      if (evt.severity === 'high') prev.severity = 'high';
      return;
    }
    breakEvents.push(evt);
  };

  // 1. Detect sudden pitch cracks (> 4.5 semitones within <= 180ms) & active harmonic dropouts
  let lastVoicedIdx = -1;
  for (let i = 0; i < timeline.length; i++) {
    const cur = timeline[i];
    if (cur.voiced && cur.pitchHz !== null) {
      if (lastVoicedIdx >= 0 && i - lastVoicedIdx <= 4) {
        const prev = timeline[lastVoicedIdx];
        if (prev.pitchHz) {
          const semitoneJump = 12 * Math.log2(cur.pitchHz / prev.pitchHz);
          const absJump = Math.abs(semitoneJump);
          if (absJump >= 4.5) {
            cur.breakFlag = true;
            timeline[lastVoicedIdx].breakFlag = true;
            const roundedJump = Math.round(semitoneJump * 10) / 10;
            addBreak({
              id: `brk-crack-${i}`,
              startSec: prev.timeSec,
              endSec: cur.timeSec,
              type: 'voice_crack',
              severity: absJump >= 7 ? 'high' : 'medium',
              pitchJumpSt: roundedJump,
              summary: `Voice crack / pitch break (${roundedJump > 0 ? `+${roundedJump}` : roundedJump} semitones in ${Math.round((cur.timeSec - prev.timeSec) * 1000)}ms).`,
              physicalFix:
                semitoneJump > 0
                  ? 'Throat tension pushed vocal folds into falsetto/head break. Lower your larynx slightly and engage steady belly breath before this emotional peak.'
                  : 'Airflow collapsed abruptly mid-phrase. Keep ribs expanded and maintain even breath pressure through the consonant release.',
            });
          }
        }
      }
      lastVoicedIdx = i;
    } else if (
      cur.db > -28 &&
      i > 0 &&
      i < timeline.length - 1 &&
      timeline[i - 1].voiced &&
      timeline[i + 1].voiced
    ) {
      // Mid-phrase loud frame lost harmonic pitch lock -> voice crack / breathy break
      cur.breakFlag = true;
      addBreak({
        id: `brk-drop-${i}`,
        startSec: timeline[i - 1].timeSec,
        endSec: timeline[i + 1].timeSec,
        type: 'pitch_dropout',
        severity: 'high',
        summary: `Vocal cord dropout at ${cur.timeSec.toFixed(1)}s (${cur.db.toFixed(0)} dB energy but pitch lost periodicity).`,
        physicalFix:
          'Vocal folds momentarily separated under push. Practice an "ng-to-ah" resonant hum before delivering high-intensity words so cord closure stays clean.',
      });
    }
  }

  // 2. Detect thin/strained projection spikes (loud > -18 dB + thin bright spectral tilt)
  for (let i = 0; i < timeline.length; i++) {
    const cur = timeline[i];
    if (cur.db > -18 && cur.strainRatio > 0.72) {
      cur.breakFlag = true;
      addBreak({
        id: `brk-strain-${i}`,
        startSec: cur.timeSec,
        endSec: Math.round((cur.timeSec + 0.09) * 100) / 100,
        type: 'thin_strain',
        severity: cur.strainRatio > 0.9 ? 'high' : 'medium',
        summary: `Voice thinned out under projection around ${cur.timeSec.toFixed(1)}s (high throat tension vs chest resonance).`,
        physicalFix:
          'Do not squeeze louder from the neck. Open the back throat space ("yawn-sigh" feel) and send projection forward toward your hard palate.',
      });
    }
  }

  // 3. Phrase segmentation -> detect ending breath fade drops & pause cadence
  const speechWindows = detectLipActivityWindows(samples, sampleRate, 0.05, 0.015);
  let endingDropCount = 0;
  for (const w of speechWindows) {
    const phraseDur = w.endSec - w.startSec;
    if (phraseDur < 0.4) continue;
    const phraseFrames = timeline.filter(
      (pt) => pt.timeSec >= w.startSec && pt.timeSec <= w.endSec && pt.db > -52,
    );
    if (phraseFrames.length >= 4) {
      const splitIdx = Math.max(1, Math.floor(phraseFrames.length * 0.68));
      const bodyMean =
        phraseFrames.slice(0, splitIdx).reduce((s, p) => s + p.db, 0) / splitIdx;
      const tailFrames = phraseFrames.slice(splitIdx);
      const tailMean =
        tailFrames.reduce((s, p) => s + p.db, 0) / Math.max(1, tailFrames.length);
      const dropDb = Math.round((bodyMean - tailMean) * 10) / 10;
      if (dropDb >= 8.5) {
        endingDropCount += 1;
        addBreak({
          id: `brk-breath-${w.startSec}`,
          startSec: Math.round((w.startSec + phraseDur * 0.68) * 100) / 100,
          endSec: w.endSec,
          type: 'breath_drop',
          severity: dropDb >= 12 ? 'high' : 'medium',
          dbDrop: dropDb,
          summary: `Sentence-tail breath fade at ${w.endSec.toFixed(1)}s (-${dropDb.toFixed(1)} dB energy drop).`,
          physicalFix:
            'You ran out of reserve breath before finishing the phrase. Take a silent low nasal breath on punctuation and support the final two words.',
        });
      }
    }
  }

  if (clippingCount >= 2) {
    const clipFrame = timeline.find((p) => p.db > -2) || timeline[0];
    addBreak({
      id: 'brk-clip',
      startSec: clipFrame?.timeSec ?? 0,
      endSec: Math.round(((clipFrame?.timeSec ?? 0) + 0.15) * 100) / 100,
      type: 'clipping_peak',
      severity: 'high',
      summary: `Digital mic clipping detected (${clippingCount} overloaded frames).`,
      physicalFix:
        'Step 4–6 inches farther back or angle the microphone 30° off-axis so loud emotional peaks stay clear around -6 dB.',
    });
  }

  const avgPitchHz =
    rawPitchList.length > 0
      ? Math.round(rawPitchList.reduce((a, b) => a + b, 0) / rawPitchList.length)
      : 0;
  const minPitchHz = rawPitchList.length > 0 ? Math.round(Math.min(...rawPitchList)) : 0;
  const maxPitchHz = rawPitchList.length > 0 ? Math.round(Math.max(...rawPitchList)) : 0;
  const pitchRangeSemitones =
    minPitchHz > 0 && maxPitchHz >= minPitchHz
      ? Math.round(12 * Math.log2(maxPitchHz / minPitchHz) * 10) / 10
      : 0;

  const pitchStability = rawPitchList.length >= 2 ? computeStabilityScore(rawPitchList) : 0;

  const avgDb =
    activeDbList.length > 0
      ? Math.round((activeDbList.reduce((a, b) => a + b, 0) / activeDbList.length) * 10) / 10
      : -60;
  const peakDb =
    activeDbList.length > 0 ? Math.round(Math.max(...activeDbList) * 10) / 10 : -60;

  // Dynamic range using 15th vs 90th percentile of active speech dB
  let dynamicRangeDb = 0;
  if (activeDbList.length >= 4) {
    const sortedDb = [...activeDbList].sort((a, b) => a - b);
    const p15 = sortedDb[Math.floor(sortedDb.length * 0.15)];
    const p90 = sortedDb[Math.floor(sortedDb.length * 0.9)];
    dynamicRangeDb = Math.round(Math.max(0, p90 - p15) * 10) / 10;
  }

  const meanStrain =
    strainList.length > 0 ? strainList.reduce((a, b) => a + b, 0) / strainList.length : 0.25;
  const strainIndex = Math.round(Math.max(0, Math.min(100, (meanStrain / 0.85) * 100)));
  const chestWarmthRatio = Math.round(Math.max(0, Math.min(100, 100 - strainIndex * 0.65)));

  const totalSpeechSec = speechWindows.reduce((acc, w) => acc + (w.endSec - w.startSec), 0);
  const activeSpeechRatio =
    durationSec > 0 ? Math.round((totalSpeechSec / durationSec) * 100) / 100 : 0;

  const highBreaks = breakEvents.filter((b) => b.severity === 'high').length;
  const medBreaks = breakEvents.filter((b) => b.severity === 'medium').length;
  const constancyScore = Math.round(
    Math.max(
      0,
      Math.min(
        100,
        pitchStability * 0.72 +
          (100 - Math.min(80, highBreaks * 16 + medBreaks * 8)) * 0.28,
      ),
    ),
  );

  // Target pitch range alignment slight bonus/penalty in breath support / projection check
  const inRangeRatio =
    options?.targetPitchMinHz && options?.targetPitchMaxHz && rawPitchList.length > 0
      ? rawPitchList.filter(
          (hz) => hz >= options.targetPitchMinHz! && hz <= options.targetPitchMaxHz!,
        ).length / rawPitchList.length
      : 0.75;

  const breathSupportScore = Math.round(
    Math.max(
      0,
      Math.min(
        100,
        92 -
          endingDropCount * 14 -
          Math.max(0, strainIndex - 45) * 0.45 +
          (inRangeRatio - 0.5) * 10,
      ),
    ),
  );

  const micDistanceStatus: VocalAcousticDiagnostics['micDistanceStatus'] =
    clippingCount >= 2 || peakDb >= -1.2
      ? 'too_close_clipping'
      : peakDb < -28
        ? 'too_far_quiet'
        : 'optimal';

  const sortedBreaks = [...breakEvents]
    .sort((a, b) => a.startSec - b.startSec)
    .slice(0, 8);

  return {
    durationSec,
    avgPitchHz,
    minPitchHz,
    maxPitchHz,
    pitchRangeSemitones,
    pitchStability,
    constancyScore,
    avgDb,
    peakDb,
    dynamicRangeDb,
    breathSupportScore,
    strainIndex,
    chestWarmthRatio,
    activeSpeechRatio,
    phraseCount: speechWindows.length,
    pauseCount: Math.max(0, speechWindows.length - 1),
    endingDropCount,
    clippingCount,
    micDistanceStatus,
    breakEvents: sortedBreaks,
    timeline,
  };
}

/**
 * Compares the active take's raw vocal acoustics against the previous take to track
 * line-to-line / retry improvement in constancy, breath support, breaks, and range.
 */
export function compareVocalTakesDiagnostics(
  current: VocalAcousticDiagnostics,
  previous: VocalAcousticDiagnostics,
  scoreDelta = 0,
): TakeComparisonDelta {
  const constancyDelta = Math.round(current.constancyScore - previous.constancyScore);
  const stabilityDelta = Math.round(current.pitchStability - previous.pitchStability);
  const breakCountDelta = current.breakEvents.length - previous.breakEvents.length;
  const breathSupportDelta = Math.round(current.breathSupportScore - previous.breathSupportScore);
  const dynamicRangeDelta = Math.round((current.dynamicRangeDb - previous.dynamicRangeDb) * 10) / 10;

  let headline = 'Steady retry logged — compare constancy and breath metrics below.';
  if (constancyDelta >= 5 || breakCountDelta < 0) {
    headline = `Cleaner vocal constancy on this retry (${constancyDelta >= 0 ? `+${constancyDelta}` : constancyDelta}% constancy, ${Math.abs(breakCountDelta)} fewer break${Math.abs(breakCountDelta) === 1 ? '' : 's'}).`;
  } else if (constancyDelta <= -6 || breakCountDelta > 0) {
    headline = `More vocal tension/breaks slipped into this take (${constancyDelta}% constancy) — slow down and anchor breath before peaks.`;
  } else if (breathSupportDelta >= 6) {
    headline = `Stronger phrase-ending breath support (+${breathSupportDelta}% support) across your delivery.`;
  }

  return {
    scoreDelta: Math.round(scoreDelta),
    constancyDelta,
    stabilityDelta,
    breakCountDelta,
    breathSupportDelta,
    dynamicRangeDelta,
    headline,
  };
}

/**
 * Analyzes audio PCM samples to detect speech and mouth-activity windows (start, end, energy).
 */
export function detectLipActivityWindows(
  samples: Float32Array,
  sampleRate: number,
  windowSec = 0.06,
  minEnergy = 0.015,
): LipActivityWindow[] {
  if (samples.length === 0 || sampleRate <= 0) return [];
  const windowSize = Math.max(64, Math.floor(sampleRate * windowSec));
  const windows: LipActivityWindow[] = [];

  let inSpeech = false;
  let speechStartSec = 0;
  let maxRms = 0;

  for (let i = 0; i < samples.length; i += windowSize) {
    const end = Math.min(samples.length, i + windowSize);
    let sumSq = 0;
    for (let j = i; j < end; j++) {
      const s = samples[j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / (end - i));
    const timeSec = i / sampleRate;

    if (rms >= minEnergy) {
      if (!inSpeech) {
        inSpeech = true;
        speechStartSec = timeSec;
        maxRms = rms;
      } else {
        if (rms > maxRms) maxRms = rms;
      }
    } else {
      if (inSpeech) {
        const dur = timeSec - speechStartSec;
        if (dur >= 0.12) {
          windows.push({
            startSec: Math.round(speechStartSec * 100) / 100,
            endSec: Math.round(timeSec * 100) / 100,
            peakRms: Math.round(maxRms * 1000) / 1000,
          });
        }
        inSpeech = false;
      }
    }
  }

  if (inSpeech) {
    const totalSec = samples.length / sampleRate;
    if (totalSec - speechStartSec >= 0.12) {
      windows.push({
        startSec: Math.round(speechStartSec * 100) / 100,
        endSec: Math.round(totalSec * 100) / 100,
        peakRms: Math.round(maxRms * 1000) / 1000,
      });
    }
  }

  return windows;
}

/**
 * Evaluates actual overlap and millisecond alignment between target video lip/speech windows
 * and shifted/stretched user voiceover windows.
 */
export function computeLipAlignmentReport(
  videoWindows: LipActivityWindow[],
  voiceWindows: LipActivityWindow[],
  offsetMs: number,
  paceStretch = 1.0,
): LipAlignmentReport {
  const safePace = Math.max(0.7, Math.min(1.3, Number(paceStretch) || 1.0));
  const offsetSec = (Number(offsetMs) || 0) / 1000;
  const shiftedVoiceWindows: LipActivityWindow[] = voiceWindows.map((w) => ({
    startSec: Math.round((w.startSec / safePace + offsetSec) * 100) / 100,
    endSec: Math.round((w.endSec / safePace + offsetSec) * 100) / 100,
    peakRms: w.peakRms,
  }));

  if (videoWindows.length === 0 || shiftedVoiceWindows.length === 0) {
    return {
      offsetMs,
      recommendedPace: safePace,
      confidence: 0.5,
      overlapPct: 0,
      matchedCues: 0,
      totalTargetCues: videoWindows.length,
      avgDeltaMs: 0,
      shiftedVoiceWindows,
    };
  }

  let totalTargetDur = 0;
  let totalOverlapDur = 0;
  let matchedCues = 0;
  let deltaAccMs = 0;

  for (const vw of videoWindows) {
    const vDur = Math.max(0.01, vw.endSec - vw.startSec);
    totalTargetDur += vDur;
    let windowOverlap = 0;
    let bestStartDiffMs = Infinity;

    for (const aw of shiftedVoiceWindows) {
      const ovStart = Math.max(vw.startSec, aw.startSec);
      const ovEnd = Math.min(vw.endSec, aw.endSec);
      if (ovEnd > ovStart) {
        windowOverlap += ovEnd - ovStart;
      }
      const startDiffMs = Math.abs(vw.startSec - aw.startSec) * 1000;
      if (startDiffMs < bestStartDiffMs) {
        bestStartDiffMs = startDiffMs;
      }
    }

    totalOverlapDur += Math.min(vDur, windowOverlap);
    if (windowOverlap >= vDur * 0.25 || bestStartDiffMs <= 180) {
      matchedCues += 1;
    }
    if (Number.isFinite(bestStartDiffMs)) {
      deltaAccMs += bestStartDiffMs;
    }
  }

  const overlapPct =
    totalTargetDur > 0 ? Math.min(100, Math.round((totalOverlapDur / totalTargetDur) * 100)) : 0;
  const avgDeltaMs = Math.round(deltaAccMs / Math.max(1, videoWindows.length));
  const confidence = Math.max(
    0.45,
    Math.min(0.98, 0.45 + (overlapPct / 100) * 0.5 + (matchedCues / Math.max(1, videoWindows.length)) * 0.05),
  );

  return {
    offsetMs,
    recommendedPace: safePace,
    confidence: Math.round(confidence * 100) / 100,
    overlapPct,
    matchedCues,
    totalTargetCues: videoWindows.length,
    avgDeltaMs,
    shiftedVoiceWindows,
  };
}

/**
 * Computes optimal A/V Sync Offset (ms) and subtle pacing stretch (0.85x–1.15x)
 * to align voiceover dialogue with character lip-activity movement windows.
 */
export function computeOptimalLipAlignment(
  videoWindows: LipActivityWindow[],
  voiceWindows: LipActivityWindow[],
): {offsetMs: number; recommendedPace: number; confidence: number; overlapPct: number} {
  if (videoWindows.length === 0 || voiceWindows.length === 0) {
    return {offsetMs: 0, recommendedPace: 1.0, confidence: 0.5, overlapPct: 0};
  }

  const vFirst = videoWindows[0].startSec;
  const aFirst = voiceWindows[0].startSec;

  // Compare total active speaking duration to determine subtle OLA pacing fit
  const vTotalDur = videoWindows.reduce((acc, w) => acc + (w.endSec - w.startSec), 0);
  const aTotalDur = voiceWindows.reduce((acc, w) => acc + (w.endSec - w.startSec), 0);

  let pace = 1.0;
  if (vTotalDur > 0.2 && aTotalDur > 0.2) {
    const rawRatio = aTotalDur / vTotalDur;
    pace = Math.max(0.85, Math.min(1.15, Math.round(rawRatio * 100) / 100));
  }

  const scaledFirst = aFirst / pace;
  const initialOffsetMs = Math.round((vFirst - scaledFirst) * 1000);
  const clampedOffset = Math.max(-1500, Math.min(1500, initialOffsetMs));
  const report = computeLipAlignmentReport(videoWindows, voiceWindows, clampedOffset, pace);

  return {
    offsetMs: clampedOffset,
    recommendedPace: pace,
    confidence: Math.max(report.confidence, Math.min(0.96, 0.72 + Math.min(videoWindows.length, voiceWindows.length) * 0.05)),
    overlapPct: report.overlapPct,
  };
}

export interface AudioAudibilityInspection {
  durationSec: number;
  peakAmp: number;
  peakDb: number;
  rmsDb: number;
  isTooShort: boolean;
  isSilent: boolean;
  isUsable: boolean;
}

/**
 * Inspects decoded PCM samples so dead-silent mics, empty blobs, or sub-350ms clicks
 * never produce fabricated pitch or voice quality metrics.
 */
export function inspectAudioBufferAudibility(
  samples: Float32Array,
  sampleRate: number,
): AudioAudibilityInspection {
  const safeRate = Math.max(1, sampleRate || 44100);
  const durationSec = samples.length / safeRate;
  let peakAmp = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const val = samples[i];
    const abs = val < 0 ? -val : val;
    if (abs > peakAmp) peakAmp = abs;
    sumSq += val * val;
  }
  const rms = samples.length > 0 ? Math.sqrt(sumSq / samples.length) : 0;
  const peakDb = peakAmp > 0 ? Math.max(-60, Math.round(20 * Math.log10(peakAmp) * 10) / 10) : -60;
  const rmsDb = rms > 0 ? Math.max(-60, Math.round(20 * Math.log10(rms) * 10) / 10) : -60;
  const isTooShort = durationSec < 0.35;
  const isSilent = peakAmp < 0.002 || rmsDb <= -54;
  return {
    durationSec: Math.round(durationSec * 100) / 100,
    peakAmp: Math.round(peakAmp * 10000) / 10000,
    peakDb,
    rmsDb,
    isTooShort,
    isSilent,
    isUsable: !isTooShort && !isSilent,
  };
}

export type StudioErrorCode =
  | 'mic_denied'
  | 'mic_not_found'
  | 'mic_busy'
  | 'mic_unavailable'
  | 'silent_audio'
  | 'short_audio'
  | 'decode_failed'
  | 'file_too_large'
  | 'missing_ai_key';

export function formatLocalizedStudioError(
  code: StudioErrorCode,
  uiLanguage = 'English',
  detail?: string,
): string {
  const lang = (uiLanguage || 'English').trim().toLowerCase();
  const isHinglish = lang.includes('hinglish');
  const isHindi = !isHinglish && lang.includes('hindi');

  if (isHindi) {
    switch (code) {
      case 'mic_denied':
        return 'माइक्रोफ़ोन अनुमति अस्वीकार की गई। ब्राउज़र/ऐप सेटिंग्स में Microphone अनुमति चालू करें या नीचे से ऑडियो फ़ाइल इम्पोर्ट करें।';
      case 'mic_not_found':
        return 'कोई सक्रिय माइक्रोफ़ोन नहीं मिला। हेडसेट/माइक कनेक्ट करें या नीचे से ऑडियो फ़ाइल इम्पोर्ट करें।';
      case 'mic_busy':
        return 'माइक्रोफ़ोन किसी दूसरे ऐप में व्यस्त है। उसे बंद करके फिर रिकॉर्ड करें।';
      case 'mic_unavailable':
        return 'इस ब्राउज़र में लाइव माइक्रोफ़ोन रिकॉर्डिंग उपलब्ध नहीं है। कृपया ऑडियो फ़ाइल अपलोड करें।';
      case 'silent_audio':
        return 'इस ऑडियो में आवाज़ नहीं मिली (केवल सन्नाटा रिकॉर्ड हुआ)। माइक के पास साफ़ बोलें और दोबारा कोशिश करें।';
      case 'short_audio':
        return 'रिकॉर्डिंग बहुत छोटी है (कम से कम 0.4 सेकंड तक बोलें)।';
      case 'decode_failed':
        return detail
          ? `ऑडियो फ़ाइल डिकोड नहीं हो सकी: ${detail}`
          : 'यह ऑडियो फ़ाइल डिकोड नहीं हो सकी। कृपया मान्य .WAV, .MP3 या .WebM फ़ाइल चुनें।';
      case 'file_too_large':
        return 'ऑडियो फ़ाइल 60 MB सीमा से बड़ी है। कृपया छोटी क्लिप चुनें।';
      case 'missing_ai_key':
        return 'AI सुविधा के लिए Settings में Gemini / AI API Key जोड़ें।';
    }
  }

  if (isHinglish) {
    switch (code) {
      case 'mic_denied':
        return 'Mic permission deny ho gayi hai. Browser ya app Settings mein Microphone Allow karein, ya neeche se audio file import karein.';
      case 'mic_not_found':
        return 'Koi active mic nahi mila. Headset/mic connect karein ya neeche se audio recording import karein.';
      case 'mic_busy':
        return 'Mic kisi aur app mein use ho raha hai. Doosre recording apps band karke phir Record dabaye.';
      case 'mic_unavailable':
        return 'Is browser mein live mic recording available nahi hai. Kripya audio file upload karein.';
      case 'silent_audio':
        return 'Audio mein koi aawaz capture nahi hui (bilkul silence detected). Mic check karke clear bolein aur retry karein.';
      case 'short_audio':
        return 'Recording bahut chhoti hai — kam se kam 0.4 seconds tak clear dialogue bolein.';
      case 'decode_failed':
        return detail
          ? `Audio file decode nahi ho saki: ${detail}`
          : 'Yeh audio file decode nahi ho payi. Valid .WAV, .MP3, ya .WebM file try karein.';
      case 'file_too_large':
        return 'Audio file 60 MB limit se badi hai. Chhoti clip trim ya convert karke upload karein.';
      case 'missing_ai_key':
        return 'AI tools use karne ke liye Settings mein apni Gemini / AI API key connect karein.';
    }
  }

  switch (code) {
    case 'mic_denied':
      return 'Microphone permission denied. Enable Microphone in Settings > Permissions > Allow, or import an existing audio file below.';
    case 'mic_not_found':
      return 'No active microphone device detected. Plug in a headset/mic or import an audio recording file below.';
    case 'mic_busy':
      return 'Microphone is busy in another app. Close other recording apps and tap Record again.';
    case 'mic_unavailable':
      return 'Live microphone capture is unavailable in this browser context. Please import an audio file instead.';
    case 'silent_audio':
      return 'No audible voice signal detected (pure silence). Check your microphone input and record spoken dialogue.';
    case 'short_audio':
      return 'Audio clip is too short (< 0.4s). Record or import at least half a second of clear speech.';
    case 'decode_failed':
      return detail
        ? `Could not decode audio file: ${detail}`
        : 'Unsupported or corrupted audio file. Try a valid .WAV, .MP3, .M4A, or .WebM file.';
    case 'file_too_large':
      return 'Audio file exceeds the 60 MB safe decode limit. Please trim or convert to a smaller WAV/MP3.';
    case 'missing_ai_key':
      return 'Connect an AI API key in Settings (or configure GEMINI_API_KEY) to run AI tools.';
  }
}

export function classifyMicExceptionToStudioError(err: unknown): StudioErrorCode {
  const name = err instanceof DOMException ? err.name : '';
  const msg = (err instanceof Error ? err.message : '').toLowerCase();
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || msg.includes('denied')) {
    return 'mic_denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || msg.includes('not found')) {
    return 'mic_not_found';
  }
  if (name === 'NotReadableError') {
    return 'mic_busy';
  }
  if (msg.includes('unavailable')) {
    return 'mic_unavailable';
  }
  return 'mic_unavailable';
}

export function summarizeActiveFxDiff(fx: FxChainSettings): {
  isModified: boolean;
  tags: string[];
} {
  const tags: string[] = [];
  if (Math.abs(fx.pitchSemitones) >= 0.25) {
    tags.push(`${fx.pitchSemitones > 0 ? `+${fx.pitchSemitones}` : fx.pitchSemitones} st Pitch`);
  }
  if (Math.abs(fx.paceRate - 1) >= 0.02) {
    tags.push(`${fx.paceRate.toFixed(2)}x Pace`);
  }
  if (Math.abs(fx.formantTilt) >= 1) {
    tags.push(`Formant ${fx.formantTilt > 0 ? `+${fx.formantTilt}` : fx.formantTilt}`);
  }
  if (fx.eqBassDb !== 0) {
    tags.push(`Bass ${fx.eqBassDb > 0 ? `+${fx.eqBassDb}` : fx.eqBassDb}dB`);
  }
  if (fx.eqClarityDb !== 0) {
    tags.push(`Clarity ${fx.eqClarityDb > 0 ? `+${fx.eqClarityDb}` : fx.eqClarityDb}dB`);
  }
  if (fx.reverbMix > 0) {
    tags.push(`Rev ${fx.reverbMix}%`);
  }
  if (fx.compressorAmount > 0) {
    tags.push(`Comp ${fx.compressorAmount}%`);
  }
  if (fx.noiseGateThresholdDb > -58) {
    tags.push(`Gate ${fx.noiseGateThresholdDb}dB`);
  }
  if (fx.roboticModHz && fx.roboticModHz > 0) {
    tags.push(`Mod ${fx.roboticModHz}Hz`);
  }
  return {
    isModified: tags.length > 0,
    tags,
  };
}

export interface ComputedTakeTelemetry {
  avgPitchHz: number;
  pitchStability: number;
  peakDb: number;
  pitchSamples: number[];
  dbSamples: number[];
  breakFlags: boolean[];
  previewWaveform: Float32Array;
  diagnostics: VocalAcousticDiagnostics;
}

/**
 * Computes full pitch, dB energy, break markers, waveform preview, and vocal diagnostics
 * from an AudioBuffer-like mono channel source so any selected/played take populates
 * the studio telemetry monitor and coach panels consistently.
 */
export function computeStudioTakeTelemetryFromChannel(
  channel: Float32Array,
  sampleRate: number,
  fallbackPitchHz: number,
  targetPitchMinHz?: number,
  targetPitchMaxHz?: number,
): ComputedTakeTelemetry {
  const diagnostics = analyzeVocalPerformanceFrames(channel, sampleRate, {
    targetPitchMinHz,
    targetPitchMaxHz,
  });

  const windowSize = 2048;
  const step = Math.max(windowSize, Math.floor(channel.length / 48));
  const pitchSamples: number[] = [];
  const dbSamples: number[] = [];
  const breakFlags: boolean[] = [];

  for (let offset = 0; offset + windowSize <= channel.length; offset += step) {
    const tSec = offset / sampleRate;
    const frame = channel.subarray(offset, offset + windowSize);
    const db = computeRmsDb(frame);
    dbSamples.push(db);
    const pitch = detectPitchAutocorrelation(frame, sampleRate);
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
  const peakDb =
    diagnostics.peakDb > -60
      ? diagnostics.peakDb
      : dbSamples.length > 0
        ? Math.max(...dbSamples)
        : -18;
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

/**
 * Ensures studio error banners never expose raw backend/DOM stack traces,
 * status codes, JSON blobs, or technical jargon to end users.
 */
export function sanitizeUserFacingStudioError(
  err: unknown,
  fallbackMessage: string,
  uiLanguage = 'English',
): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallbackMessage;

  const lower = trimmed.toLowerCase();
  const isHindi =
    !uiLanguage.toLowerCase().includes('hinglish') &&
    uiLanguage.toLowerCase().includes('hindi');
  const isHinglish = uiLanguage.toLowerCase().includes('hinglish');

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout') ||
    lower.includes('econn')
  ) {
    if (isHindi) return 'कनेक्शन में अस्थायी समस्या है। कृपया इंटरनेट जाँचकर फिर से प्रयास करें।';
    if (isHinglish) return 'Connection mein temporary dikkat hai. Internet check karke dubara try karein.';
    return 'Connection hiccup. Please check your internet and try again.';
  }

  if (
    lower.includes('api key') ||
    lower.includes('byok') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  ) {
    // Keep already-humanized AI key/quota messages if free of raw status/backend words
    if (
      !/(\b(4\d\d|5\d\d)\b|supabase|oauth|jwt|database|domexception|stack|typeerror|syntaxerror|\{)/i.test(
        trimmed,
      )
    ) {
      return trimmed;
    }
    if (isHindi) return 'AI सेवा अभी उपलब्ध नहीं है। कृपया अपनी API कुंजी या सीमा जाँचें और फिर प्रयास करें।';
    if (isHinglish) return 'AI service abhi available nahi hai. Settings mein apni key check karke retry karein.';
    return 'AI service is temporarily unavailable. Check your key in Settings or try again shortly.';
  }

  // Reject any raw technical, stack-trace, DOM, JSON, status-code, or backend terms
  const hasTechnicalLeak =
    /(domexception|encodingerror|notreadableerror|notsupportederror|typeerror|referenceerror|syntaxerror|failed to execute|unexpected token|status\s*\d{3}|\b(400|401|403|404|429|500|502|503|504)\b|supabase|oauth|jwt|postgres|database|sql|stack|at\s+\w+\s+\(|\{|\})/i.test(
      trimmed,
    );

  if (hasTechnicalLeak || trimmed.length > 200) {
    return fallbackMessage;
  }

  return trimmed;
}

export interface VoiceoverScheduleTiming {
  shouldPlay: boolean;
  startDelaySec: number;
  offsetIntoAudioSec: number;
}

/**
 * Computes exact WebAudio start delay and buffer seek offset for a paired voiceover take
 * relative to the video player's current playhead and A/V sync offset.
 */
export function computeVoiceoverScheduleTiming(
  playheadSec: number,
  syncOffsetMs: number,
  bufferDurationSec: number,
): VoiceoverScheduleTiming {
  const safePlayhead = Number.isFinite(playheadSec) && playheadSec > 0 ? playheadSec : 0;
  const safeOffsetSec = Number.isFinite(syncOffsetMs) ? syncOffsetMs / 1000 : 0;
  const safeDuration = Number.isFinite(bufferDurationSec) && bufferDurationSec > 0 ? bufferDurationSec : 0;
  if (safeDuration <= 0.03) {
    return {shouldPlay: false, startDelaySec: 0, offsetIntoAudioSec: 0};
  }

  const relativeDelaySec = safeOffsetSec - safePlayhead;
  if (relativeDelaySec >= 0) {
    return {
      shouldPlay: true,
      startDelaySec: relativeDelaySec,
      offsetIntoAudioSec: 0,
    };
  }

  const offsetIntoAudioSec = Math.abs(relativeDelaySec);
  if (offsetIntoAudioSec >= safeDuration - 0.03) {
    return {
      shouldPlay: false,
      startDelaySec: 0,
      offsetIntoAudioSec,
    };
  }

  return {
    shouldPlay: true,
    startDelaySec: 0,
    offsetIntoAudioSec,
  };
}

export interface VideoPreviewMixState {
  muteVideoElement: boolean;
  nativeVideoVolume: number;
  useWebAudioBacking: boolean;
}

export function resolveVideoPreviewMixState(input: {
  voiceTrackMode: 'layer' | 'replace';
  hasVoiceover: boolean;
  hasSeparatedStems: boolean;
  backgroundMusicMuted: boolean;
  backgroundMusicVolume: number;
  originalVocalsMuted?: boolean;
  originalVocalsVolume?: number;
  isExporting: boolean;
}): VideoPreviewMixState {
  if (input.isExporting) {
    return {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: false};
  }
  if (input.voiceTrackMode === 'replace' && input.hasVoiceover) {
    return {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: false};
  }
  if (input.hasSeparatedStems) {
    return {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: true};
  }
  if (input.backgroundMusicMuted && (input.originalVocalsMuted ?? false)) {
    return {muteVideoElement: true, nativeVideoVolume: 0, useWebAudioBacking: false};
  }
  const scaled = Math.max(
    0,
    Math.min(1, (input.backgroundMusicMuted ? 0 : input.backgroundMusicVolume) / 100),
  );
  return {
    muteVideoElement: scaled <= 0.001,
    nativeVideoVolume: scaled,
    useWebAudioBacking: false,
  };
}

export interface MicTrackLike {
  enabled?: boolean;
  muted?: boolean;
  readyState?: string;
  label?: string;
}

export interface MicStreamTrackDiagnostic {
  hasActiveAudioTrack: boolean;
  trackCount: number;
  enabled: boolean;
  muted: boolean;
  readyState: string;
  deviceLabel: string;
  issueCode?: 'mic_not_found' | 'mic_unavailable';
}

/**
 * Verifies a captured MediaStream has at least one live, enabled audio track,
 * ensures enabled = true if paused/disabled, and resolves a clean device name.
 */
export function inspectAndNormalizeMicStream(
  stream: {getAudioTracks?: () => MicTrackLike[]} | null | undefined,
  enumeratedLabel?: string,
): MicStreamTrackDiagnostic {
  const tracks = stream?.getAudioTracks ? stream.getAudioTracks() : [];
  if (!tracks || tracks.length === 0) {
    return {
      hasActiveAudioTrack: false,
      trackCount: 0,
      enabled: false,
      muted: true,
      readyState: 'ended',
      deviceLabel: (enumeratedLabel || '').trim() || 'Default Microphone',
      issueCode: 'mic_not_found',
    };
  }

  const primary = tracks.find((tr) => tr.readyState === 'live') || tracks[0];
  if (primary.enabled === false) {
    try {
      primary.enabled = true;
    } catch {
      // ignore readonly mocks
    }
  }
  const enabled = primary.enabled !== false;
  const muted = Boolean(primary.muted);
  const readyState = primary.readyState || 'live';
  const rawLabel = (primary.label || enumeratedLabel || '').trim();
  const deviceLabel = rawLabel || 'Default Microphone';
  const hasActiveAudioTrack = tracks.length > 0 && enabled && readyState === 'live';

  return {
    hasActiveAudioTrack,
    trackCount: tracks.length,
    enabled,
    muted,
    readyState,
    deviceLabel,
    issueCode: hasActiveAudioTrack ? undefined : 'mic_unavailable',
  };
}

/**
 * Selects the best supported MediaRecorder audio MIME type or returns undefined
 * so the browser can fall back cleanly to its default audio container.
 */
export function pickSupportedRecordingMimeType(
  isSupported?: (mime: string) => boolean,
): string | undefined {
  const check =
    isSupported ||
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (check(mime)) return mime;
    } catch {
      // try next
    }
  }
  return undefined;
}

export function computeMicInputMeterPercent(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.round(Math.max(0, Math.min(100, ((db + 60) / 56) * 100)));
}

export function hasAudibleMicInputSignal(db: number, peakAbs = 0): boolean {
  return (Number.isFinite(db) && db > -50) || peakAbs >= 0.004;
}

export function prepareAudioElementForPlayback(audio: {
  muted?: boolean;
  volume?: number;
  preload?: string;
}): void {
  audio.muted = false;
  audio.volume = 1;
  if ('preload' in audio || audio.preload !== undefined) {
    audio.preload = 'auto';
  }
}


