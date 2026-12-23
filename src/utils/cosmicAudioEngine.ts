export type CosmicAudioSignature =
  | 'observatory'
  | 'singularity'
  | 'nova'
  | 'nebula'
  | 'gates'
  | 'rift'
  | 'constellation'
  | 'astrolabe';

export type CosmicActionTone = 'ice' | 'amber' | 'cyan' | 'emerald' | 'crimson' | 'violet';

export type CosmicProcessTheme =
  | 'planet_coalesce'
  | 'star_ignite'
  | 'harmonic_stems'
  | 'warp_render';

const MUTE_STORAGE_KEY = 'voiceforge_cosmic_audio_muted';

class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted: boolean;
  private unlocked = false;
  private micRecordingActive = false;
  private activeBedStopper: ((immediate?: boolean) => void) | null = null;
  private transitionBusGain: GainNode | null = null;
  private busDisconnectTimer: number | null = null;
  private lastActionCueTs = 0;
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    // Default UI sound effects are OFF (saves AudioContext memory & CPU on 2GB RAM Android devices).
    // Sound only turns on if the user explicitly unmutes it via the Header toggle.
    let initialMuted = true;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(MUTE_STORAGE_KEY);
        if (stored === '0') {
          initialMuted = false;
        }
      }
    } catch {
      initialMuted = true;
    }
    this.muted = initialMuted;
  }

  public installUnlockListeners(): () => void {
    if (typeof window === 'undefined') return () => {};
    const onGesture = () => {
      this.unlockFromGesture();
    };
    window.addEventListener('pointerdown', onGesture, {passive: true});
    window.addEventListener('keydown', onGesture, {passive: true});
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }

  public unlockFromGesture(): void {
    this.unlocked = true;
    if (this.muted || this.micRecordingActive) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? '1' : '0');
      }
    } catch {
      // Ignore storage failures
    }
    if (nextMuted) {
      this.stopTransitionCue(true);
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(nextMuted ? 0 : 0.32, now, 0.03);
    }
    this.listeners.forEach((cb) => cb(this.muted));
  }

  public toggleMuted(): boolean {
    this.unlockFromGesture();
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playActionCue('amber');
    }
    return this.muted;
  }

  public subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setMicRecordingActive(active: boolean): void {
    this.micRecordingActive = active;
    if (active) {
      this.stopTransitionCue(true);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.unlocked) return null;
    if (this.muted || this.micRecordingActive) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.32;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    peakGain: number,
    q = 1.6,
  ): void {
    const sampleCount = Math.max(128, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      startTime + durationSec,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.04, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    attackSec = 0.02,
    pan = 0,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(25, freqEnd),
        startTime + durationSec,
      );
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      osc.connect(gain);
      gain.connect(dest);
    }

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.03);
  }

  /**
   * High-contrast instrumental click/hover SFX synced to 2D/3D UI interactions (~140ms-200ms).
   */
  public playActionCue(tone: CosmicActionTone = 'ice'): void {
    const nowMs = performance.now();
    if (nowMs - this.lastActionCueTs < 65) return;
    this.lastActionCueTs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const baseFreq =
      tone === 'amber'
        ? 587.33
        : tone === 'cyan'
          ? 783.99
          : tone === 'emerald'
            ? 659.25
            : tone === 'crimson'
              ? 493.88
              : tone === 'violet'
                ? 739.99
                : 523.25;

    // Punchy plasma transient + crisp crystalline overtone
    this.playTone(ctx, this.masterGain, 'triangle', baseFreq * 0.5, baseFreq * 0.25, t, 0.09, 0.14, 0.004);
    this.playTone(ctx, this.masterGain, 'sine', baseFreq, baseFreq * 1.25, t, 0.15, 0.12, 0.006);
    this.createNoiseBurst(ctx, this.masterGain, t, 0.07, 'bandpass', 2800, 1400, 0.06, 2.2);
  }

  private stopTransitionBus(immediate = false): void {
    if (this.busDisconnectTimer !== null) {
      window.clearTimeout(this.busDisconnectTimer);
      this.busDisconnectTimer = null;
    }
    if (!this.transitionBusGain || !this.ctx) {
      this.transitionBusGain = null;
      return;
    }
    const bus = this.transitionBusGain;
    this.transitionBusGain = null;
    try {
      const now = this.ctx.currentTime;
      const fade = immediate ? 0.04 : 0.25;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      this.busDisconnectTimer = window.setTimeout(() => {
        this.busDisconnectTimer = null;
        try {
          bus.disconnect();
        } catch {
          // ignore already disconnected
        }
      }, Math.ceil((fade + 0.08) * 1000));
    } catch {
      // ignore teardown errors
    }
  }

  /**
   * Time-bound instrumental musical sting & cosmic SFX synced to 4.0s Black Hole transition.
   */
  public playTransitionCue(signature: CosmicAudioSignature): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.stopTransitionBus(true);

    const bus = ctx.createGain();
    const t = ctx.currentTime;
    bus.gain.setValueAtTime(1.0, t);
    bus.connect(this.masterGain);
    this.transitionBusGain = bus;

    // Time-bound 4.0s cosmic instrumental soundscape
    this.startProcessBed('star_ignite', 4.0);

    switch (signature) {
      case 'singularity': {
        this.playTone(ctx, bus, 'sine', 165, 42, t, 3.4, 0.28, 0.08);
        this.createNoiseBurst(ctx, bus, t, 3.8, 'bandpass', 2400, 200, 0.14, 2.2);
        this.playTone(ctx, bus, 'triangle', 220, 220, t + 0.45, 3.3, 0.12, 0.15, -0.35);
        this.playTone(ctx, bus, 'sine', 329.63, 329.63, t + 0.75, 3.05, 0.11, 0.14, 0.35);
        this.playTone(ctx, bus, 'sine', 659.25, 659.25, t + 1.45, 2.4, 0.09, 0.12);
        break;
      }
      case 'gates': {
        this.createNoiseBurst(ctx, bus, t, 3.6, 'lowpass', 320, 1600, 0.15, 1.4);
        this.playTone(ctx, bus, 'sawtooth', 73.42, 73.42, t, 3.7, 0.1, 0.18, -0.4);
        this.playTone(ctx, bus, 'triangle', 146.83, 146.83, t + 0.35, 3.45, 0.13, 0.15, 0.4);
        this.playTone(ctx, bus, 'sine', 440, 587.33, t + 1.0, 2.85, 0.11, 0.12);
        break;
      }
      case 'rift': {
        this.createNoiseBurst(ctx, bus, t, 1.2, 'highpass', 4200, 800, 0.18, 1.8);
        this.playTone(ctx, bus, 'sawtooth', 1200, 160, t, 0.9, 0.13, 0.015);
        this.playTone(ctx, bus, 'sine', 130, 36, t + 0.25, 3.5, 0.26, 0.03);
        this.playTone(ctx, bus, 'triangle', 293.66, 293.66, t + 0.5, 3.3, 0.11, 0.08, -0.3);
        this.playTone(ctx, bus, 'triangle', 440, 440, t + 0.8, 3.0, 0.1, 0.08, 0.3);
        this.playTone(ctx, bus, 'sine', 587.33, 587.33, t + 1.2, 2.65, 0.09, 0.1);
        break;
      }
      case 'nova': {
        this.createNoiseBurst(ctx, bus, t, 3.5, 'bandpass', 600, 3600, 0.14, 1.6);
        this.playTone(ctx, bus, 'sine', 98, 44, t, 3.75, 0.22, 0.04);
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          this.playTone(ctx, bus, 'sine', freq, freq, t + 0.35 + i * 0.35, 2.6, 0.08, 0.06, (i - 1.5) * 0.25);
        });
        break;
      }
      case 'nebula': {
        this.createNoiseBurst(ctx, bus, t, 3.6, 'bandpass', 380, 2800, 0.13, 3.0);
        this.playTone(ctx, bus, 'sine', 261.63, 392.0, t, 3.5, 0.12, 0.08, -0.45);
        this.playTone(ctx, bus, 'triangle', 392.0, 523.25, t + 0.5, 3.3, 0.11, 0.1, 0.45);
        this.playTone(ctx, bus, 'sine', 783.99, 783.99, t + 1.1, 2.75, 0.09, 0.1);
        break;
      }
      case 'constellation': {
        [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
          this.playTone(ctx, bus, 'sine', freq, freq, t + i * 0.4, 2.6, 0.09, 0.06, (i - 1.5) * 0.2);
        });
        break;
      }
      case 'astrolabe': {
        this.createNoiseBurst(ctx, bus, t, 0.5, 'bandpass', 2200, 1200, 0.11, 2.5);
        this.playTone(ctx, bus, 'triangle', 329.63, 329.63, t + 0.2, 3.4, 0.1, 0.06);
        this.playTone(ctx, bus, 'sine', 493.88, 493.88, t + 0.6, 3.1, 0.09, 0.06);
        break;
      }
      case 'observatory':
      default: {
        this.createNoiseBurst(ctx, bus, t, 3.7, 'bandpass', 2600, 420, 0.14, 1.5);
        this.playTone(ctx, bus, 'sine', 196, 65.41, t, 3.7, 0.19, 0.06);
        this.playTone(ctx, bus, 'triangle', 261.63, 261.63, t + 0.6, 3.15, 0.11, 0.1, -0.3);
        this.playTone(ctx, bus, 'sine', 392.0, 392.0, t + 1.0, 2.8, 0.09, 0.1, 0.3);
        break;
      }
    }
  }

  public stopTransitionCue(immediate = false): void {
    this.stopTransitionBus(immediate);
    this.stopProcessBed(immediate);
  }

  /**
   * Starts a gentle time-bounded ambient pulse during processing simulations,
   * automatically fading out cleanly if it runs past maxDurationSec or when stopProcessBed() is called.
   */
  public startProcessBed(theme: CosmicProcessTheme, maxDurationSec = 14): void {
    this.stopProcessBed(true);
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const rootHz =
      theme === 'planet_coalesce'
        ? 146.83
        : theme === 'star_ignite'
          ? 164.81
          : theme === 'harmonic_stems'
            ? 196.0
            : 130.81;

    const bedGain = ctx.createGain();
    const t0 = ctx.currentTime;
    bedGain.gain.setValueAtTime(0.0001, t0);
    bedGain.gain.linearRampToValueAtTime(0.11, t0 + 0.25);
    bedGain.connect(this.masterGain);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(rootHz, t0);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(rootHz * 1.5, t0);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 2.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.035;
    lfo.connect(lfoGain);
    lfoGain.connect(bedGain.gain);

    oscA.connect(bedGain);
    oscB.connect(bedGain);

    oscA.start(t0);
    oscB.start(t0);
    lfo.start(t0);

    let stopped = false;
    const autoTimeout = window.setTimeout(() => {
      stopNow(false);
    }, maxDurationSec * 1000);

    const stopNow = (immediate = false) => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(autoTimeout);
      try {
        const now = ctx.currentTime;
        const fade = immediate ? 0.08 : 0.28;
        bedGain.gain.cancelScheduledValues(now);
        bedGain.gain.setValueAtTime(Math.max(0.0001, bedGain.gain.value), now);
        bedGain.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        oscA.stop(now + fade + 0.03);
        oscB.stop(now + fade + 0.03);
        lfo.stop(now + fade + 0.03);
      } catch {
        // Ignore stopped oscillator errors
      }
      if (this.activeBedStopper === stopNow) {
        this.activeBedStopper = null;
      }
    };

    this.activeBedStopper = stopNow;
  }

  public stopProcessBed(immediate = false): void {
    if (this.activeBedStopper) {
      this.activeBedStopper(immediate);
      this.activeBedStopper = null;
    }
  }

  /**
   * Time-bound triumphant completion ignite chord (~560ms) when a cosmic simulation locks & reveals output.
   */
  public playProcessIgniteCue(theme: CosmicProcessTheme): void {
    this.stopProcessBed(false);
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const freqs =
      theme === 'harmonic_stems'
        ? [392.0, 493.88, 587.33, 783.99]
        : [329.63, 440.0, 523.25, 659.25];

    this.playTone(ctx, this.masterGain, 'sine', 110, 48, t, 0.34, 0.24, 0.008);
    this.createNoiseBurst(ctx, this.masterGain, t, 0.22, 'highpass', 3000, 950, 0.12, 1.4);
    freqs.forEach((f, idx) => {
      this.playTone(ctx, this.masterGain!, 'triangle', f, f, t + idx * 0.035, 0.5, 0.08, 0.015, (idx - 1.5) * 0.22);
    });
  }
}

export const cosmicAudio = new CosmicAudioEngine();
