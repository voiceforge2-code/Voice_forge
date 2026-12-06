import React, {useMemo} from 'react';
import {type ProgressEntry} from '../data/voiceCatalog';
import {computeProgressSummary, type StoredRecordingEntry} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface ProgressViewProps {
  uiLanguage: string;
  entries: ProgressEntry[];
  recordings: StoredRecordingEntry[];
  bonusXp?: number;
}

export const ProgressView: React.FC<ProgressViewProps> = React.memo(({
  uiLanguage,
  entries,
  recordings,
  bonusXp = 0,
}) => {
  const t = getUiStrings(uiLanguage);
  const summary = useMemo(
    () => computeProgressSummary(entries, recordings, new Date(), bonusXp),
    [entries, recordings, bonusXp],
  );
  const recent = useMemo(() => entries.slice(-10), [entries]);
  const reversedEntries = useMemo(() => [...entries].reverse(), [entries]);
  const levelProgressPct = Math.round(((summary.totalXp % 250) / 250) * 100);

  // SVG chart coordinates
  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const {scorePoints, stabilityPoints} = useMemo(() => {
    const sPts = recent
      .map((item, idx) => {
        const x =
          recent.length === 1
            ? padX + plotW / 2
            : padX + (idx / (recent.length - 1)) * plotW;
        const y = padY + (1 - Math.max(0, Math.min(100, item.score)) / 100) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const stPts = recent
      .map((item, idx) => {
        const x =
          recent.length === 1
            ? padX + plotW / 2
            : padX + (idx / (recent.length - 1)) * plotW;
        const y = padY + (1 - Math.max(0, Math.min(100, item.pitchStability)) / 100) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return {scorePoints: sPts, stabilityPoints: stPts};
  }, [recent, padX, padY, plotW, plotH]);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold text-slate-100">
          {t.progressHeading}
        </h1>
        <p className="text-base text-slate-400">
          {t.progressSubtitle}
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div data-cosmic-theme="solar-flare" className="vf-cosmic-surface rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_streak" />
          <div className="text-xs text-slate-400">{t.kpiStreak}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {summary.streakDays} {summary.streakDays === 1 ? 'Day' : 'Days'}
          </div>
        </div>
        <div data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_xp" />
          <div className="text-xs text-slate-400">{t.kpiXp}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
            {summary.totalXp} XP
          </div>
          <div className="mt-1.5 text-[11px] text-slate-400">
            Lv.{summary.xpLevel} · {summary.rankTitle}
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-400 rounded-sm" style={{width: `${levelProgressPct}%`}} />
          </div>
        </div>
        <div data-cosmic-theme="sapphire-prism" className="vf-cosmic-surface rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_recordings" />
          <div className="text-xs text-slate-400">{t.kpiRecordings}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {summary.totalRecordings}
          </div>
        </div>
        <div data-cosmic-theme="violet-void" className="vf-cosmic-surface rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_score" />
          <div className="text-xs text-slate-400">{t.kpiScore}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-violet-300 tabular-nums">
            {summary.avgScore}/100
          </div>
        </div>
        <div data-cosmic-theme="cyan-wave" className="col-span-2 lg:col-span-1 vf-cosmic-surface rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_pace" />
          <div className="text-xs text-slate-400">{t.kpiPace}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-200 tabular-nums">
            {summary.avgWpm} WPM
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart: Score Growth & Pitch Stability */}
        <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_constellation_chart" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-100">
              Score Growth &amp; Pitch Consistency
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-amber-400" />
                AI Score
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-emerald-400" />
                Stability
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-hidden rounded-lg vf-cosmic-subcard p-3">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-48"
              role="img"
              aria-label="Line chart of AI Score and Pitch Stability over recent sessions"
            >
              {[25, 50, 75, 100].map((val) => {
                const y = padY + (1 - val / 100) * plotH;
                return (
                  <g key={val}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="rgba(148,163,184,0.12)"
                      strokeWidth="1"
                    />
                    <text x="4" y={y + 4} fill="#64748B" fontSize="10" fontFamily="monospace">
                      {val}
                    </text>
                  </g>
                );
              })}

              {recent.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2.2"
                    strokeDasharray="4 3"
                    points={stabilityPoints}
                  />
                  <polyline
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2.8"
                    points={scorePoints}
                  />
                </>
              )}

              {recent.map((item, idx) => {
                const x =
                  recent.length === 1
                    ? padX + plotW / 2
                    : padX + (idx / (recent.length - 1)) * plotW;
                const y = padY + (1 - Math.max(0, Math.min(100, item.score)) / 100) * plotH;
                return (
                  <g key={item.id}>
                    <circle cx={x} cy={y} r="4" fill="#F59E0B" stroke="#090C12" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={height - 4}
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {item.dateLabel}
                    </text>
                  </g>
                );
              })}
            </svg>

            {recent.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center pointer-events-none">
                <p className="rounded-md bg-[#090C12]/90 px-3 py-1.5 text-xs text-slate-400">
                  No analyzed sessions yet. Record a take in Dub Studio and run AI Coach to plot your score growth.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Bar Chart: WPM Over Time */}
        <section data-cosmic-theme="cyan-wave" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_wpm_ionosphere" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">
              Delivery Speed (Words Per Minute)
            </h2>
            <span className="text-xs text-slate-400 font-mono">Scale: 0–200 WPM</span>
          </div>

          <div className="h-54 rounded-lg vf-cosmic-subcard p-4 flex items-end gap-3">
            {recent.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-center">
                <p className="text-xs text-slate-400">
                  No delivery pace history yet. Completed AI analyses appear here.
                </p>
              </div>
            ) : (
              recent.map((item) => {
                const barPct = Math.max(12, Math.min(100, Math.round((item.wpm / 200) * 100)));
                return (
                  <div key={item.id} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                      {item.wpm}
                    </span>
                    <div className="w-full max-w-[36px] rounded-t-md bg-cyan-400/85" style={{height: `${barPct}%`}} />
                    <span className="font-mono text-[10px] text-slate-400 truncate max-w-full">
                      {item.dateLabel}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Session History Table */}
      <section data-cosmic-theme="sapphire-prism" className="vf-cosmic-surface rounded-xl overflow-hidden">
        <CosmicSceneBackdrop variant="progress_session_log" />
        <div className="px-5 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-100">Recent Drill &amp; Dubbing Log</h2>
          {recordings.length > 0 && entries.length === 0 && (
            <span className="text-xs text-amber-400">
              {recordings.length} saved recording{recordings.length === 1 ? '' : 's'} awaiting AI Coach analysis
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.07] bg-[#060912]/70 text-xs text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Scene / Take</th>
                <th className="px-5 py-3 font-medium">Genre</th>
                <th className="px-5 py-3 font-medium">Language</th>
                <th className="px-5 py-3 font-medium text-right">WPM</th>
                <th className="px-5 py-3 font-medium text-right">Stability</th>
                <th className="px-5 py-3 font-medium text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-400">
                    No analyzed sessions yet. Record your voice in Dub Studio and run AI Coach Analysis to log your scores and WPM.
                  </td>
                </tr>
              ) : (
                reversedEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {row.dateLabel}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-100">{row.title}</td>
                    <td className="px-5 py-3 text-slate-300">{row.genreName}</td>
                    <td className="px-5 py-3 text-slate-300">{row.language}</td>
                    <td className="px-5 py-3 text-right font-mono text-slate-200 tabular-nums">
                      {row.wpm}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-emerald-400 tabular-nums">
                      {row.pitchStability}%
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-amber-400 tabular-nums">
                      {row.score}/100
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
});
