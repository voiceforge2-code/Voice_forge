import React, {useCallback, useEffect, useId, useRef, useState} from 'react';

export type OrbitalIconId =
  | 'home'
  | 'studio'
  | 'voice'
  | 'video'
  | 'drill'
  | 'arena'
  | 'progress'
  | 'guides'
  | 'settings'
  | 'random'
  | 'custom'
  | 'paste'
  | 'mic'
  | 'audio'
  | 'film'
  | 'stems'
  | 'fx'
  | 'lipsync'
  | 'captions'
  | 'projects'
  | 'genre';

export type VfxTone = 'ice' | 'amber' | 'cyan' | 'emerald';

interface VfxPulse {
  id: number;
  xPct: number;
  yPct: number;
  tone: VfxTone;
}

const TONE_HEX: Record<VfxTone, {ring: string; glow: string; spark: string}> = {
  ice: {ring: 'rgba(186, 230, 253, 0.85)', glow: 'rgba(56, 189, 248, 0.35)', spark: '#BAE6FD'},
  amber: {ring: 'rgba(253, 230, 138, 0.9)', glow: 'rgba(245, 158, 11, 0.4)', spark: '#FCD34D'},
  cyan: {ring: 'rgba(165, 243, 252, 0.88)', glow: 'rgba(34, 211, 238, 0.36)', spark: '#67E8F9'},
  emerald: {ring: 'rgba(167, 243, 208, 0.85)', glow: 'rgba(52, 211, 153, 0.34)', spark: '#6EE7B7'},
};

const SPARK_VECTORS = [
  {tx: '-30px', ty: '-18px'},
  {tx: '32px', ty: '-16px'},
  {tx: '-26px', ty: '20px'},
  {tx: '28px', ty: '18px'},
  {tx: '0px', ty: '-26px'},
  {tx: '0px', ty: '24px'},
];

export function useInteractionVfx(defaultTone: VfxTone = 'amber') {
  const [pulses, setPulses] = useState<VfxPulse[]>([]);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(0);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const triggerVfx = useCallback(
    (e?: React.MouseEvent<HTMLElement>, overrideTone?: VfxTone) => {
      let xPct = 50;
      let yPct = 50;
      if (e && e.currentTarget) {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && e.clientX > 0) {
          xPct = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
          yPct = Math.min(88, Math.max(12, ((e.clientY - rect.top) / rect.height) * 100));
        }
      }
      const id = ++seqRef.current;
      const tone = overrideTone || defaultTone;
      setPulses((prev) => [...prev.slice(-2), {id, xPct, yPct, tone}]);
      const timer = window.setTimeout(() => {
        setPulses((prev) => prev.filter((p) => p.id !== id));
      }, 540);
      timersRef.current.push(timer);
    },
    [defaultTone],
  );

  return {pulses, triggerVfx};
}

export const InteractionVfxLayer: React.FC<{pulses: VfxPulse[]}> = ({pulses}) => {
  if (pulses.length === 0) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      {pulses.map((p) => {
        const palette = TONE_HEX[p.tone];
        return (
          <React.Fragment key={p.id}>
            {/* Directional light sheen */}
            <span
              className="vf-vfx-sheen absolute inset-y-0 left-0 w-1/2"
              style={{
                background: `linear-gradient(90deg, transparent, ${palette.glow}, rgba(255,255,255,0.28), transparent)`,
              }}
            />
            {/* Expanding inner + outer anime sonic shockwaves */}
            <span
              className="vf-vfx-shockwave absolute h-12 w-12 rounded-full border-2"
              style={{
                left: `${p.xPct}%`,
                top: `${p.yPct}%`,
                borderColor: '#FFFFFF',
                boxShadow: `0 0 14px ${palette.glow}`,
              }}
            />
            <span
              className="vf-vfx-shockwave-outer absolute h-14 w-14 rounded-full border"
              style={{
                left: `${p.xPct}%`,
                top: `${p.yPct}%`,
                borderColor: palette.ring,
                boxShadow: `0 0 18px ${palette.glow}`,
              }}
            />
            {/* High-contrast horizontal plasma energy wave */}
            <span
              className="vf-vfx-wavepulse absolute h-1 w-24 rounded-full"
              style={{
                left: `${p.xPct}%`,
                top: `${p.yPct}%`,
                background: `linear-gradient(90deg, transparent, ${palette.ring}, #FFFFFF, ${palette.ring}, transparent)`,
                boxShadow: `0 0 12px ${palette.ring}`,
              }}
            />
            {/* Diagonal anime slash flare */}
            <span
              className="vf-vfx-slash absolute h-0.5 w-20 rounded-full"
              style={
                {
                  left: `${p.xPct}%`,
                  top: `${p.yPct}%`,
                  background: `linear-gradient(90deg, transparent, #FFFFFF, ${palette.spark}, transparent)`,
                  '--slash-deg': '-26deg',
                } as React.CSSProperties
              }
            />
            {/* 6 crisp orbital ember sparks */}
            {SPARK_VECTORS.map((vec, idx) => (
              <span
                key={idx}
                className="vf-vfx-spark absolute h-1.5 w-1.5 rounded-full"
                style={
                  {
                    left: `${p.xPct}%`,
                    top: `${p.yPct}%`,
                    backgroundColor: idx % 2 === 0 ? '#FFFFFF' : palette.spark,
                    boxShadow: `0 0 6px ${palette.spark}`,
                    '--tx': vec.tx,
                    '--ty': vec.ty,
                  } as React.CSSProperties
                }
              />
            ))}
          </React.Fragment>
        );
      })}
    </span>
  );
};

interface Orbital3DIconProps {
  id: OrbitalIconId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  className?: string;
}

const ICON_TONE: Record<OrbitalIconId, {primary: string; rim: string; core: string}> = {
  home: {primary: '#93C5FD', rim: '#E0F2FE', core: '#1D4ED8'},
  studio: {primary: '#7DD3FC', rim: '#E0F2FE', core: '#0369A1'},
  voice: {primary: '#38BDF8', rim: '#CFFAFE', core: '#0E7490'},
  video: {primary: '#F59E0B', rim: '#FEF3C7', core: '#92400E'},
  drill: {primary: '#FBBF24', rim: '#FEF3C7', core: '#B45309'},
  arena: {primary: '#F59E0B', rim: '#FDE68A', core: '#78350F'},
  progress: {primary: '#34D399', rim: '#D1FAE5', core: '#047857'},
  guides: {primary: '#94A3B8', rim: '#F1F5F9', core: '#334155'},
  settings: {primary: '#CBD5E1', rim: '#F8FAFC', core: '#334155'},
  random: {primary: '#FBBF24', rim: '#FEF3C7', core: '#92400E'},
  custom: {primary: '#38BDF8', rim: '#E0F2FE', core: '#075985'},
  paste: {primary: '#34D399', rim: '#D1FAE5', core: '#065F46'},
  mic: {primary: '#F87171', rim: '#FEE2E2', core: '#991B1B'},
  audio: {primary: '#38BDF8', rim: '#BAE6FD', core: '#0369A1'},
  film: {primary: '#F59E0B', rim: '#FDE68A', core: '#78350F'},
  stems: {primary: '#34D399', rim: '#D1FAE5', core: '#065F46'},
  fx: {primary: '#FBBF24', rim: '#FEF3C7', core: '#78350F'},
  lipsync: {primary: '#7DD3FC', rim: '#E0F2FE', core: '#0369A1'},
  captions: {primary: '#CBD5E1', rim: '#F8FAFC', core: '#334155'},
  projects: {primary: '#F59E0B', rim: '#FEF3C7', core: '#78350F'},
  genre: {primary: '#F59E0B', rim: '#FDE68A', core: '#92400E'},
};

export function usePointerTilt3D(maxDeg = 6) {
  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const lx = ((e.clientX - rect.left) / rect.width) * 100;
      const ly = ((e.clientY - rect.top) / rect.height) * 100;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty('--vf-lx', `${lx.toFixed(1)}%`);
      el.style.setProperty('--vf-ly', `${ly.toFixed(1)}%`);
      el.style.setProperty('--vf-rx', `${(-ny * maxDeg * 2).toFixed(2)}deg`);
      el.style.setProperty('--vf-ry', `${(nx * maxDeg * 2).toFixed(2)}deg`);
    },
    [maxDeg],
  );

  const onPointerLeave = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--vf-rx', '0deg');
    el.style.setProperty('--vf-ry', '0deg');
  }, []);

  return {onPointerMove, onPointerLeave};
}

export const Orbital3DIcon: React.FC<Orbital3DIconProps> = React.memo(({
  id,
  size = 'sm',
  active = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const palette = ICON_TONE[id];
  const dim =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'sm'
        ? 'w-5 h-5'
        : size === 'md'
          ? 'w-8 h-8'
          : 'w-14 h-14 sm:w-16 sm:h-16';

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`vf-icon-living ${dim} shrink-0 drop-shadow-[0_3px_5px_rgba(0,0,0,0.65)] ${className}`}
    >
      <defs>
        <radialGradient id={`${uid}-housing`} cx="32%" cy="26%" r="76%">
          <stop offset="0%" stopColor={active ? '#2B364E' : '#1E273B'} />
          <stop offset="65%" stopColor="#0C111D" />
          <stop offset="100%" stopColor="#04060B" />
        </radialGradient>
        <radialGradient id={`${uid}-sphere`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={palette.rim} stopOpacity="0.95" />
          <stop offset="42%" stopColor={palette.primary} stopOpacity="0.88" />
          <stop offset="80%" stopColor={palette.core} stopOpacity="0.92" />
          <stop offset="100%" stopColor="#050811" />
        </radialGradient>
        <linearGradient id={`${uid}-ring`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.rim} stopOpacity="0.95" />
          <stop offset="50%" stopColor={palette.primary} stopOpacity="0.8" />
          <stop offset="100%" stopColor={palette.core} stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {/* Machined 3D beveled obsidian tile backing */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="15"
        fill={`url(#${uid}-housing)`}
        stroke={active ? palette.primary : 'rgba(255,255,255,0.18)'}
        strokeWidth={active ? '2' : '1.4'}
      />
      {/* Top specular bevel arc */}
      <path
        d="M 16 6.5 H 48"
        stroke="rgba(255,255,255,0.34)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Motif per studio/tool identity with living orbital layers */}
      {id === 'studio' || id === 'drill' || id === 'random' ? (
        /* Event-horizon gravitational sphere + tilted luminous accretion ring */
        <g>
          <g className="vf-orbit-spin">
            <ellipse
              cx="32"
              cy="33"
              rx="22"
              ry="7.5"
              transform="rotate(-14 32 33)"
              fill="none"
              stroke={`url(#${uid}-ring)`}
              strokeWidth="2.4"
            />
            <circle cx="52" cy="28" r="2.2" fill={palette.rim} />
          </g>
          <circle
            cx="32"
            cy="32"
            r="10.5"
            fill="#04060C"
            stroke={palette.rim}
            strokeWidth="1.6"
            className="vf-core-breathe"
          />
          <g className="vf-orbit-reverse">
            <ellipse
              cx="32"
              cy="33"
              rx="15.5"
              ry="4.5"
              transform="rotate(-14 32 33)"
              fill="none"
              stroke={palette.rim}
              strokeWidth="1.1"
              opacity="0.72"
            />
          </g>
          <circle cx="28.5" cy="28" r="2.6" fill={palette.rim} opacity="0.85" className="vf-core-breathe" />
        </g>
      ) : id === 'voice' || id === 'audio' || id === 'mic' ? (
        /* Concentric acoustic ripple sphere + 3D harmonic waveform bar */
        <g>
          <circle
            cx="32"
            cy="32"
            r="19"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1.3"
            strokeDasharray="6 4"
            opacity="0.5"
            className="vf-orbit-spin"
          />
          <circle
            cx="32"
            cy="32"
            r="13.5"
            fill="none"
            stroke={palette.rim}
            strokeWidth="1.5"
            opacity="0.7"
            className="vf-orbit-reverse"
          />
          <circle cx="32" cy="32" r="7.5" fill={`url(#${uid}-sphere)`} className="vf-core-breathe" />
          <path
            d="M 13 32 H 19 L 23 23 L 28 41 L 33 19 L 38 42 L 43 26 L 46 32 H 51"
            fill="none"
            stroke={palette.rim}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : id === 'video' || id === 'film' || id === 'lipsync' ? (
        /* Tilted dual-axis orbital prism + sculpted play lens */
        <g>
          <g className="vf-orbit-spin">
            <ellipse
              cx="32"
              cy="32"
              rx="21"
              ry="9"
              transform="rotate(24 32 32)"
              fill="none"
              stroke={`url(#${uid}-ring)`}
              strokeWidth="2"
            />
            <circle cx="13" cy="24" r="1.9" fill={palette.rim} />
          </g>
          <g className="vf-orbit-reverse">
            <ellipse
              cx="32"
              cy="32"
              rx="21"
              ry="9"
              transform="rotate(-24 32 32)"
              fill="none"
              stroke="rgba(125,211,252,0.55)"
              strokeWidth="1.4"
            />
          </g>
          <circle cx="32" cy="32" r="10.5" fill={`url(#${uid}-sphere)`} className="vf-core-breathe" />
          <polygon points="29.5,27.2 38,32 29.5,36.8" fill="#090C12" />
        </g>
      ) : id === 'stems' || id === 'fx' || id === 'custom' ? (
        /* Faceted 3D layered metallic prisms */
        <g>
          <polygon
            points="32,14 48,22 32,30 16,22"
            fill={`url(#${uid}-sphere)`}
            stroke={palette.rim}
            strokeWidth="1.2"
            className="vf-core-breathe"
          />
          <polygon
            points="16,32 32,40 48,32 32,27"
            fill={palette.primary}
            opacity="0.72"
          />
          <polygon
            points="16,41 32,49 48,41 32,36"
            fill={palette.core}
            stroke={palette.primary}
            strokeWidth="1.1"
          />
          <circle cx="32" cy="32" r="20" fill="none" stroke={palette.rim} strokeDasharray="3 7" strokeWidth="1" opacity="0.45" className="vf-orbit-spin" />
        </g>
      ) : id === 'arena' ? (
        /* Crossed metallic orbital blades + gold core */
        <g>
          <circle cx="32" cy="32" r="18.5" fill="none" stroke={palette.primary} strokeDasharray="8 5" strokeWidth="1.4" opacity="0.6" className="vf-orbit-spin" />
          <path d="M 20 44 L 44 20 M 44 44 L 20 20" stroke={palette.rim} strokeWidth="3" strokeLinecap="round" className="vf-orbit-reverse" />
          <circle cx="32" cy="32" r="6.8" fill={`url(#${uid}-sphere)`} stroke={palette.rim} strokeWidth="1.2" className="vf-core-breathe" />
        </g>
      ) : id === 'progress' || id === 'genre' ? (
        /* 3D stepped ascending prisms + peak orbital star */
        <g>
          <circle cx="32" cy="32" r="20" fill="none" stroke={palette.primary} strokeDasharray="4 6" strokeWidth="1" opacity="0.4" className="vf-orbit-spin" />
          <rect x="15" y="36" width="8" height="12" rx="2" fill={palette.core} stroke={palette.primary} strokeWidth="1" />
          <rect x="28" y="27" width="8" height="21" rx="2" fill={palette.primary} stroke={palette.rim} strokeWidth="1" />
          <rect x="41" y="17" width="8" height="31" rx="2" fill={`url(#${uid}-sphere)`} stroke={palette.rim} strokeWidth="1.1" className="vf-core-breathe" />
        </g>
      ) : id === 'home' ? (
        /* Faceted architectural studio dome / portal keystone */
        <g>
          <polygon
            points="32,14 48,27 44,47 20,47 16,27"
            fill="none"
            stroke={`url(#${uid}-ring)`}
            strokeWidth="2.2"
            strokeLinejoin="round"
            className="vf-orbit-reverse"
          />
          <circle cx="32" cy="33" r="7.8" fill={`url(#${uid}-sphere)`} className="vf-core-breathe" />
        </g>
      ) : (
        /* Sculpted 3D metallic ring / lens emblem for paste, captions, projects, guides, settings */
        <g>
          <circle
            cx="32"
            cy="32"
            r="16.5"
            fill="none"
            stroke={`url(#${uid}-ring)`}
            strokeDasharray="16 5"
            strokeWidth="2.2"
            className="vf-orbit-spin"
          />
          <circle cx="32" cy="32" r="8.5" fill={`url(#${uid}-sphere)`} className="vf-core-breathe" />
          <circle cx="29" cy="29" r="2.2" fill="#FFFFFF" opacity="0.85" />
        </g>
      )}
    </svg>
  );
});

interface Tactile3DButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: OrbitalIconId;
  iconSize?: 'xs' | 'sm' | 'md';
  variant?: 'dark' | 'amber' | 'active';
  vfxTone?: VfxTone;
  children: React.ReactNode;
}

export const Tactile3DButton: React.FC<Tactile3DButtonProps> = ({
  icon,
  iconSize = 'sm',
  variant = 'dark',
  vfxTone,
  className = '',
  onClick,
  onPointerMove,
  onPointerLeave,
  children,
  ...rest
}) => {
  const tone: VfxTone = vfxTone || (variant === 'amber' || variant === 'active' ? 'amber' : 'ice');
  const {pulses, triggerVfx} = useInteractionVfx(tone);
  const tilt = usePointerTilt3D(5.5);

  const surfaceClass =
    variant === 'amber'
      ? 'vf-3d-key-amber text-slate-950 font-semibold'
      : variant === 'active'
        ? 'vf-3d-key border-amber-400/75 text-amber-300 font-semibold'
        : 'vf-3d-key text-slate-200 hover:text-white';

  return (
    <button
      {...rest}
      onPointerMove={(e) => {
        tilt.onPointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        tilt.onPointerLeave(e);
        onPointerLeave?.(e);
      }}
      onClick={(e) => {
        triggerVfx(e);
        onClick?.(e);
      }}
      className={`group ${surfaceClass} ${className}`}
    >
      {icon && <Orbital3DIcon id={icon} size={iconSize} active={variant !== 'dark'} />}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
      <InteractionVfxLayer pulses={pulses} />
    </button>
  );
};
