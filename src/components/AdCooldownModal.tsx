import React, {useEffect, useState} from 'react';
import {
  AD_COOLDOWN_SECONDS,
  ENABLE_AD_COOLDOWN,
} from '../config/adConfig';

interface AdCooldownModalProps {
  isOpen: boolean;
  onComplete: () => void;
}

/**
 * Optional 30-second cooldown gate modal.
 * Strictly inert while `ENABLE_AD_COOLDOWN` is `false` so zero pop-ups or
 * blocking timers appear during Google AdSense policy review.
 */
export const AdCooldownModal: React.FC<AdCooldownModalProps> = ({
  isOpen,
  onComplete,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(AD_COOLDOWN_SECONDS);

  useEffect(() => {
    if (!ENABLE_AD_COOLDOWN || !isOpen) return;
    setSecondsLeft(AD_COOLDOWN_SECONDS);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, onComplete]);

  if (!ENABLE_AD_COOLDOWN || !isOpen) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export cooldown notice"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0B101C] p-6 text-center space-y-3 shadow-2xl">
        <h3 className="text-lg font-bold text-white">Preparing Your Studio Export</h3>
        <p className="text-xs text-slate-300">
          Your download unlocks automatically in{' '}
          <span className="font-bold text-amber-300">{secondsLeft}s</span>.
        </p>
      </div>
    </div>
  );
};
