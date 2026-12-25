import React, {useCallback, useEffect, useRef, useState} from 'react';
import {cosmicAudio, type CosmicAudioSignature} from '../utils/cosmicAudioEngine';

export type CosmicSignature = CosmicAudioSignature;

export const BLACK_HOLE_TRANSITION_POSTER = '/assets/blackhole-frame0.jpg';

export const BLACK_HOLE_TRANSITION_MS = 4000;
export const BLACK_HOLE_SWAP_DELAY_MS = 280;

export function getRouteStageClass(hasRevealed: boolean): string {
  return hasRevealed ? 'vf-blackhole-stage' : '';
}

export const CosmicRouteTransitionLayer: React.FC<{
  transitionSeq: number;
  onComplete?: () => void;
}> = React.memo(({transitionSeq, onComplete}) => {
  const [activePulseId, setActivePulseId] = useState<number | null>(null);
  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const clearPendingTransition = useCallback((immediateAudioStop: boolean) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    cosmicAudio.stopTransitionCue(immediateAudioStop);
  }, []);

  useEffect(() => {
    if (transitionSeq <= 0) return;

    clearPendingTransition(true);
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
    cosmicAudio.playTransitionCue('singularity');

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (seqRef.current === id) {
        cosmicAudio.stopTransitionCue(false);
        setActivePulseId(null);
        onCompleteRef.current?.();
      }
    }, BLACK_HOLE_TRANSITION_MS);

    return () => {
      clearPendingTransition(true);
    };
  }, [transitionSeq, clearPendingTransition]);

  const animClass =
    activePulseId === null
      ? 'vf-blackhole-overlay--idle'
      : activePulseId % 2 === 0
        ? 'vf-blackhole-overlay--run-a'
        : 'vf-blackhole-overlay--run-b';

  return (
    <div aria-hidden="true" className={`vf-blackhole-overlay ${animClass}`}>
      <img
        src={BLACK_HOLE_TRANSITION_POSTER}
        alt=""
        decoding="async"
        loading="eager"
        className="vf-blackhole-video"
      />
    </div>
  );
});

