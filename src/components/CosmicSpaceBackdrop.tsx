import React, {useEffect, useRef} from 'react';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import {getDeviceProfile} from '../utils/deviceProfile';

interface StarNode {
  x: number;
  y: number;
  z: number;
  size: number;
  hue: 'ice' | 'amber' | 'silver' | 'cyan';
  twinklePhase: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  color: string;
}

const STAR_COLORS: Record<StarNode['hue'], string> = {
  ice: '186, 230, 253',
  amber: '253, 211, 77',
  silver: '241, 245, 249',
  cyan: '103, 232, 249',
};

function buildGalaxyOffscreenLayer(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || w <= 0 || h <= 0) return null;
  const off = document.createElement('canvas');
  off.width = Math.max(256, Math.floor(w * 0.65));
  off.height = Math.max(256, Math.floor(h * 0.65));
  const octx = off.getContext('2d');
  if (!octx) return off;

  const ow = off.width;
  const oh = off.height;

  octx.save();
  octx.translate(ow * 0.52, oh * 0.48);
  octx.rotate(-0.42);

  // Outer cool cosmic sapphire Milky Way glow
  const outer = octx.createRadialGradient(0, 0, ow * 0.04, 0, 0, ow * 0.72);
  outer.addColorStop(0, 'rgba(186, 230, 253, 0.12)');
  outer.addColorStop(0.28, 'rgba(56, 189, 248, 0.14)');
  outer.addColorStop(0.58, 'rgba(30, 64, 175, 0.11)');
  outer.addColorStop(1, 'rgba(5, 7, 13, 0)');
  octx.scale(1.65, 0.48);
  octx.fillStyle = outer;
  octx.beginPath();
  octx.arc(0, 0, ow * 0.72, 0, Math.PI * 2);
  octx.fill();

  // Warm golden galactic dust core band (matching reference galaxy backdrop)
  const warmCore = octx.createRadialGradient(-ow * 0.06, 0, 2, 0, 0, ow * 0.46);
  warmCore.addColorStop(0, 'rgba(254, 243, 199, 0.24)');
  warmCore.addColorStop(0.32, 'rgba(245, 158, 11, 0.16)');
  warmCore.addColorStop(0.68, 'rgba(180, 83, 9, 0.07)');
  warmCore.addColorStop(1, 'rgba(5, 7, 13, 0)');
  octx.fillStyle = warmCore;
  octx.beginPath();
  octx.arc(0, 0, ow * 0.46, 0, Math.PI * 2);
  octx.fill();
  octx.restore();

  // Dense galactic micro-star ribbon
  for (let i = 0; i < 240; i++) {
    const along = (Math.random() - 0.5) * ow * 1.1;
    const spread = (Math.random() - 0.5) * (Math.random() * oh * 0.42);
    const cos = Math.cos(-0.42);
    const sin = Math.sin(-0.42);
    const px = ow * 0.52 + along * cos - spread * sin;
    const py = oh * 0.48 + along * sin + spread * cos;
    const r = 0.4 + Math.random() * 1.1;
    const isGold = i % 3 === 0;
    octx.fillStyle = isGold
      ? `rgba(253, 230, 138, ${0.18 + Math.random() * 0.45})`
      : `rgba(224, 242, 254, ${0.2 + Math.random() * 0.5})`;
    octx.beginPath();
    octx.arc(px, py, r, 0, Math.PI * 2);
    octx.fill();
  }

  return off;
}

function buildDustSprite(colorRgb: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${colorRgb}, 1)`);
  g.addColorStop(1, `rgba(${colorRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

function buildPlanetsOffscreenLayer(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || w <= 0 || h <= 0) return null;
  const off = document.createElement('canvas');
  off.width = Math.max(256, Math.floor(w));
  off.height = Math.max(256, Math.floor(h));
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  // Upper-left 3D Volumetric Magma Planet (baked once on resize — zero per-frame shadowBlur/gradient work)
  const magmaR = Math.max(92, Math.min(195, w * 0.14));
  const magmaX = w * 0.11;
  const magmaY = h * 0.24;

  const magmaAtmosphere = ctx.createRadialGradient(magmaX, magmaY, magmaR * 0.85, magmaX, magmaY, magmaR * 1.28);
  magmaAtmosphere.addColorStop(0, 'rgba(251, 146, 60, 0.36)');
  magmaAtmosphere.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = magmaAtmosphere;
  ctx.beginPath();
  ctx.arc(magmaX, magmaY, magmaR * 1.28, 0, Math.PI * 2);
  ctx.fill();

  const magmaSphere = ctx.createRadialGradient(
    magmaX - magmaR * 0.35,
    magmaY - magmaR * 0.35,
    magmaR * 0.05,
    magmaX,
    magmaY,
    magmaR,
  );
  magmaSphere.addColorStop(0, 'rgba(254, 215, 170, 0.95)');
  magmaSphere.addColorStop(0.25, 'rgba(249, 115, 22, 0.88)');
  magmaSphere.addColorStop(0.65, 'rgba(154, 52, 18, 0.92)');
  magmaSphere.addColorStop(0.92, 'rgba(30, 9, 8, 0.98)');
  magmaSphere.addColorStop(1, 'rgba(10, 3, 3, 1)');
  ctx.fillStyle = magmaSphere;
  ctx.beginPath();
  ctx.arc(magmaX, magmaY, magmaR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(magmaX - magmaR * 0.5, magmaY - magmaR * 0.3);
  ctx.quadraticCurveTo(magmaX - magmaR * 0.1, magmaY + magmaR * 0.1, magmaX + magmaR * 0.2, magmaY - magmaR * 0.1);
  ctx.quadraticCurveTo(magmaX + magmaR * 0.4, magmaY + magmaR * 0.3, magmaX + magmaR * 0.55, magmaY + magmaR * 0.15);
  ctx.stroke();
  ctx.restore();

  // Lower-right 3D Dark Ringed Singularity Eclipse Planet
  const orbR = Math.max(82, Math.min(170, w * 0.12));
  const orbX = w * 0.89;
  const orbY = h * 0.76;

  const orbSphere = ctx.createRadialGradient(
    orbX - orbR * 0.3,
    orbY - orbR * 0.3,
    orbR * 0.05,
    orbX,
    orbY,
    orbR,
  );
  orbSphere.addColorStop(0, 'rgba(186, 230, 253, 0.9)');
  orbSphere.addColorStop(0.3, 'rgba(56, 189, 248, 0.8)');
  orbSphere.addColorStop(0.7, 'rgba(15, 23, 42, 0.95)');
  orbSphere.addColorStop(1, 'rgba(2, 4, 8, 1)');
  ctx.fillStyle = orbSphere;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(orbX, orbY);
  ctx.rotate(-0.36);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.46)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, orbR * 1.75, orbR * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.56)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, orbR * 1.45, orbR * 0.3, 0.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  return off;
}

export const CosmicSpaceBackdrop: React.FC<{paused?: boolean; staticMode?: boolean}> = React.memo(
  ({paused = false, staticMode = false}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const pausedRef = useRef<boolean>(paused);
    const staticModeRef = useRef<boolean>(staticMode);
    const resumeLoopRef = useRef<(() => void) | null>(null);
    pausedRef.current = paused;
    staticModeRef.current = staticMode;

    useEffect(() => {
      const video = videoRef.current;
      if (paused) {
        if (video && !video.paused) {
          video.pause();
        }
      } else {
        if (video && video.paused && !staticMode) {
          void video.play().catch(() => {});
        }
        resumeLoopRef.current?.();
      }
    }, [paused, staticMode]);

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const uninstallAudioUnlock = cosmicAudio.installUnlockListeners();
      const isLowEnd = getDeviceProfile().isLowEnd;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const canvas = canvasRef.current;
      if (!canvas) return () => uninstallAudioUnlock();
      const ctx = canvas.getContext('2d');
      if (!ctx) return () => uninstallAudioUnlock();

      let width = window.innerWidth;
      let height = window.innerHeight;
      let galaxyLayer = buildGalaxyOffscreenLayer(width, height);
      let planetsLayer = buildPlanetsOffscreenLayer(width, height);
      const dustColors = ['56, 189, 248', '52, 211, 153', '245, 158, 11', '167, 139, 250', '244, 63, 94'];
      const dustSprites = dustColors.map((c) => buildDustSprite(c));

      const resize = () => {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        galaxyLayer = buildGalaxyOffscreenLayer(width, height);
        planetsLayer = buildPlanetsOffscreenLayer(width, height);
      };
      resize();
      window.addEventListener('resize', resize);

      const starCount = isLowEnd ? 36 : width < 768 ? 68 : 112;
      const hues: StarNode['hue'][] = ['silver', 'ice', 'silver', 'cyan', 'amber'];
      const stars: StarNode[] = Array.from({length: starCount}, (_, i) => ({
        x: (Math.random() - 0.5) * width * 1.7,
        y: (Math.random() - 0.5) * height * 1.7,
        z: 140 + Math.random() * 1160,
        size: 0.75 + Math.random() * 1.8,
        hue: hues[i % hues.length],
        twinklePhase: Math.random() * Math.PI * 2,
      }));

      const dustMotes: Array<DustMote & {spriteIdx: number}> = Array.from({length: isLowEnd ? 6 : 14}, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -0.08 - Math.random() * 0.16,
        r: 36 + Math.random() * 68,
        alpha: 0.045 + Math.random() * 0.055,
        color: dustColors[i % dustColors.length],
        spriteIdx: i % dustColors.length,
      }));

      let pointerTargetX = 0;
      let pointerTargetY = 0;
      let pointerX = 0;
      let pointerY = 0;
      let activeSurfaceEl: HTMLElement | null = null;
      let pendingTiltEvent: {clientX: number; clientY: number; surface: HTMLElement | null} | null = null;
      let tiltRafId = 0;

      const clearSurfaceTilt = (el: HTMLElement | null) => {
        if (!el) return;
        el.style.setProperty('--vf-rx', '0deg');
        el.style.setProperty('--vf-ry', '0deg');
      };

      const flushTilt = () => {
        tiltRafId = 0;
        const job = pendingTiltEvent;
        pendingTiltEvent = null;
        if (!job || pausedRef.current) return;

        const {clientX, clientY, surface} = job;
        if (activeSurfaceEl && activeSurfaceEl !== surface) {
          clearSurfaceTilt(activeSurfaceEl);
        }
        activeSurfaceEl = surface;
        if (surface) {
          const rect = surface.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const nx = (clientX - rect.left) / rect.width - 0.5;
            const ny = (clientY - rect.top) / rect.height - 0.5;
            surface.style.setProperty('--vf-rx', `${(-ny * 2.8).toFixed(2)}deg`);
            surface.style.setProperty('--vf-ry', `${(nx * 2.8).toFixed(2)}deg`);
          }
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pausedRef.current || staticModeRef.current || isLowEnd) return;
        pointerTargetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
        pointerTargetY = (e.clientY / Math.max(1, height) - 0.5) * 2;
        if (e.pointerType === 'touch') return;

        const target = e.target as HTMLElement | null;
        const surface = target?.closest('.vf-cosmic-surface') as HTMLElement | null;
        if (!surface && !activeSurfaceEl) return;
        pendingTiltEvent = {clientX: e.clientX, clientY: e.clientY, surface};
        if (!tiltRafId) {
          tiltRafId = requestAnimationFrame(flushTilt);
        }
      };

      const onPointerLeaveWindow = () => {
        clearSurfaceTilt(activeSurfaceEl);
        activeSurfaceEl = null;
      };

      if (!reduced && !isLowEnd) {
        window.addEventListener('pointermove', onPointerMove, {passive: true});
        window.addEventListener('pointercancel', onPointerLeaveWindow, {passive: true});
      }

      let rafId = 0;
      let lastTs = performance.now();
      let lastRenderTs = 0;

      const drawFrame = (nowTs: number) => {
        rafId = 0;
        if (pausedRef.current) {
          return;
        }
        const freezeMotion = reduced || isLowEnd || staticModeRef.current;
        if (!freezeMotion && nowTs - lastRenderTs < 36) {
          rafId = requestAnimationFrame(drawFrame);
          return;
        }
        lastRenderTs = nowTs;

        const dt = freezeMotion ? 0 : Math.min(0.06, Math.max(0.01, (nowTs - lastTs) / 1000));
        lastTs = nowTs;

        if (document.hidden && !freezeMotion) {
          rafId = requestAnimationFrame(drawFrame);
          return;
        }

        if (freezeMotion) {
          pointerX = 0;
          pointerY = 0;
        } else {
          const damp = 1 - Math.exp(-5.0 * dt);
          pointerX += (pointerTargetX - pointerX) * damp;
          pointerY += (pointerTargetY - pointerY) * damp;
        }

        ctx.clearRect(0, 0, width, height);

        const cx = width * 0.5 + pointerX * 28;
        const cy = height * 0.48 + pointerY * 22;

        // Layer 1: Pre-baked Milky Way Diagonal Galactic Nebula
        if (galaxyLayer) {
          const gx = -width * 0.02 + pointerX * 16;
          const gy = -height * 0.02 + pointerY * 12;
          ctx.globalAlpha = 0.85;
          ctx.drawImage(galaxyLayer, gx, gy, width * 1.04, height * 1.04);
          ctx.globalAlpha = 1;
        }

        // Layer 1B: Pre-baked 3D Volumetric Planets (zero per-frame gradient or shadowBlur CPU cost)
        if (planetsLayer) {
          ctx.drawImage(planetsLayer, pointerX * 14, pointerY * 12, width, height);
        }

        // Layer 2: Pre-baked RGB nebula dust clouds
        for (let i = 0; i < dustMotes.length; i++) {
          const m = dustMotes[i];
          if (!reduced) {
            m.x += m.vx;
            m.y += m.vy;
            if (m.x < -80) m.x = width + 80;
            if (m.x > width + 80) m.x = -80;
            if (m.y < -80) m.y = height + 80;
          }
          const sprite = dustSprites[m.spriteIdx];
          if (sprite) {
            const px = m.x + pointerX * 14 - m.r;
            const py = m.y + pointerY * 14 - m.r;
            ctx.globalAlpha = m.alpha;
            ctx.drawImage(sprite, px, py, m.r * 2, m.r * 2);
          }
        }
        ctx.globalAlpha = 1;

        // Layer 3: Calm 3D ambient starfield drift
        const speedZ = reduced ? 0 : 28;
        const focal = 450;

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.z -= speedZ * dt;
          if (s.z <= 14) {
            s.x = (Math.random() - 0.5) * width * 1.7;
            s.y = (Math.random() - 0.5) * height * 1.7;
            s.z = 1150 + Math.random() * 160;
          }

          const sx = cx + (s.x / s.z) * focal;
          const sy = cy + (s.y / s.z) * focal;
          if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

          const depthRatio = 1 - Math.min(1, s.z / 1280);
          const twinkle = 0.76 + 0.24 * Math.sin(nowTs * 0.0022 + s.twinklePhase);
          const alpha = Math.min(0.95, (0.2 + depthRatio * 0.72) * twinkle);
          const rgb = STAR_COLORS[s.hue];

          const d = Math.max(1.2, s.size * (0.8 + depthRatio * 1.6));
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(2)})`;
          ctx.fillRect(sx - d * 0.5, sy - d * 0.5, d, d);
        }

        if (!reduced && !isLowEnd && !staticModeRef.current && !pausedRef.current) {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      resumeLoopRef.current = () => {
        clearSurfaceTilt(activeSurfaceEl);
        activeSurfaceEl = null;
        if (pausedRef.current) return;
        if (reduced || isLowEnd || staticModeRef.current) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          drawFrame(performance.now());
          return;
        }
        if (rafId !== 0) return;
        lastTs = performance.now();
        lastRenderTs = 0;
        rafId = requestAnimationFrame(drawFrame);
      };

      if (reduced || isLowEnd || staticModeRef.current) {
        drawFrame(performance.now());
      } else if (!pausedRef.current) {
        rafId = requestAnimationFrame(drawFrame);
      }

      return () => {
        resumeLoopRef.current = null;
        uninstallAudioUnlock();
        if (rafId) cancelAnimationFrame(rafId);
        if (tiltRafId) cancelAnimationFrame(tiltRafId);
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointercancel', onPointerLeaveWindow);
      };
    }, []);

    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full ${
            paused ? 'invisible opacity-0' : 'opacity-100'
          }`}
          style={{
            background:
              'radial-gradient(ellipse at 20% 25%, rgba(14, 116, 144, 0.22), transparent 52%), radial-gradient(ellipse at 78% 22%, rgba(88, 28, 135, 0.22), transparent 55%), radial-gradient(ellipse at 52% 82%, rgba(180, 83, 9, 0.14), transparent 55%), #05070e',
          }}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        />
      </div>
    );
  },
);
