import React, {useId} from 'react';

interface BrandEmblemProps {
  className?: string;
}

/**
 * Dual-wave intertwined cyan & golden-amber luminous studio emblem for Voice & Dub Forge.
 */
export const BrandEmblem: React.FC<BrandEmblemProps> = ({className = 'h-8 w-8 sm:h-9 sm:w-9'}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `vdf-bg-${uid}`;
  const cyanWaveId = `vdf-cyan-${uid}`;
  const amberWaveId = `vdf-amber-${uid}`;
  const crossWaveId = `vdf-cross-${uid}`;
  const borderId = `vdf-border-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} shrink-0 drop-shadow-[0_0_10px_rgba(0,229,255,0.28)]`}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E172A" />
          <stop offset="55%" stopColor="#090D18" />
          <stop offset="100%" stopColor="#161124" />
        </linearGradient>
        <linearGradient id={borderId} x1="4" y1="8" x2="60" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FF9100" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id={cyanWaveId} x1="8" y1="22" x2="36" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient id={amberWaveId} x1="28" y1="20" x2="56" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="48%" stopColor="#FFB300" />
          <stop offset="100%" stopColor="#FF9100" />
        </linearGradient>
        <linearGradient id={crossWaveId} x1="8" y1="32" x2="56" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="50%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#FF9100" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${bgId})`} stroke={`url(#${borderId})`} strokeWidth="1.6" />

      {/* Ambient cyan & amber studio glow halos */}
      <circle cx="21" cy="32" r="12" fill="#00E5FF" fillOpacity="0.12" />
      <circle cx="43" cy="32" r="12" fill="#FF9100" fillOpacity="0.12" />

      {/* Outer intertwined cyan & amber wave envelope */}
      <path
        d="M8 32C14 32 17 17 23.5 17C29.5 17 31 32 32 32C33 32 34.5 15 41.5 15C48 15 50 32 56 32"
        stroke={`url(#${amberWaveId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M8 32C14 32 17 47 23.5 47C29.5 47 31 32 32 32C33 32 34.5 46 41.5 46C48 46 50 32 56 32"
        stroke={`url(#${cyanWaveId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />

      {/* Inner harmonic audio pulse wave */}
      <path
        d="M11 32C13.5 27.5 15.5 36.5 18 28.5C20.5 21 22.5 41 25 32C27.5 25 29.5 38 32 32C34.5 26 36.5 39 39 32C41.5 23 43.5 42 46 34.5C48.5 27.5 50.5 35.5 53 32"
        stroke={`url(#${crossWaveId})`}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Left (Voice - Cyan) & Right (Dub - Amber) acoustic resonance arcs */}
      <path d="M25.5 26.5C27.2 28.5 27.2 35.5 25.5 37.5" stroke="#00E5FF" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M38.5 26.5C36.8 28.5 36.8 35.5 38.5 37.5" stroke="#FFB300" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

interface BrandLockupProps {
  compact?: boolean;
  showSubline?: boolean;
}

export const BrandLockup: React.FC<BrandLockupProps> = ({compact = false, showSubline = true}) => {
  return (
    <span className="inline-flex items-center gap-2.5 min-w-0">
      <BrandEmblem className={compact ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-8 w-8 sm:h-9 sm:w-9'} />
      <span className="flex flex-col leading-none text-left min-w-0">
        <span
          className={`inline-flex items-baseline gap-1 font-extrabold tracking-wide whitespace-nowrap ${
            compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
          }`}
        >
          <span className="text-cyan-50 drop-shadow-[0_0_8px_rgba(0,229,255,0.45)]">
            Voice &amp; Dub
          </span>
          <span className="text-[#FFB300] drop-shadow-[0_0_10px_rgba(255,145,0,0.55)]">
            Forge
          </span>
        </span>
        {showSubline && (
          <span className="hidden sm:block text-[9px] vf-font-montserrat font-bold tracking-[0.24em] uppercase text-slate-400 mt-0.5 whitespace-nowrap">
            AI VOCAL STUDIO
          </span>
        )}
      </span>
    </span>
  );
};
