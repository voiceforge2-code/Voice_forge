import React, {useCallback, useEffect, useRef, useState} from 'react';
import {cosmicAudio, type CosmicAudioSignature} from '../utils/cosmicAudioEngine';
import {getDeviceProfile} from '../utils/deviceProfile';

export type CosmicSignature = CosmicAudioSignature;

export const BLACK_HOLE_TRANSITION_VIDEO =
  '/assets/aistudio/hailuo-03_Flat_2D_illustration_of_a_spiral_galaxy_seen_from_directly_above_vector-style_co-0_f227e508.mp4';

export const BLACK_HOLE_TRANSITION_POSTER = '/assets/blackhole-frame0.jpg';

export const BLACK_HOLE_TRANSITION_MS = 4000;
export const BLACK_HOLE_SWAP_DELAY_MS = 280;
const BLACK_HOLE_PLAYBACK_RATE = 5.166667 / (BLACK_HOLE_TRANSITION_MS / 1000);

/**
 * Lightweight containment class for the route container after an interactive swap.
 * Avoids continuous full-page 3D perspective transforms under the opaque overlay.
 */
export function getRouteStageClass(hasRevealed: boolean): string {
  return hasRevealed ? 'vf-blackhole-stage' : '';
}

/**
 * Single Unified 4.0-Second (4000ms) Black Hole 2D-to-3D Transition Overlay.
 * - Permanently mounted & pre-warmed poster + <video preload="auto"> (zero media cold-start hitch).
 * - Uses alternating GPU-only keyframes (transform + opacity) so every click restarts cleanly
 *   at frame 0 without destroying the <video> element.
 * - Opaque #05070E cosmic backdrop guarantees zero blank frames across 0..4000ms.
 */
export const CosmicRouteTransitionLayer: React.FC<{
  transitionSeq: number;
  onComplete?: () => void;
}> = React.memo(({transitionSeq, onComplete}) => {
  const [activePulseId, setActivePulseId] = useState<number | null>(null);
  const seqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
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
    // Never run on initial page boot (transitionSeq === 0)
    if (transitionSeq <= 0) return;

    clearPendingTransition(true);

    const isLowEnd = getDeviceProfile().isLowEnd;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setActivePulseId(null);
      onCompleteRef.current?.();
      return;
    }
    void isLowEnd;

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

  // Synchronize 5.1667s galaxy-to-singularity MP4 smoothly across exact 4000ms (1.2917x hardware rate)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (activePulseId === null) {
      try {
        if (!video.paused) video.pause();
        if (video.currentTime > 0.05) video.currentTime = 0;
      } catch {
        // ignore media element idle reset errors
      }
      return;
    }

    try {
      video.playbackRate = BLACK_HOLE_PLAYBACK_RATE;
      if (video.currentTime > 0.05) {
        video.currentTime = 0;
      }
      void video.play().catch(() => {});
    } catch {
      // ignore media playback errors
    }

    return () => {
      try {
        if (!video.paused) video.pause();
      } catch {
        // ignore media element teardown errors
      }
    };
  }, [activePulseId]);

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
      <video
        ref={videoRef}
        src={BLACK_HOLE_TRANSITION_VIDEO}
        poster={BLACK_HOLE_TRANSITION_POSTER}
        muted
        playsInline
        preload={getDeviceProfile().isLowEnd ? 'metadata' : 'auto'}
        className="vf-blackhole-video"
      />
    </div>
  );
});

