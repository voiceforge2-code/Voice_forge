import React, {useEffect, useRef} from 'react';
import {cosmicAudio} from '../utils/cosmicAudioEngine';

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

interface CosmicSpaceBackdropProps {
  /** Changing this key injects a 3D hyperspace warp burst through depth space */
  warpTriggerKey: string;
}

export const CosmicSpaceBackdrop: React.FC<CosmicSpaceBackdropProps> = React.memo(
  ({warpTriggerKey}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const warpBoostRef = useRef(0);
    const prevKeyRef = useRef(warpTriggerKey);

    useEffect(() => {
      if (prevKeyRef.current !== warpTriggerKey) {
        prevKeyRef.current = warpTriggerKey;
        warpBoostRef.current = 1.0;
      }
    }, [warpTriggerKey]);

    useEffect(() => {
      if (typeof window === 'undefined') return;
      const uninstallAudioUnlock = cosmicAudio.installUnlockListeners();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const canvas = canvasRef.current;
      if (!canvas) return () => uninstallAudioUnlock();
      const ctx = canvas.getContext('2d');
      if (!ctx) return () => uninstallAudioUnlock();

      let width = window.innerWidth;
      let height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      let galaxyLayer = buildGalaxyOffscreenLayer(width, height);

      const resize = () => {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        galaxyLayer = buildGalaxyOffscreenLayer(width, height);
      };
      resize();
      window.addEventListener('resize', resize);

      const starCount = width < 768 ? 88 : 162;
      const hues: StarNode['hue'][] = ['silver', 'ice', 'silver', 'cyan', 'amber'];
      const stars: StarNode[] = Array.from({length: starCount}, (_, i) => ({
        x: (Math.random() - 0.5) * width * 1.7,
        y: (Math.random() - 0.5) * height * 1.7,
        z: 140 + Math.random() * 1160,
        size: 0.75 + Math.random() * 1.9,
        hue: hues[i % hues.length],
        twinklePhase: Math.random() * Math.PI * 2,
      }));

      const dustMotes: DustMote[] = Array.from({length: 26}, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: -0.08 - Math.random() * 0.16,
        r: 26 + Math.random() * 62,
        alpha: 0.032 + Math.random() * 0.052,
        color:
          i % 5 === 0
            ? '244, 63, 94'
            : i % 4 === 0
              ? '167, 139, 250'
              : i % 3 === 0
                ? '245, 158, 11'
                : i % 2 === 0
                  ? '52, 211, 153'
                  : '56, 189, 248',
      }));

      interface CosmicArc {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        life: number;
        maxLife: number;
        color: string;
        seed: number;
      }
      const arcs: CosmicArc[] = [];
      let nextArcSpawnAt = performance.now() + 1800;

      const spawnHorizonArc = (intense = false) => {
        const leftToRight = Math.random() > 0.5;
        const x1 = leftToRight ? width * 0.08 : width * 0.92;
        const y1 = height * (0.14 + Math.random() * 0.28);
        const x2 = leftToRight ? width * (0.38 + Math.random() * 0.35) : width * (0.25 + Math.random() * 0.35);
        const y2 = height * (0.22 + Math.random() * 0.56);
        const arcColors = ['125, 211, 252', '251, 191, 36', '244, 63, 94', '167, 139, 250', '52, 211, 153'];
        arcs.push({
          x1,
          y1,
          x2,
          y2,
          life: 0,
          maxLife: intense ? 0.52 : 0.38,
          color: arcColors[Math.floor(Math.random() * arcColors.length)],
          seed: Math.random() * 100,
        });
        if (arcs.length > 5) arcs.shift();
      };

      let pointerTargetX = 0;
      let pointerTargetY = 0;
      let pointerX = 0;
      let pointerY = 0;
      let activeSurfaceEl: HTMLElement | null = null;

      const clearSurfaceTilt = (el: HTMLElement | null) => {
        if (!el) return;
        el.style.setProperty('--vf-rx', '0deg');
        el.style.setProperty('--vf-ry', '0deg');
      };

      const onPointerMove = (e: PointerEvent) => {
        pointerTargetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
        pointerTargetY = (e.clientY / Math.max(1, height) - 0.5) * 2;

        // Delegated cursor-reactive spotlight & 2.5D tilt for every .vf-cosmic-surface card
        const target = e.target as HTMLElement | null;
        const surface = target?.closest('.vf-cosmic-surface') as HTMLElement | null;
        if (activeSurfaceEl && activeSurfaceEl !== surface) {
          clearSurfaceTilt(activeSurfaceEl);
        }
        activeSurfaceEl = surface;
        if (surface) {
          const rect = surface.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const lx = ((e.clientX - rect.left) / rect.width) * 100;
            const ly = ((e.clientY - rect.top) / rect.height) * 100;
            surface.style.setProperty('--vf-lx', `${lx.toFixed(1)}%`);
            surface.style.setProperty('--vf-ly', `${ly.toFixed(1)}%`);
            if (e.pointerType !== 'touch') {
              const nx = (e.clientX - rect.left) / rect.width - 0.5;
              const ny = (e.clientY - rect.top) / rect.height - 0.5;
              surface.style.setProperty('--vf-rx', `${(-ny * 3.4).toFixed(2)}deg`);
              surface.style.setProperty('--vf-ry', `${(nx * 3.4).toFixed(2)}deg`);
            }
          }
        }
      };

      const onPointerLeaveWindow = () => {
        clearSurfaceTilt(activeSurfaceEl);
        activeSurfaceEl = null;
      };

      window.addEventListener('pointermove', onPointerMove, {passive: true});
      window.addEventListener('pointercancel', onPointerLeaveWindow, {passive: true});

      let rafId = 0;
      let lastTs = performance.now();

      const drawFrame = (nowTs: number) => {
        const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
        lastTs = nowTs;

        if (document.hidden) {
          rafId = requestAnimationFrame(drawFrame);
          return;
        }

        const damp = 1 - Math.exp(-5.0 * dt);
        pointerX += (pointerTargetX - pointerX) * damp;
        pointerY += (pointerTargetY - pointerY) * damp;

        // Global 2.5D parallax offset shared across all living cosmic surfaces
        if (!reduced) {
          document.documentElement.style.setProperty('--vf-gx', `${(-pointerX * 8).toFixed(2)}px`);
          document.documentElement.style.setProperty('--vf-gy', `${(-pointerY * 6).toFixed(2)}px`);
        }

        if (warpBoostRef.current > 0.001) {
          if (warpBoostRef.current > 0.85 && arcs.length < 2 && !reduced) {
            spawnHorizonArc(true);
          }
          warpBoostRef.current *= Math.exp(-2.8 * dt);
        } else {
          warpBoostRef.current = 0;
        }

        if (!reduced && nowTs >= nextArcSpawnAt) {
          nextArcSpawnAt = nowTs + 3600 + Math.random() * 2800;
          spawnHorizonArc(false);
        }

        ctx.clearRect(0, 0, width, height);

        const cx = width * 0.5 + pointerX * 34;
        const cy = height * 0.48 + pointerY * 26;

        // Layer 1: Milky Way Diagonal Galactic Nebula with parallax & warp zoom
        if (galaxyLayer) {
          const zoom = 1.04 + warpBoostRef.current * 0.14;
          const gw = width * zoom;
          const gh = height * zoom;
          const gx = (width - gw) * 0.5 + pointerX * 20;
          const gy = (height - gh) * 0.5 + pointerY * 16;
          ctx.save();
          ctx.globalAlpha = 0.88 + warpBoostRef.current * 0.12;
          ctx.drawImage(galaxyLayer, gx, gy, gw, gh);
          ctx.restore();
        }

        {/* Layer 1B: True 3D Volumetric Shaded Planets with Specular Highlights & Orbital Rotation */}
        const magmaR = Math.max(92, Math.min(195, width * 0.14));
        const magmaX = width * 0.11 + pointerX * 16;
        const magmaY = height * 0.24 + pointerY * 14;
        
        // True 3D 3-point spherical gradient shading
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

        // Atmospheric 3D rim glow
        ctx.save();
        const magmaAtmosphere = ctx.createRadialGradient(magmaX, magmaY, magmaR * 0.9, magmaX, magmaY, magmaR * 1.25);
        magmaAtmosphere.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
        magmaAtmosphere.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = magmaAtmosphere;
        ctx.beginPath();
        ctx.arc(magmaX, magmaY, magmaR * 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Pulsing 3D tectonic lava fault lines
        const fissurePulse = 0.4 + 0.35 * Math.sin(nowTs * 0.0025);
        ctx.save();
        ctx.strokeStyle = `rgba(254, 240, 138, ${fissurePulse})`;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = '#F59E0B';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(magmaX - magmaR * 0.5, magmaY - magmaR * 0.3);
        ctx.quadraticCurveTo(magmaX - magmaR * 0.1, magmaY + magmaR * 0.1, magmaX + magmaR * 0.2, magmaY - magmaR * 0.1);
        ctx.quadraticCurveTo(magmaX + magmaR * 0.4, magmaY + magmaR * 0.3, magmaX + magmaR * 0.55, magmaY + magmaR * 0.15);
        ctx.stroke();
        ctx.restore();

        // Lower-right True 3D Dark Ringed Singularity Eclipse Planet
        const orbR = Math.max(82, Math.min(170, width * 0.12));
        const orbX = width * 0.89 + pointerX * 18;
        const orbY = height * 0.76 + pointerY * 16;
        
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

        // Multi-layered 3D Orbital Rings with accurate perspective tilt & rotation
        ctx.save();
        ctx.translate(orbX, orbY);
        ctx.rotate(-0.4 + nowTs * 0.00012);
        
        // Outer ring shadow cast on back of sphere
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#22D3EE';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbR * 1.75, orbR * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbR * 1.45, orbR * 0.3, 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Layer 2: Drifting multi-spectrum RGB nebula dust clouds
        for (let i = 0; i < dustMotes.length; i++) {
          const m = dustMotes[i];
          if (!reduced) {
            m.x += m.vx;
            m.y += m.vy;
            if (m.x < -80) m.x = width + 80;
            if (m.x > width + 80) m.x = -80;
            if (m.y < -80) m.y = height + 80;
          }
          const px = m.x + pointerX * 18;
          const py = m.y + pointerY * 18;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, m.r);
          grad.addColorStop(0, `rgba(${m.color}, ${m.alpha + warpBoostRef.current * 0.05})`);
          grad.addColorStop(1, `rgba(${m.color}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, m.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Layer 3: Luminous planetary horizon arc + twin opposing plasma corona
        ctx.save();
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.14 + warpBoostRef.current * 0.28})`;
        ctx.lineWidth = 1.4 + warpBoostRef.current * 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy + height * 0.2, width * 0.58, height * 0.17, -0.05, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.09 + warpBoostRef.current * 0.2})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy + height * 0.22, width * 0.54, height * 0.14, 0.04, 0, Math.PI);
        ctx.stroke();
        ctx.restore();

        // Layer 3B: Screen-wide cosmic anime energy strikes behind cards
        for (let i = arcs.length - 1; i >= 0; i--) {
          const a = arcs[i];
          a.life += dt;
          const p = a.life / a.maxLife;
          if (p >= 1) {
            arcs.splice(i, 1);
            continue;
          }
          const alpha = Math.sin(p * Math.PI) * 0.62;
          ctx.save();
          ctx.strokeStyle = `rgba(${a.color}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.0 * (1 - p * 0.4);
          ctx.beginPath();
          ctx.moveTo(a.x1, a.y1);
          const steps = 6;
          for (let s = 1; s < steps; s++) {
            const t = s / steps;
            const bx = a.x1 + (a.x2 - a.x1) * t + Math.sin(a.seed + s * 2.4) * 28;
            const by = a.y1 + (a.y2 - a.y1) * t + Math.cos(a.seed + s * 1.9) * 24;
            ctx.lineTo(bx, by);
          }
          ctx.lineTo(a.x2, a.y2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.7).toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }

        // Layer 4: 3D depth-projected starfield with aggressive anime warp streaks on route swaps
        const speedZ = reduced ? 0 : 34 + warpBoostRef.current * 1450;
        const focal = 450;

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const oldScreenX = cx + (s.x / s.z) * focal;
          const oldScreenY = cy + (s.y / s.z) * focal;

          s.z -= speedZ * dt;
          if (s.z <= 14) {
            s.x = (Math.random() - 0.5) * width * 1.7;
            s.y = (Math.random() - 0.5) * height * 1.7;
            s.z = 1150 + Math.random() * 160;
          }

          const sx = cx + (s.x / s.z) * focal;
          const sy = cy + (s.y / s.z) * focal;
          if (sx < -30 || sx > width + 30 || sy < -30 || sy > height + 30) continue;

          const depthRatio = 1 - Math.min(1, s.z / 1280);
          const twinkle = 0.72 + 0.28 * Math.sin(nowTs * 0.0024 + s.twinklePhase);
          const alpha = Math.min(0.96, (0.18 + depthRatio * 0.76) * twinkle);
          const rgb = STAR_COLORS[s.hue];

          if (warpBoostRef.current > 0.05 && !reduced) {
            ctx.strokeStyle = `rgba(${rgb}, ${Math.min(1, alpha * 1.1)})`;
            ctx.lineWidth = Math.max(1.0, s.size * (0.75 + depthRatio * 1.3));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(oldScreenX, oldScreenY);
            ctx.lineTo(sx, sy);
            ctx.stroke();
          } else {
            const radius = Math.max(0.6, s.size * (0.5 + depthRatio * 1.05));
            ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (!reduced) {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      if (reduced) {
        drawFrame(performance.now());
      } else {
        rafId = requestAnimationFrame(drawFrame);
      }

      return () => {
        uninstallAudioUnlock();
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointercancel', onPointerLeaveWindow);
      };
    }, []);

    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-screen scale-105"
          src="/assets/aistudio/hailuo-03_i_want_this_for_my_website_and_app_interface_or_page_with3D_cosmic_creator_world-0_a6041ff5.mp4"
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
