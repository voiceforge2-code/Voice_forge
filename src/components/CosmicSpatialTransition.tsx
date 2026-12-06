import React, {useEffect, useRef, useState} from 'react';
import type {AppTab} from './Header';
import {cosmicAudio, type CosmicAudioSignature} from '../utils/cosmicAudioEngine';

export type CosmicSignature = CosmicAudioSignature;

const ROUTE_SIGNATURE_MAP: Record<AppTab, CosmicSignature> = {
  home: 'observatory',
  studio: 'singularity',
  drill: 'nova',
  voice_editor: 'nebula',
  video_editor: 'gates',
  arena: 'rift',
  progress: 'constellation',
  guides: 'astrolabe',
  settings: 'astrolabe',
  legal: 'astrolabe',
};

const SIGNATURE_CLASS_MAP: Record<CosmicSignature, string> = {
  observatory: 'vf-enter-observatory',
  singularity: 'vf-enter-singularity',
  nova: 'vf-enter-nova',
  nebula: 'vf-enter-nebula',
  gates: 'vf-enter-gates',
  rift: 'vf-enter-rift',
  constellation: 'vf-enter-constellation',
  astrolabe: 'vf-enter-astrolabe',
};

export function getRouteStageClass(tab: AppTab): string {
  return SIGNATURE_CLASS_MAP[ROUTE_SIGNATURE_MAP[tab] || 'observatory'];
}

export const CosmicRouteTransitionLayer: React.FC<{activeTab: AppTab}> = React.memo(({activeTab}) => {
  const prevTabRef = useRef<AppTab>(activeTab);
  const [transitionPulse, setTransitionPulse] = useState<{id: number; signature: CosmicSignature} | null>(
    null,
  );
  const seqRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prevTabRef.current === activeTab) return;
    prevTabRef.current = activeTab;
    const signature = ROUTE_SIGNATURE_MAP[activeTab] || 'observatory';
    const id = ++seqRef.current;
    setTransitionPulse({id, signature});
    cosmicAudio.playTransitionCue(signature);

    const timer = window.setTimeout(() => {
      setTransitionPulse((cur) => (cur?.id === id ? null : cur));
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  useEffect(() => {
    if (!transitionPulse || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;

    const resize = () => {
      if (!canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.width = window.innerWidth * dpr;
      H = canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    const ease = (x: number) => x * x * (3 - 2 * x);

    const N = 2200;
    const P: Array<{r0: number; r: number; a: number; h: number; hue: number}> = [];
    for (let i = 0; i < N; i++) {
      const r0 = 0.15 + Math.pow(Math.random(), 0.7) * 0.85;
      P.push({
        r0,
        r: r0,
        a: r0 * 5 + (i % 2) * Math.PI + (Math.random() - 0.5) * 0.5,
        h: (Math.random() - 0.5) * 0.1 * (1.2 - r0),
        hue: 20 + r0 * 240,
      });
    }

    const J: Array<{s: number; u: number; x: number; y: number}> = [];
    for (let i = 0; i < 140; i++) {
      J.push({
        s: i % 2 ? 1 : -1,
        u: Math.random(),
        x: (Math.random() - 0.5) * 0.05,
        y: (Math.random() - 0.5) * 0.05,
      });
    }

    let start = performance.now();
    let last = start;

    const frame = (now: number) => {
      const LOOP = 2.5;
      let t = ((now - start) / 1000) % LOOP;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (t < dt + 0.02) {
        P.forEach((p) => {
          p.r = p.r0;
        });
      }

      const tc = Math.min(t, 2.3);
      const tilt = 1.1 * ease(clamp((tc - 0.4) / 1.0));
      const k = 0.65 * ease(clamp((tc - 0.3) / 1.1));
      const c = ease(clamp((tc - 0.5) / 0.9));
      const shock = clamp((tc - 1.6) / 0.5);
      const pulse = tc > 1.6 ? Math.sin(Math.PI * shock) : 0;

      const cx = W / 2;
      const cy = H / 2;
      const S = Math.min(W, H) * 0.42;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(0,0,6,0.28)';
      ctx.fillRect(0, 0, W, H);

      ctx.globalCompositeOperation = 'lighter';
      const front: Array<[number, number, number, string]> = [];
      const drawPoint = (x: number, y: number, z: number, size: number, col: string) => {
        const y1 = y * ct - z * st;
        const z1 = y * st + z * ct;
        const s = 1 / (1 + k * z1);
        const px = cx + x * s * S;
        const py = cy + y1 * s * S;
        if (z1 >= 0) {
          ctx.fillStyle = col;
          ctx.fillRect(px, py, size * s, size * s);
        } else {
          front.push([px, py, size * s, col]);
        }
      };

      for (const p of P) {
        const target = Math.max(0.2, p.r0 * (1 - 0.55 * c)) * (1 + 0.28 * pulse);
        p.r += (target - p.r) * Math.min(1, dt * 4);
        p.a += (dt * (0.5 + 1.1 * c) / Math.sqrt(p.r + 0.15)) * 1.6;
        const heat = c * (1 - p.r0);
        const l = 55 + heat * 30;
        drawPoint(
          p.r * Math.cos(p.a),
          p.r * Math.sin(p.a),
          p.h * (1 + c * 2),
          (1 + 1.6 * (1 - p.r0)) * dpr,
          `hsl(${p.hue - heat * 20}, 90%, ${l}%)`,
        );
      }

      if (tc > 3.5) {
        const q = clamp((tc - 3.5) / 1.2);
        const fade = 1 - clamp((tc - 4.3) / 0.7);
        for (const j of J) {
          const z = j.s * j.u * 2.2 * q;
          drawPoint(j.x, j.y, z, 2 * dpr, `rgba(150,190,255,${0.8 * fade})`);
        }
      }

      const Rh = 0.16 * S * c;
      if (Rh > 1) {
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createRadialGradient(cx, cy, Rh * 0.9, cx, cy, Rh * 2.4);
        g.addColorStop(0, 'rgba(255,170,60,0.9)');
        g.addColorStop(0.4, 'rgba(255,90,20,0.35)');
        g.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, Rh * 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(cx, cy, Rh, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,210,140,0.9)';
        ctx.lineWidth = 2 * dpr;
        ctx.shadowColor = '#ff9a3c';
        ctx.shadowBlur = 20 * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, Rh * 1.05, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      ctx.globalCompositeOperation = 'lighter';
      for (const f of front) {
        ctx.fillStyle = f[3];
        ctx.fillRect(f[0], f[1], f[2], f[2]);
      }

      if (tc > 3.5 && shock < 1) {
        ctx.globalCompositeOperation = 'lighter';
        const rx = shock * S * 2.2;
        ctx.strokeStyle = `rgba(255,200,140,${1 - shock})`;
        ctx.lineWidth = (6 - 4 * shock) * dpr;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, Math.max(rx * Math.abs(Math.cos(tilt)), 1), 0, 0, Math.PI * 2);
        ctx.stroke();

        const fa = Math.max(0, 1 - (tc - 3.5) / 0.3) * 0.9;
        if (fa > 0) {
          ctx.fillStyle = `rgba(255,240,220,${fa})`;
          ctx.fillRect(0, 0, W, H);
        }
      }

      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [transitionPulse]);

  if (!transitionPulse) return null;

  const {id, signature} = transitionPulse;

  return (
    <div
      key={id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden bg-black/85 backdrop-blur-sm"
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
      <div className="absolute top-6 left-0 right-0 text-center tracking-[0.35em] text-xs font-semibold uppercase text-amber-200/90 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]">
        Black Hole 2D → 3D Warp • {signature.toUpperCase()}
      </div>
    </div>
  );
});

export const ModeSpatialPanel: React.FC<{
  modeKey: string;
  signature?: CosmicSignature;
  className?: string;
  children: React.ReactNode;
}> = ({modeKey, signature = 'nebula', className = '', children}) => (
  <div key={modeKey} className={`${SIGNATURE_CLASS_MAP[signature]} ${className}`}>
    {children}
  </div>
);
