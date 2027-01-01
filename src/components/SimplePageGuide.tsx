import React, {useEffect, useState} from 'react';
import {ChevronDown, ChevronUp} from 'lucide-react';

export interface SimpleStepItem {
  num: number;
  label: string;
  hint?: string;
  active?: boolean;
}

interface SimpleStepStripProps {
  steps: SimpleStepItem[];
  modeHint?: string;
  className?: string;
}

export const SimpleStepStrip: React.FC<SimpleStepStripProps> = ({
  steps,
  modeHint,
  className = '',
}) => {
  if (!steps.length) return null;
  return (
    <div
      className={`rounded-xl border border-slate-800/90 bg-[#0B111E]/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        {steps.map((step, idx) => (
          <React.Fragment key={step.num}>
            <div className="inline-flex items-center gap-2">
              <span
                className={`h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                  step.active
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 border border-slate-700'
                }`}
              >
                {step.num}
              </span>
              <span className={`font-semibold ${step.active ? 'text-white' : 'text-slate-200'}`}>
                {step.label}
              </span>
              {step.hint && (
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  ({step.hint})
                </span>
              )}
            </div>
            {idx < steps.length - 1 && (
              <span aria-hidden="true" className="text-slate-600 text-xs select-none">
                →
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
      {modeHint && (
        <span className="text-[11px] text-slate-400 font-medium">{modeHint}</span>
      )}
    </div>
  );
};

interface SimpleDisclosureSectionProps {
  title: string;
  subtitle: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const SimpleDisclosureSection: React.FC<SimpleDisclosureSectionProps> = ({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    setOpen(defaultOpen);
  }, [defaultOpen]);

  return (
    <section
      className={`rounded-2xl border border-slate-800/90 bg-[#0B111E]/92 overflow-hidden ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.03] transition-colors"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">{title}</h2>
            {badge && (
              <span className="rounded-full border border-slate-700 bg-slate-800/90 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-snug">{subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 shrink-0">
          <span>{open ? 'Hide' : 'Open'}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>
      {open && <div className="px-4 pb-4 pt-2 border-t border-slate-800/80">{children}</div>}
    </section>
  );
};
