import React, {useCallback, useEffect, useRef} from 'react';
import {formatLocaleNumber, getUiStrings, tKey} from '../utils/i18n';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';
import {getCardTypography} from '../utils/cosmicTypography';

export interface LiveTelemetryStore {
  waveform: Float32Array | null;
  pitchHz: number | null;
  db: number;
  pitchHistory: Array<number | null>;
  dbHistory: number[];
  breakFlagsHistory: boolean[];
  liveStability: number;
  lastBreakAlert?: string;
  clipping?: boolean;
  dirty: boolean;
}

export interface TelemetryUiSnapshot {
  pitchHz: number | null;
  db: number;
  stability: number;
  hasData: boolean;
  breakCount?: number;
  lastBreakAlert?: string;
  clipping?: boolean;
}

export function createInitialTelemetryStore(): LiveTelemetryStore {
  return {
    waveform: null,
    pitchHz: null,
    db: -60,
    pitchHistory: [],
    dbHistory: [],
    breakFlagsHistory: [],
    liveStability: 0,
    lastBreakAlert: undefined,
    clipping: false,
    dirty: true,
  };
}

interface LiveTelemetryCanvasProps {
  uiLanguage?: string;
  isRecording: boolean;
  telemetryRef: React.MutableRefObject<LiveTelemetryStore>;
  uiSnapshot: TelemetryUiSnapshot;
  targetPitchMinHz: number;
  targetPitchMaxHz: number;
}

export const LiveTelemetryCanvas: React.FC<LiveTelemetryCanvasProps> = React.memo(({
  uiLanguage = 'English',
  isRecording,
  telemetryRef,
  uiSnapshot,
  targetPitchMinHz,
  targetPitchMaxHz,
}) => {
  const t = getUiStrings(uiLanguage);
  const telemetryTypo = getCardTypography('studio', 3);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const store = telemetryRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 200;
    const sizeChanged = canvas.width !== width * dpr || canvas.height !== height * dpr;

    if (sizeChanged) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    if (store.dirty || sizeChanged || isRecording) {
      store.dirty = false;

        ctx.save();
        ctx.scale(dpr, dpr);

        ctx.fillStyle = '#090C12';
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
          const y = (height / 4) * i;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }

        const minHz = 60;
        const maxHz = 360;
        const hzToY = (hz: number) => {
          const clamped = Math.max(minHz, Math.min(maxHz, hz));
          const norm = (clamped - minHz) / (maxHz - minHz);
          return height - 16 - norm * (height - 32);
        };

        const targetTopY = hzToY(targetPitchMaxHz);
        const targetBottomY = hzToY(targetPitchMinHz);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
        ctx.fillRect(0, targetTopY, width, Math.max(6, targetBottomY - targetTopY));

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, targetTopY);
        ctx.lineTo(width, targetTopY);
        ctx.moveTo(0, targetBottomY);
        ctx.lineTo(width, targetBottomY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (store.waveform && store.waveform.length > 0) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          const samples = store.waveform;
          const step = Math.max(1, Math.floor(samples.length / width));
          for (let x = 0; x < width; x++) {
            const sample = samples[Math.min(samples.length - 1, x * step)] || 0;
            const y = height * 0.5 + sample * (height * 0.38);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Crisp vertical break/crack markers
        if (store.breakFlagsHistory && store.breakFlagsHistory.length > 1) {
          const maxPoints = 80;
          const bSlice = store.breakFlagsHistory.slice(-maxPoints);
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
          ctx.lineWidth = 1.5;
          bSlice.forEach((flagged, idx) => {
            if (!flagged) return;
            const x = (idx / Math.max(1, maxPoints - 1)) * width;
            ctx.beginPath();
            ctx.moveTo(x, 8);
            ctx.lineTo(x, height - 8);
            ctx.stroke();
          });
        }

        if (store.dbHistory.length > 1) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const maxPoints = 80;
          const slice = store.dbHistory.slice(-maxPoints);
          slice.forEach((db, idx) => {
            const x = (idx / Math.max(1, maxPoints - 1)) * width;
            const normDb = Math.max(0, Math.min(1, (db + 60) / 60));
            const y = height - 8 - normDb * (height * 0.32);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        if (store.pitchHistory.length > 1) {
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          const maxPoints = 80;
          const slice = store.pitchHistory.slice(-maxPoints);
          let drawing = false;
          slice.forEach((hz, idx) => {
            const x = (idx / Math.max(1, maxPoints - 1)) * width;
            if (hz === null) {
              drawing = false;
              return;
            }
            const y = hzToY(hz);
            if (!drawing) {
              ctx.moveTo(x, y);
              drawing = true;
            } else {
              ctx.lineTo(x, y);
            }
          });
          ctx.stroke();
        }

        const labelText = tKey(uiLanguage, 'telemetry.targetBand', {
          min: formatLocaleNumber(uiLanguage, targetPitchMinHz),
          max: formatLocaleNumber(uiLanguage, targetPitchMaxHz),
        });
        ctx.font = '700 11px "Montserrat", "Noto Sans", sans-serif';
        const textW = ctx.measureText(labelText).width;
        ctx.fillStyle = 'rgba(9, 12, 18, 0.88)';
        ctx.fillRect(width - textW - 20, 6, textW + 12, 18);
        ctx.fillStyle = '#34D399';
        ctx.fillText(labelText, width - textW - 14, 19);

        ctx.restore();
    }
  }, [isRecording, telemetryRef, targetPitchMinHz, targetPitchMaxHz, uiLanguage]);

  useEffect(() => {
    drawCanvas();
    if (!isRecording) return;

    let rafId = 0;
    const tick = () => {
      drawCanvas();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isRecording, drawCanvas]);

  useEffect(() => {
    if (!isRecording) {
      drawCanvas();
    }
  }, [isRecording, uiSnapshot, drawCanvas]);

  const currentPitch = uiSnapshot.pitchHz;
  const currentDb = uiSnapshot.db;
  const inTargetRange =
    currentPitch !== null &&
    currentPitch >= targetPitchMinHz &&
    currentPitch <= targetPitchMaxHz;

  const stabilityLabel =
    !isRecording && !uiSnapshot.hasData
      ? t.readyLbl
      : uiSnapshot.stability >= 82
        ? t.steadyLbl
        : uiSnapshot.stability >= 62
          ? t.driftLbl
          : t.unstableLbl;

  return (
    <div data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 space-y-3">
      <CosmicSceneBackdrop variant="telemetry_arena" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="vf-text-plate-compact">
          <h3 className={`${telemetryTypo.titleClass} text-sm sm:text-base font-bold tracking-wide`}>
            {t.telemetryTitle}
          </h3>
          <p className={`${telemetryTypo.bodyClass} text-xs`}>
            {uiSnapshot.lastBreakAlert ? (
              <span className="vf-ink-warm font-semibold">{uiSnapshot.lastBreakAlert}</span>
            ) : (
              t.telemetrySubtitle
            )}
          </p>
        </div>

        <div className={`flex flex-wrap items-center gap-2.5 ${telemetryTypo.valueClass} text-xs`} dir="ltr">
          <div className="vf-text-plate-compact border border-white/15 rounded-md px-2.5 py-1">
            <span className={`${telemetryTypo.kickerClass} text-[10px] font-semibold`}>{t.pitchLbl}: </span>
            <span className={inTargetRange ? 'vf-ink-emerald font-bold' : 'vf-ink-warm font-bold'}>
              {currentPitch ? `${formatLocaleNumber(uiLanguage, Math.round(currentPitch))} Hz` : `${tKey(uiLanguage, 'telemetry.noValue')} Hz`}
            </span>
          </div>
          <div className="vf-text-plate-compact border border-white/15 rounded-md px-2.5 py-1">
            <span className={`${telemetryTypo.kickerClass} text-[10px] font-semibold`}>{t.energyLbl}: </span>
            <span className={uiSnapshot.clipping ? 'text-red-400 font-bold' : 'vf-ink-ice font-bold'}>
              {formatLocaleNumber(uiLanguage, Math.round(currentDb))} dB{uiSnapshot.clipping ? ' CLIP' : ''}
            </span>
          </div>
          <div className="vf-text-plate-compact border border-white/15 rounded-md px-2.5 py-1">
            <span className={`${telemetryTypo.kickerClass} text-[10px] font-semibold`}>{t.stabilityLbl}: </span>
            <span className="vf-ink-white font-bold">
              {!isRecording && !uiSnapshot.hasData
                ? `${tKey(uiLanguage, 'telemetry.noValue')} (${stabilityLabel})`
                : `${formatLocaleNumber(uiLanguage, uiSnapshot.stability)}% (${stabilityLabel})`}
            </span>
          </div>
          {(uiSnapshot.breakCount ?? 0) > 0 && (
            <div className="bg-red-950/85 border border-red-500/40 rounded-md px-2.5 py-1">
              <span className="vf-font-oswald text-red-200 text-[10px] font-semibold uppercase tracking-wider">{tKey(uiLanguage, 'telemetry.breaksPrefix')} </span>
              <span className="vf-ink-white font-bold">{formatLocaleNumber(uiLanguage, uiSnapshot.breakCount || 0)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="relative h-48 w-full overflow-hidden rounded-lg border border-white/[0.08] vf-cosmic-subcard vf-ltr-media">
        <canvas
          ref={canvasRef}
          data-testid="live-telemetry-canvas"
          className="h-full w-full block"
          aria-label={tKey(uiLanguage, 'telemetry.canvasAria')}
        />
      </div>
    </div>
  );
});
