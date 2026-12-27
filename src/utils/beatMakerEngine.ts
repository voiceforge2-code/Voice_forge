import {encodeWavFromChannels} from './audioAnalysis';

export type BeatScaleKey = 'Am' | 'Cm' | 'Dm' | 'F';

export interface BeatPatternConfig {
  name: string;
  bpm: number;
  bars: number;
  scaleKey: BeatScaleKey;
  kick: boolean[];
  snare: boolean[];
  hihat: boolean[];
  bass: boolean[];
  padEnabled: boolean;
}

const SCALE_ROOT_HZ: Record<BeatScaleKey, number[]> = {
  Am: [110, 130.81, 146.83, 164.81, 196],
  Cm: [130.81, 155.56, 174.61, 196, 233.08],
  Dm: [146.83, 174.61, 196, 220, 261.63],
  F: [87.31, 110, 130.81, 146.83, 174.61],
};

export const SCENE_BEAT_PRESETS: Array<{id: string; label: string; config: BeatPatternConfig}> = [
  {
    id: 'lofi',
    label: 'Lo-Fi Chill',
    config: {
      name: 'Lo-Fi Chill Beat',
      bpm: 82,
      bars: 2,
      scaleKey: 'Am',
      kick: [true, false, false, false, false, true, false, false],
      snare: [false, false, true, false, false, false, true, false],
      hihat: [true, true, true, true, true, true, true, true],
      bass: [true, false, false, true, false, true, false, false],
      padEnabled: true,
    },
  },
  {
    id: 'action',
    label: 'Action Trailer',
    config: {
      name: 'Action Trailer Pulse',
      bpm: 132,
      bars: 2,
      scaleKey: 'Dm',
      kick: [true, false, true, false, true, false, true, true],
      snare: [false, false, true, false, false, false, true, false],
      hihat: [true, true, true, true, true, true, true, true],
      bass: [true, true, false, true, true, false, true, false],
      padEnabled: true,
    },
  },
  {
    id: 'anime',
    label: 'Anime Hype',
    config: {
      name: 'Anime Hype Groove',
      bpm: 142,
      bars: 2,
      scaleKey: 'Cm',
      kick: [true, false, false, true, true, false, true, false],
      snare: [false, false, true, false, false, false, true, true],
      hihat: [true, true, true, true, true, true, true, true],
      bass: [true, false, true, true, false, true, false, true],
      padEnabled: true,
    },
  },
  {
    id: 'horror',
    label: 'Horror Tension',
    config: {
      name: 'Dark Suspense Tension',
      bpm: 74,
      bars: 2,
      scaleKey: 'Cm',
      kick: [true, false, false, false, false, false, true, false],
      snare: [false, false, false, false, true, false, false, false],
      hihat: [false, true, false, false, false, true, false, true],
      bass: [true, false, false, false, true, false, false, false],
      padEnabled: true,
    },
  },
];

export function suggestBeatPatternFromPrompt(prompt: string): BeatPatternConfig {
  const q = prompt.toLowerCase();
  if (/horror|scary|dark|ghost|thriller|suspense|tension/.test(q)) {
    return {...SCENE_BEAT_PRESETS[3].config, name: `AI Scene: ${prompt.trim().slice(0, 28) || 'Suspense'}`};
  }
  if (/anime|hype|fight|battle|fast|cyber|chase/.test(q)) {
    return {...SCENE_BEAT_PRESETS[2].config, name: `AI Scene: ${prompt.trim().slice(0, 28) || 'Hype'}`};
  }
  if (/action|trailer|epic|hero|boss|dramatic/.test(q)) {
    return {...SCENE_BEAT_PRESETS[1].config, name: `AI Scene: ${prompt.trim().slice(0, 28) || 'Action'}`};
  }
  return {...SCENE_BEAT_PRESETS[0].config, name: `AI Scene: ${prompt.trim().slice(0, 28) || 'Chill BGM'}`};
}

function scheduleKick(ctx: BaseAudioContext, dest: AudioNode, t: number): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  g.gain.setValueAtTime(0.85, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.24);
}

function scheduleSnare(ctx: BaseAudioContext, dest: AudioNode, t: number): void {
  const len = Math.floor(ctx.sampleRate * 0.14);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.45, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  src.start(t);
}

function scheduleHiHat(ctx: BaseAudioContext, dest: AudioNode, t: number): void {
  const len = Math.floor(ctx.sampleRate * 0.05);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 5500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.18, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  src.connect(hp);
  hp.connect(g);
  g.connect(dest);
  src.start(t);
}

function scheduleBassNote(ctx: BaseAudioContext, dest: AudioNode, t: number, freq: number, dur: number): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, t);
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(420, t);
  g.gain.setValueAtTime(0.28, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(lp);
  lp.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function scheduleBeatIntoContext(ctx: BaseAudioContext, cfg: BeatPatternConfig, startTime: number): number {
  const safeBpm = Math.max(60, Math.min(180, cfg.bpm || 100));
  const safeBars = Math.max(1, Math.min(4, cfg.bars || 2));
  const stepDur = 60 / safeBpm / 2; // eighth-note steps (8 per bar)
  const totalSteps = safeBars * 8;
  const notes = SCALE_ROOT_HZ[cfg.scaleKey] || SCALE_ROOT_HZ.Am;

  const master = ctx.createGain();
  master.gain.value = 0.65;
  master.connect(ctx.destination);

  if (cfg.padEnabled) {
    const padDur = totalSteps * stepDur;
    [notes[0] * 2, notes[2] * 2, notes[4] * 2].forEach((f) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, startTime);
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(0.07, startTime + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + padDur);
      osc.connect(g);
      g.connect(master);
      osc.start(startTime);
      osc.stop(startTime + padDur + 0.03);
    });
  }

  for (let s = 0; s < totalSteps; s++) {
    const idx = s % 8;
    const t = startTime + s * stepDur;
    if (cfg.kick[idx]) scheduleKick(ctx, master, t);
    if (cfg.snare[idx]) scheduleSnare(ctx, master, t);
    if (cfg.hihat[idx]) scheduleHiHat(ctx, master, t);
    if (cfg.bass[idx]) scheduleBassNote(ctx, master, t, notes[idx % notes.length], stepDur * 0.9);
  }

  return totalSteps * stepDur;
}

export async function renderBeatPatternToWavBlob(cfg: BeatPatternConfig): Promise<{blob: Blob; durationSec: number}> {
  const sampleRate = 44100;
  const safeBpm = Math.max(60, Math.min(180, cfg.bpm || 100));
  const safeBars = Math.max(1, Math.min(4, cfg.bars || 2));
  const durationSec = safeBars * 8 * (60 / safeBpm / 2) + 0.15;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as {webkitOfflineAudioContext?: typeof OfflineAudioContext}).webkitOfflineAudioContext;
  const ctx = new OfflineCtx(1, Math.ceil(sampleRate * durationSec), sampleRate);
  scheduleBeatIntoContext(ctx, cfg, 0);
  const rendered = await ctx.startRendering();
  const wavBytes = encodeWavFromChannels([rendered.getChannelData(0)], sampleRate);
  return {
    blob: new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'}),
    durationSec: Number(durationSec.toFixed(1)),
  };
}

export function playBeatPatternPreview(cfg: BeatPatternConfig, onEnded?: () => void): {stop: () => void} {
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return {stop: () => {}};
  const ctx = new AudioCtx();
  const dur = scheduleBeatIntoContext(ctx, cfg, ctx.currentTime);
  const timer = window.setTimeout(() => {
    void ctx.close().catch(() => {});
    onEnded?.();
  }, Math.ceil((dur + 0.2) * 1000));
  return {
    stop: () => {
      window.clearTimeout(timer);
      void ctx.close().catch(() => {});
    },
  };
}
