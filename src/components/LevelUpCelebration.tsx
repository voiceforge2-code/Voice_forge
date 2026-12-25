import React, {useEffect} from 'react';
import {Award, Sparkles, TrendingUp, X} from 'lucide-react';

export interface LevelUpEvent {
  prevLevel: number;
  newLevel: number;
  prevRank: string;
  newRank: string;
  totalXp: number;
  isRankUp: boolean;
}

interface LevelUpCelebrationProps {
  event: LevelUpEvent | null;
  onDismiss: () => void;
}

function playLevelUpChime(isRankUp: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = isRankUp ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = 0.12;
    master.connect(ctx.destination);
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.8, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 900);
  } catch {
    // Ignore blocked audio context
  }
}

export const LevelUpCelebration: React.FC<LevelUpCelebrationProps> = ({event, onDismiss}) => {
  useEffect(() => {
    if (!event) return;
    playLevelUpChime(event.isRankUp);
    const timer = window.setTimeout(onDismiss, 5500);
    return () => window.clearTimeout(timer);
  }, [event, onDismiss]);

  if (!event) return null;

  const xpIntoLevel = event.totalXp % 250;
  const pct = Math.max(8, Math.min(100, Math.round((xpIntoLevel / 250) * 100)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-16 z-50 flex justify-center px-4 pointer-events-none"
    >
      <div className="vf-levelup-card pointer-events-auto relative w-full max-w-md rounded-2xl border border-amber-400/55 bg-[#090E1A]/95 p-4 sm:p-5 shadow-2xl shadow-amber-500/20 backdrop-blur-md">
        <div className="vf-levelup-ring" aria-hidden="true" />
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <div className="vf-levelup-badge flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-br from-amber-400/30 via-cyan-400/20 to-violet-500/30 text-amber-200">
            {event.isRankUp ? <Award className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
                <TrendingUp className="w-3 h-3" />
                <span>{event.isRankUp ? 'Rank & Level Up' : 'Level Up'}</span>
              </span>
              <span className="font-mono text-xs font-bold text-cyan-300 tabular-nums">
                LV {event.prevLevel} → LV {event.newLevel}
              </span>
            </div>

            <div className="text-base font-extrabold text-white leading-tight">
              {event.newRank}
            </div>

            <div className="space-y-1 pt-0.5">
              <div className="flex justify-between text-[11px] font-mono text-slate-300 tabular-nums">
                <span>{event.totalXp} XP</span>
                <span>{250 - xpIntoLevel} XP → LV {event.newLevel + 1}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400 transition-all duration-700"
                  style={{width: `${pct}%`}}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
