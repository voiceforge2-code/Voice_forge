import React, {useCallback, useEffect, useRef, useState} from 'react';
import {cosmicAudio} from '../utils/cosmicAudioEngine';

export type CosmicSimTheme = 'planet_coalesce' | 'star_ignite' | 'harmonic_stems' | 'warp_render';
export type CosmicSimPhase = 'idle' | 'forming' | 'igniting' | 'revealing' | 'settled';

/**
 * Coordinates the 3-stage cosmic simulation lifecycle:
 * Stage A ('forming'): live 60fps Canvas astronomical formation while busy.
 * Stage B ('igniting'): high-impact completion shockwave (~480ms).
 * Stage C ('revealing'): clean settled reveal without filter flash.
 */
export function useCosmicSimulation(isBusy: boolean, hasResult: boolean, hasError = false) {
  const [phase, setPhase] = useState<CosmicSimPhase>(hasResult ? 'settled' : 'idle');
  const prevBusyRef = useRef(isBusy);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const runRevealSequence = useCallback(() => {
    clearTimers();
    setPhase('igniting');
    const t1 = window.setTimeout(() => {
      setPhase('revealing');
    }, 460);
    const t2 = window.setTimeout(() => {
      setPhase('settled');
    }, 1020);
    timersRef.current.push(t1, t2);
  }, [clearTimers]);

  useEffect(() => {
    if (isBusy) {
      clearTimers();
      setPhase('forming');
    } else if (prevBusyRef.current && !isBusy) {
      if (hasError) {
        clearTimers();
        setPhase(hasResult ? 'settled' : 'idle');
      } else {
        runRevealSequence();
      }
    }
    prevBusyRef.current = isBusy;
  }, [isBusy, hasError, hasResult, clearTimers, runRevealSequence]);

  const triggerPulse = useCallback(() => {
    runRevealSequence();
  }, [runRevealSequence]);

  const revealClass = '';
  return {phase, triggerPulse, revealClass};
}

interface CosmicProcessSimulationProps {
  active: boolean;
  phase?: CosmicSimPhase;
  theme: CosmicSimTheme;
  label: string;
  sublabel?: string;
  progressPct?: number;
  compact?: boolean;
  className?: string;
}

interface OrbitalParticle {
  angle: number;
  dist: number;
  speed: number;
  size: number;
  hue: 'amber' | 'ice' | 'cyan' | 'emerald';
  layer: number;
}

const THEME_ACCENTS: Record<CosmicSimTheme, {core: string; ring: string; rim: string}> = {
  planet_coalesce: {core: '245, 158, 11', ring: '125, 211, 252', rim: 'border-amber-400/35'},
  star_ignite: {core: '251, 191, 36', ring: '56, 189, 248', rim: 'border-amber-300/40'},
  harmonic_stems: {core: '34, 211, 238', ring: '52, 211, 153', rim: 'border-cyan-400/35'},
  warp_render: {core: '56, 189, 248', ring: '245, 158, 11', rim: 'border-sky-400/35'},
};

export const CosmicProcessSimulation: React.FC<CosmicProcessSimulationProps> = React.memo(
  ({active, phase = active ? 'forming' : 'idle', theme, label, sublabel, progressPct, compact = false, className = ''}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const isVisible = active || phase === 'forming' || phase === 'igniting';
    const ignitingRef = useRef(phase === 'igniting');
    const progressRef = useRef(progressPct);

    useEffect(() => {
      ignitingRef.current = phase === 'igniting';
      progressRef.current = progressPct;
    }, [phase, progressPct]);

    useEffect(() => {
      if (phase === 'forming') {
        cosmicAudio.startProcessBed(theme);
      } else if (phase === 'igniting') {
        cosmicAudio.playProcessIgniteCue(theme);
      } else {
        cosmicAudio.stopProcessBed(false);
      }
      return () => {
        cosmicAudio.stopProcessBed(true);
      };
    }, [phase, theme]);

    useEffect(() => {
      if (!isVisible || typeof window === 'undefined') return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const size = compact ? 74 : 96;
      canvas.width = Math.floor(size * dpr);
      canvas.height = Math.floor(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = size / 2;
      const cy = size / 2;
      const maxR = size * 0.42;
      const hues: OrbitalParticle['hue'][] = ['amber', 'ice', 'cyan', 'emerald'];
      const particles: OrbitalParticle[] = Array.from({length: 28}, (_, i) => ({
        angle: (Math.PI * 2 * i) / 28,
        dist: 0.35 + ((i * 19) % 100) / 150,
        speed: (0.9 + (i % 5) * 0.25) * (i % 2 === 0 ? 1 : -0.75),
        size: 1.1 + (i % 3) * 0.75,
        hue: hues[i % hues.length],
        layer: i % 3,
      }));

      let rafId = 0;
      let startTs = performance.now();
      let lastTs = startTs;

      const draw = (nowTs: number) => {
        if (document.documentElement.dataset.vfTransitioning === 'true' || document.hidden) {
          lastTs = nowTs;
          if (!reduced) {
            rafId = requestAnimationFrame(draw);
          }
          return;
        }
        const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
        lastTs = nowTs;
        const elapsed = (nowTs - startTs) / 1000;
        const isIgniting = ignitingRef.current;
        const prog = typeof progressRef.current === 'number' ? Math.max(0, Math.min(100, progressRef.current)) / 100 : null;
        const accent = THEME_ACCENTS[theme];

        ctx.clearRect(0, 0, size, size);

        // Background radial halo
        const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, maxR * 1.12);
        halo.addColorStop(0, `rgba(${accent.core}, ${isIgniting ? 0.48 : 0.26})`);
        halo.addColorStop(0.55, `rgba(${accent.ring}, 0.1)`);
        halo.addColorStop(1, 'rgba(6, 8, 14, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, maxR * 1.12, 0, Math.PI * 2);
        ctx.fill();

        if (theme === 'planet_coalesce') {
          // Dust fragments spiral inward to form planet + glowing atmosphere ring
          const coalesce = isIgniting ? 1 : prog !== null ? 0.35 + prog * 0.65 : 0.45 + 0.35 * Math.sin(elapsed * 1.7);
          const coreR = (size * 0.14) + coalesce * (size * 0.08);
          const sphere = ctx.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.3, 1, cx, cy, coreR);
          sphere.addColorStop(0, '#FEF3C7');
          sphere.addColorStop(0.55, 'rgba(245, 158, 11, 0.92)');
          sphere.addColorStop(1, 'rgba(120, 53, 15, 0.95)');
          ctx.fillStyle = sphere;
          ctx.beginPath();
          ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
          ctx.fill();

          // Tilted planetary rings
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-0.28 + Math.sin(elapsed * 1.1) * 0.08);
          ctx.strokeStyle = `rgba(125, 211, 252, ${isIgniting ? 0.95 : 0.65})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, maxR * 0.9, maxR * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (theme === 'star_ignite') {
          // Plasma filaments converging into a burning star core
          const pulse = isIgniting ? 1.35 : 0.92 + 0.16 * Math.sin(elapsed * 4.5);
          const starR = size * 0.14 * pulse;
          for (let ray = 0; ray < 6; ray++) {
            const ang = elapsed * 0.8 + (Math.PI * 2 * ray) / 6;
            const len = maxR * (0.65 + 0.2 * Math.sin(elapsed * 3 + ray));
            ctx.strokeStyle = `rgba(${ray % 2 === 0 ? accent.core : accent.ring}, 0.55)`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * starR, cy + Math.sin(ang) * starR);
            ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
            ctx.stroke();
          }
          const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, starR * 1.4);
          core.addColorStop(0, '#FFFFFF');
          core.addColorStop(0.45, 'rgba(251, 191, 36, 0.95)');
          core.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(cx, cy, starR * 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme === 'harmonic_stems') {
          // Dual counter-rotating cyan & emerald harmonic rings splitting out from central core
          for (let ring = 0; ring < 2; ring++) {
            const r = maxR * (ring === 0 ? 0.58 : 0.84);
            const rot = elapsed * (ring === 0 ? 1.5 : -1.1);
            ctx.strokeStyle = `rgba(${ring === 0 ? '34, 211, 238' : '245, 158, 11'}, 0.78)`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            for (let a = 0; a <= 32; a++) {
              const theta = (Math.PI * 2 * a) / 32 + rot;
              const wave = Math.sin(theta * 5 + elapsed * 4 * (ring === 0 ? 1 : -1)) * 3.2;
              const px = cx + Math.cos(theta) * (r + wave);
              const py = cy + Math.sin(theta) * (r + wave);
              if (a === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(207, 250, 254, 0.92)';
          ctx.beginPath();
          ctx.arc(cx, cy, size * 0.08, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // warp_render: Cinema aperture blades + progress arc
          const arcEnd = prog !== null ? -Math.PI / 2 + Math.PI * 2 * prog : -Math.PI / 2 + ((elapsed * 1.6) % (Math.PI * 2));
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, maxR * 0.78, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(${accent.core}, 0.95)`;
          ctx.lineWidth = 2.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, maxR * 0.78, -Math.PI / 2, arcEnd);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
          ctx.lineWidth = 1.4;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(elapsed * 1.4);
          ctx.strokeRect(-size * 0.12, -size * 0.12, size * 0.24, size * 0.24);
          ctx.restore();
        }

        // Orbiting coalescing particles
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (!reduced) {
            p.angle += p.speed * dt * (isIgniting ? 3.2 : 1);
          }
          const orbitScale = isIgniting ? 1.25 : 0.78 + 0.18 * Math.sin(elapsed * 2.2 + i);
          const rad = maxR * p.dist * orbitScale;
          const x = cx + Math.cos(p.angle) * rad;
          const y = cy + Math.sin(p.angle) * rad * (p.layer === 1 ? 0.55 : 1);
          const color =
            p.hue === 'amber'
              ? '251, 191, 36'
              : p.hue === 'emerald'
                ? '52, 211, 153'
                : p.hue === 'cyan'
                  ? '34, 211, 238'
                  : '186, 230, 253';
          ctx.fillStyle = `rgba(${color}, 0.88)`;
          ctx.beginPath();
          ctx.arc(x, y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // Stage B Completion shockwave ring
        if (isIgniting) {
          const ringR = maxR * (0.4 + ((elapsed * 2.6) % 0.85) * 0.9);
          ctx.strokeStyle = 'rgba(254, 243, 199, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (!reduced) {
          rafId = requestAnimationFrame(draw);
        }
      };

      if (reduced) {
        draw(performance.now());
      } else {
        rafId = requestAnimationFrame(draw);
      }
      return () => cancelAnimationFrame(rafId);
    }, [isVisible, theme, compact]);

    if (!isVisible) return null;

    const accent = THEME_ACCENTS[theme];
    const isIgniting = phase === 'igniting';

    return (
      <div
        role="status"
        aria-live="polite"
        className={`vf-cosmic-surface rounded-xl ${accent.rim} ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
        } flex items-center gap-3.5 transition-all ${className}`}
      >
        {isIgniting && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-amber-400/20 via-sky-300/25 to-transparent vf-vfx-sheen"
          />
        )}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`shrink-0 ${compact ? 'h-[74px] w-[74px]' : 'h-[96px] w-[96px]'}`}
        />
        <div className="min-w-0 flex-1 space-y-1 vf-text-plate-compact">
          <div className="flex items-center justify-between gap-2">
            <span className="vf-font-oswald vf-ink-white text-sm font-semibold tracking-wide leading-snug break-words">
              {isIgniting ? 'Field Locked · Revealing Output' : label}
            </span>
            {typeof progressPct === 'number' && !isIgniting && (
              <span className="vf-font-montserrat vf-ink-warm text-xs font-bold tabular-nums shrink-0">
                {Math.round(progressPct)}%
              </span>
            )}
          </div>
          {sublabel && <p className="vf-font-poppins vf-ink-light text-xs leading-relaxed">{sublabel}</p>}
          {typeof progressPct === 'number' && (
            <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-400 transition-all duration-150"
                style={{width: `${Math.max(4, Math.min(100, progressPct))}%`}}
              />
            </div>
          )}
        </div>
      </div>
    );
  },
);
