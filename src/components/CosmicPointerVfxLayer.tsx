import React, {useEffect, useRef} from 'react';
import {cosmicAudio, type CosmicActionTone} from '../utils/cosmicAudioEngine';
import {getDeviceProfile} from '../utils/deviceProfile';

interface TrailNode {
  x: number;
  y: number;
  life: number;
  color: string;
}

interface SparkNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface RippleNode {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface SlashStreak {
  x: number;
  y: number;
  angle: number;
  len: number;
  speed: number;
  life: number;
  maxLife: number;
  color: string;
}

interface CrossFlareNode {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const PALETTES = {
  ice: '125, 211, 252',
  amber: '251, 191, 36',
  cyan: '34, 211, 238',
  emerald: '52, 211, 153',
  crimson: '244, 63, 94',
  violet: '167, 139, 250',
  white: '248, 250, 252',
};

export const CosmicPointerVfxLayer: React.FC<{paused?: boolean; studioMode?: boolean}> = React.memo(
  ({paused = false, studioMode = false}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const pausedRef = useRef(paused);
    const studioModeRef = useRef(studioMode);
    const clearEffectsRef = useRef<(() => void) | null>(null);
    pausedRef.current = paused;
    studioModeRef.current = studioMode;

    useEffect(() => {
      if (paused) {
        clearEffectsRef.current?.();
      }
    }, [paused]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isLowEnd = getDeviceProfile().isLowEnd;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
    };
    resize();
    window.addEventListener('resize', resize);

    const trails: TrailNode[] = [];
    const sparks: SparkNode[] = [];
    const ripples: RippleNode[] = [];
    const slashes: SlashStreak[] = [];
    const flares: CrossFlareNode[] = [];
    let rafId = 0;
    let isRunning = false;
    let lastTs = performance.now();
    let lastMoveSpawnTs = 0;
    let lastSliderSpawnTs = 0;

    const ensureLoop = () => {
      if (isRunning || pausedRef.current || document.documentElement.dataset.vfTransitioning === 'true') return;
      isRunning = true;
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    clearEffectsRef.current = () => {
      trails.length = 0;
      sparks.length = 0;
      ripples.length = 0;
      slashes.length = 0;
      flares.length = 0;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      isRunning = false;
      ctx.clearRect(0, 0, width, height);
    };

    const spawnAnimeImpact = (
      x: number,
      y: number,
      colorRgb: string,
      intensity: 'normal' | 'heavy' = 'normal',
    ) => {
      if (pausedRef.current || document.documentElement.dataset.vfTransitioning === 'true') return;
      const ringScale = intensity === 'heavy' ? 1.45 : 1;

      // Primary bright inner wave + sweeping outer shockwave
      ripples.push(
        {
          x,
          y,
          radius: 4,
          maxRadius: 56 * ringScale,
          life: 0,
          maxLife: 0.42,
          color: PALETTES.white,
          lineWidth: 2.2,
        },
        {
          x,
          y,
          radius: 8,
          maxRadius: 88 * ringScale,
          life: 0,
          maxLife: 0.56,
          color: colorRgb,
          lineWidth: 1.8,
        },
      );
      if (ripples.length > 22) ripples.splice(0, ripples.length - 22);

      // Sharp 4-point anime star flash
      flares.push({
        x,
        y,
        life: 0,
        maxLife: 0.28,
        size: intensity === 'heavy' ? 38 : 26,
        color: colorRgb,
      });
      if (flares.length > 10) flares.shift();

      // Kinetic speed-slash streaks shooting radially outward
      const streakCount = isLowEnd ? (intensity === 'heavy' ? 4 : 3) : (intensity === 'heavy' ? 8 : 5);
      for (let i = 0; i < streakCount; i++) {
        const ang = (Math.PI * 2 * i) / streakCount + (Math.random() - 0.5) * 0.45;
        slashes.push({
          x,
          y,
          angle: ang,
          len: (18 + Math.random() * 24) * ringScale,
          speed: 190 + Math.random() * 190,
          life: 0,
          maxLife: 0.26 + Math.random() * 0.14,
          color: i % 2 === 0 ? PALETTES.white : colorRgb,
        });
      }
      if (slashes.length > 36) slashes.splice(0, slashes.length - 36);

      // High-contrast glowing embers
      const sparkCount = isLowEnd ? (intensity === 'heavy' ? 6 : 4) : (intensity === 'heavy' ? 14 : 9);
      for (let i = 0; i < sparkCount; i++) {
        const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.55;
        const speed = 75 + Math.random() * 155;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          life: 0,
          maxLife: 0.36 + Math.random() * 0.24,
          size: 1.4 + Math.random() * 2.0,
          color: i % 3 === 0 ? PALETTES.white : colorRgb,
        });
      }
      if (sparks.length > 96) sparks.splice(0, sparks.length - 96);
      ensureLoop();
    };

    const onPointerDown = (e: PointerEvent) => {
      cosmicAudio.unlockFromGesture();
      const target = e.target as HTMLElement | null;
      const themedEl = target?.closest('[data-cosmic-theme]') as HTMLElement | null;
      const theme = themedEl?.getAttribute('data-cosmic-theme') || '';
      const isAmber = Boolean(target?.closest('.vf-3d-key-amber, .studio-slider, .vf-3d-portal'));
      const isInteractive = Boolean(
        target?.closest('button, a, select, input[type="range"], .vf-3d-portal, .vf-3d-key'),
      );

      let tone: CosmicActionTone = isAmber ? 'amber' : 'cyan';
      let color = isAmber ? PALETTES.amber : PALETTES.cyan;

      if (!isAmber && theme) {
        if (theme.includes('crimson') || theme.includes('magma') || theme.includes('rose')) {
          tone = 'crimson';
          color = PALETTES.crimson;
        } else if (theme.includes('violet') || theme.includes('plasma') || theme.includes('indigo')) {
          tone = 'violet';
          color = PALETTES.violet;
        } else if (theme.includes('emerald') || theme.includes('aurora')) {
          tone = 'emerald';
          color = PALETTES.emerald;
        } else if (theme.includes('solar') || theme.includes('gold')) {
          tone = 'amber';
          color = PALETTES.amber;
        }
      }

      spawnAnimeImpact(e.clientX, e.clientY, color, isInteractive ? 'heavy' : 'normal');
      if (isInteractive) {
        cosmicAudio.playActionCue(tone);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isLowEnd || studioModeRef.current || pausedRef.current || document.documentElement.dataset.vfTransitioning === 'true') return;
      const now = performance.now();
      if (now - lastMoveSpawnTs < 34) return;
      lastMoveSpawnTs = now;
      const isDragging = e.buttons > 0;
      const prev = trails[trails.length - 1];
      const speedDist = prev ? Math.hypot(e.clientX - prev.x, e.clientY - prev.y) : 99;
      if (!isDragging && speedDist < 10) return;

      trails.push({
        x: e.clientX,
        y: e.clientY,
        life: isDragging ? 0.36 : 0.22,
        color: isDragging ? PALETTES.amber : PALETTES.cyan,
      });
      if (trails.length > 20) trails.shift();

      // Emit crisp kinetic sparks when moving fast or dragging
      if (prev && (isDragging || speedDist > 30)) {
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 44,
          vy: -14 + (Math.random() - 0.5) * 44,
          life: 0,
          maxLife: 0.28,
          size: isDragging ? 1.8 : 1.3,
          color: isDragging ? PALETTES.amber : PALETTES.ice,
        });
        if (sparks.length > 48) sparks.shift();
      }

      ensureLoop();
    };

    const onInput = (e: Event) => {
      if (isLowEnd || studioModeRef.current || pausedRef.current || document.documentElement.dataset.vfTransitioning === 'true') return;
      const target = e.target as HTMLInputElement | null;
      if (!target || target.type !== 'range') return;
      const now = performance.now();
      if (now - lastSliderSpawnTs < 48) return;
      lastSliderSpawnTs = now;
      const rect = target.getBoundingClientRect();
      const min = Number(target.min || 0);
      const max = Number(target.max || 100);
      const val = Number(target.value || 0);
      const ratio = max > min ? (val - min) / (max - min) : 0.5;
      const x = rect.left + Math.max(0, Math.min(1, ratio)) * rect.width;
      const y = rect.top + rect.height * 0.5;
      spawnAnimeImpact(x, y, PALETTES.amber, 'normal');
    };

    const tick = (nowTs: number) => {
      if (pausedRef.current || document.documentElement.dataset.vfTransitioning === 'true') {
        isRunning = false;
        rafId = 0;
        ctx.clearRect(0, 0, width, height);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      ctx.clearRect(0, 0, width, height);

      // Dual-pass anime plasma blade trail (glowing outer aura + bright white core)
      if (trails.length > 1) {
        for (let i = trails.length - 1; i >= 0; i--) {
          trails[i].life -= dt;
          if (trails[i].life <= 0) trails.splice(i, 1);
        }
        for (let i = 1; i < trails.length; i++) {
          const prev = trails[i - 1];
          const cur = trails[i];
          const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y);
          if (dist > 180) continue;
          const lifeRatio = Math.max(0, Math.min(1, cur.life / 0.36));

          // Outer high-contrast plasma ribbon
          ctx.strokeStyle = `rgba(${cur.color}, ${(lifeRatio * 0.48).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.2, lifeRatio * 7.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(cur.x, cur.y);
          ctx.stroke();

          // White-hot inner blade filament
          ctx.strokeStyle = `rgba(255, 255, 255, ${(lifeRatio * 0.72).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.6, lifeRatio * 2.1);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(cur.x, cur.y);
          ctx.stroke();
        }
      }

      // 4-point anisotropic anime impact flares
      for (let i = flares.length - 1; i >= 0; i--) {
        const f = flares[i];
        f.life += dt;
        const p = f.life / f.maxLife;
        if (p >= 1) {
          flares.splice(i, 1);
          continue;
        }
        const scale = 1 - Math.pow(p, 2);
        const rx = f.size * (0.65 + p * 0.85);
        const ry = Math.max(1.2, 4.2 * scale);

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.fillStyle = `rgba(${f.color}, ${(scale * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 0, ry * 0.85, rx * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${(scale * 0.96).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Double expanding sonic shockwave rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life += dt;
        const p = r.life / r.maxLife;
        if (p >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - p, 3);
        const curR = r.radius + (r.maxRadius - r.radius) * eased;
        const alpha = (1 - p) * 0.85;
        ctx.strokeStyle = `rgba(${r.color}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = r.lineWidth * (1 - p * 0.55);
        ctx.beginPath();
        ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // High-contrast radial anime speed-slash streaks
      for (let i = slashes.length - 1; i >= 0; i--) {
        const st = slashes[i];
        st.life += dt;
        const p = st.life / st.maxLife;
        if (p >= 1) {
          slashes.splice(i, 1);
          continue;
        }
        const travel = p * st.speed * st.maxLife;
        const x1 = st.x + Math.cos(st.angle) * travel;
        const y1 = st.y + Math.sin(st.angle) * travel;
        const x2 = st.x + Math.cos(st.angle) * (travel + st.len * (1 - p * 0.55));
        const y2 = st.y + Math.sin(st.angle) * (travel + st.len * (1 - p * 0.55));

        ctx.strokeStyle = `rgba(${st.color}, ${((1 - p) * 0.92).toFixed(3)})`;
        ctx.lineWidth = 2.1 * (1 - p * 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Glowing embers with subtle drag
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        const p = s.life / s.maxLife;
        if (p >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3.8 * dt);
        s.vy *= Math.exp(-3.8 * dt);
        const alpha = 1 - p;
        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - p * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      if (
        trails.length > 0 ||
        ripples.length > 0 ||
        sparks.length > 0 ||
        slashes.length > 0 ||
        flares.length > 0
      ) {
        rafId = requestAnimationFrame(tick);
      } else {
        isRunning = false;
      }
    };

    window.addEventListener('pointerdown', onPointerDown, {passive: true});
    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('input', onInput, {passive: true});

    return () => {
      clearEffectsRef.current = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('input', onInput);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-50 h-full w-full ${paused ? 'hidden' : ''}`}
    />
  );
});
