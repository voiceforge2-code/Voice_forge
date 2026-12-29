import React from 'react';
import {CheckCircle2, Loader2, Radio, WifiOff, XCircle} from 'lucide-react';
import type {UseAiEngineProgressState} from '../hooks/useAiEngineProgress';

interface AiEngineProgressBarProps {
  state: UseAiEngineProgressState;
  onDismiss?: () => void;
}

const STAGE_LABELS: Record<string, string> = {
  idle: 'Idle',
  connecting: 'Connecting',
  connected: 'Connected',
  transcribing: 'Transcribing',
  separating: 'Separating Stems',
  intent: 'Intent Analysis',
  cloning: 'Cloning Voice',
  done: 'Complete',
  error: 'Error',
};

export const AiEngineProgressBar: React.FC<AiEngineProgressBarProps> = ({state, onDismiss}) => {
  if (state.stage === 'idle') return null;

  const isDone = state.stage === 'done';
  const isError = state.stage === 'error';
  const label = STAGE_LABELS[state.stage] || state.stage;

  return (
    <div className="rounded-xl border border-cyan-400/30 bg-[#081020]/90 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-cyan-200">
          {isDone ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : isError ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : state.connectionState === 'reconnecting' ? (
            <WifiOff className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
          ) : (
            <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
          )}
          <span>{label}</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300">
            <Radio className="w-2.5 h-2.5 text-cyan-400" />
            {state.connectionState}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-cyan-300">{Math.round(state.progress)}%</span>
          {(isDone || isError) && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="text-[11px] text-slate-400 hover:text-white"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div
          className={`h-full transition-all duration-300 ${
            isError
              ? 'bg-rose-500'
              : isDone
                ? 'bg-emerald-400'
                : 'bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-400'
          }`}
          style={{width: `${Math.max(4, Math.min(100, state.progress))}%`}}
        />
      </div>

      {state.message && <p className="text-xs text-slate-300">{state.message}</p>}

      {isDone && state.audioUrl && (
        <div className="pt-1 space-y-1.5">
          <audio controls src={state.audioUrl} className="w-full h-8" />
          {state.intent && (
            <p className="text-[11px] text-slate-400">
              Intent: <span className="text-cyan-300 font-medium">{state.intent}</span>
              {state.voiceId ? ` · Voice: ${state.voiceId}` : ''}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
