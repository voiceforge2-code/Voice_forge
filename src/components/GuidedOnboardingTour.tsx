import React, {useState} from 'react';
import {ArrowRight, Compass, X} from 'lucide-react';
import type {AppTab} from './Header';
import {MAX_ONBOARDING_OPENS} from '../utils/gateAndStorage';

interface GuidedOnboardingTourProps {
  visitCount: number;
  isOpen: boolean;
  onNavigate: (tab: AppTab) => void;
  onClose: () => void;
  onSkipForever: () => void;
}

const TOUR_STEPS: Array<{
  title: string;
  desc: string;
  targetTab: AppTab;
  actionLabel: string;
}> = [
  {
    title: 'Step 1 · Pick Your Flow',
    desc: 'Choose Creator Studio if you only want Dubbing & Editing, or Practice & Learn for AI Drills, Arena & Exercises.',
    targetTab: 'home',
    actionLabel: 'Stay on Home',
  },
  {
    title: 'Step 2 · Record Your Voice',
    desc: 'Head to Dubbing Studio to record your voiceover or follow timed practice lines.',
    targetTab: 'studio',
    actionLabel: 'Go to Dubbing',
  },
  {
    title: 'Step 3 · Polish in Voice Editor',
    desc: 'Clean noise, tune pitch/EQ, or load your personal Default FX presets.',
    targetTab: 'voice_editor',
    actionLabel: 'Go to Voice Editor',
  },
  {
    title: 'Step 4 · Mix & Export Video',
    desc: 'Open Video Editor to align timing with Auto Voice Timing / Audio Sync, add SFX/BGM, and export .WebM.',
    targetTab: 'video_editor',
    actionLabel: 'Go to Video Editor',
  },
];

export const GuidedOnboardingTour: React.FC<GuidedOnboardingTourProps> = ({
  visitCount,
  isOpen,
  onNavigate,
  onClose,
  onSkipForever,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  if (!isOpen) return null;

  const step = TOUR_STEPS[stepIdx] || TOUR_STEPS[0];

  return (
    <div
      role="dialog"
      aria-label="Practice Mode Guided Tour"
      className="fixed bottom-16 md:bottom-5 right-4 left-4 sm:left-auto z-50 sm:w-[370px] rounded-2xl border border-amber-400/50 bg-[#080D1A]/95 p-4 shadow-2xl backdrop-blur-md space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
          <Compass className="w-3.5 h-3.5" />
          <span>Quick Start Guide · Visit {visitCount}/{MAX_ONBOARDING_OPENS}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close guide"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1">
        <h3 className="text-sm font-bold text-white">{step.title}</h3>
        <p className="text-xs text-slate-300 leading-relaxed">{step.desc}</p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onSkipForever}
          className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline"
        >
          Don&apos;t show again
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate(step.targetTab)}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-2.5 py-1.5 text-[11px] font-bold text-cyan-100"
          >
            <span>{step.actionLabel}</span>
          </button>

          {stepIdx < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-[11px] font-extrabold text-[#05070E]"
            >
              <span>Next</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-emerald-400 hover:bg-emerald-300 px-3 py-1.5 text-[11px] font-extrabold text-[#05070E]"
            >
              Finish
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
