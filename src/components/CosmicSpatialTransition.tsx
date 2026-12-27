import React, {useEffect, useRef, useState} from 'react';

export const BLACK_HOLE_TRANSITION_MS = 1500;
export const BLACK_HOLE_SWAP_DELAY_MS = 280;

export function getRouteStageClass(hasRevealed: boolean): string {
  return hasRevealed ? 'vf-blackhole-stage' : '';
}

/**
 * Lightweight 1.5-second (0.75s White + 0.75s Black) fullscreen route transition.
 * Zero heavy images, zero scale transforms, and zero audio decoding lag.
 */
export const CosmicRouteTransitionLayer: React.FC<{
  transitionSeq: number;
  onComplete?: () => void;
}> = React.memo(({transitionSeq, onComplete}) => {
  const [activePulseId, setActivePulseId] = useState<number | null>(null);
  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (transitionSeq <= 0) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setActivePulseId(null);
      onCompleteRef.current?.();
      return;
    }

    const id = ++seqRef.current;
    setActivePulseId(id);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (seqRef.current === id) {
        setActivePulseId(null);
        onCompleteRef.current?.();
      }
    }, BLACK_HOLE_TRANSITION_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [transitionSeq]);

  const animClass =
    activePulseId === null
      ? 'vf-blackhole-overlay--idle'
      : activePulseId % 2 === 0
        ? 'vf-blackhole-overlay--run-a'
        : 'vf-blackhole-overlay--run-b';

  return <div aria-hidden="true" className={`vf-blackhole-overlay ${animClass}`} />;
});
