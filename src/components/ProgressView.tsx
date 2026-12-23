import React, {useMemo} from 'react';
import {type ProgressEntry} from '../data/voiceCatalog';
import {computeProgressSummary, getXpRankTitle, type StoredRecordingEntry} from '../utils/gateAndStorage';
import {
  formatLocaleDate,
  formatLocaleNumber,
  getUiStrings,
  tKey,
  tPlural,
} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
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
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('progress'), []);
  const {kpi0, kpi1, kpi2, kpi3, kpi4, chart1Typo, chart2Typo, tableTypo} = useMemo(
    () => ({
      kpi0: getCardTypography('progress', 0),
      kpi1: getCardTypography('progress', 1),
      kpi2: getCardTypography('progress', 2),
      kpi3: getCardTypography('progress', 3),
      kpi4: getCardTypography('progress', 4),
      chart1Typo: getCardTypography('progress', 5),
      chart2Typo: getCardTypography('progress', 6),
      tableTypo: getCardTypography('progress', 7),
    }),
    [],
  );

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
        <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>
          {t.progressHeading}
        </h1>
        <p className={`${pageTypo.bodyClass} text-base leading-relaxed`}>
          {t.progressSubtitle}
        </p>
      </div>

      {/* Summary KPIs — 5 distinct fonts, zero repeat */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div data-cosmic-theme="solar-flare" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_streak" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi0.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiStreak}</div>
            <div className={`${kpi0.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, summary.streakDays)} {tPlural(uiLanguage, 'meta.day', summary.streakDays)}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_xp" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi1.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiXp}</div>
            <div className={`${kpi1.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-emerald`}>
              {formatLocaleNumber(uiLanguage, summary.totalXp)} XP
            </div>
            <div className={`${kpi1.bodyClass} text-xs leading-snug break-words`}>
              {tKey(uiLanguage, 'meta.lvRankLabel', {
                level: formatLocaleNumber(uiLanguage, summary.xpLevel),
                rank: getXpRankTitle(summary.xpLevel, uiLanguage),
              })}
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-400 rounded-sm" style={{width: `${levelProgressPct}%`}} />
            </div>
          </div>
        </div>
        <div data-cosmic-theme="sapphire-prism" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_recordings" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi2.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiRecordings}</div>
            <div className={`${kpi2.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, summary.totalRecordings)}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="violet-void" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_score" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi3.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiScore}</div>
            <div className={`${kpi3.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-warm`}>
              {formatLocaleNumber(uiLanguage, summary.avgScore)}/{formatLocaleNumber(uiLanguage, 100)}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="cyan-wave" className="col-span-2 lg:col-span-1 vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_pace" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi4.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiPace}</div>
            <div className={`${kpi4.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-ice`}>
              {formatLocaleNumber(uiLanguage, summary.avgWpm)} WPM
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart: Score Growth & Pitch Stability */}
        <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_constellation_chart" />
          <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
            <h2 className={`${chart1Typo.titleClass} text-lg font-bold`}>
              {t.chartScoreTitle}
            </h2>
            <div className={`flex items-center gap-4 text-xs ${chart1Typo.bodyClass}`}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-amber-400" />
                {tKey(uiLanguage, 'progress.chartLegendScore')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-emerald-400" />
                {tKey(uiLanguage, 'progress.chartLegendStability')}
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-hidden rounded-lg vf-cosmic-subcard vf-ltr-media p-3">
            <CosmicSceneBackdrop variant="progress_constellation_chart" accentIndex={1} />
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-48"
              role="img"
              aria-label={tKey(uiLanguage, 'progress.chartAria')}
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
                    <text x="4" y={y + 4} fill="#E2E8F0" fontSize="10" fontFamily='"Montserrat", sans-serif' fontWeight="600">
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
                const locDate = formatLocaleDate(uiLanguage, item.timestamp, {month: 'short', day: 'numeric'});
                return (
                  <g key={item.id}>
                    <circle cx={x} cy={y} r="4" fill="#F59E0B" stroke="#090C12" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={height - 4}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="10"
                      fontFamily='"Montserrat", "Noto Sans", sans-serif'
                    >
                      {locDate}
                    </text>
                  </g>
                );
              })}
            </svg>

            {recent.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center pointer-events-none">
                <p className={`vf-text-plate-compact ${chart1Typo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'progress.chartEmptyScore')}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Bar Chart: WPM Over Time */}
        <section data-cosmic-theme="cyan-wave" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_wpm_ionosphere" />
          <div className="vf-text-plate-compact flex items-center justify-between gap-2">
            <h2 className={`${chart2Typo.titleClass} text-lg font-bold`}>
              {t.chartWpmTitle}
            </h2>
            <span className={`text-xs ${chart2Typo.valueClass} vf-ink-warm`}>{tKey(uiLanguage, 'progress.chartWpmScale')}</span>
          </div>

          <div className="h-54 rounded-lg vf-cosmic-subcard vf-ltr-media p-4 flex items-end gap-3">
            <CosmicSceneBackdrop variant="progress_wpm_ionosphere" accentIndex={1} />
            {recent.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-center">
                <p className={`vf-text-plate-compact ${chart2Typo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'progress.chartEmptyWpm')}
                </p>
              </div>
            ) : (
              recent.map((item) => {
                const barPct = Math.max(12, Math.min(100, Math.round((item.wpm / 200) * 100)));
                const locDate = formatLocaleDate(uiLanguage, item.timestamp, {month: 'short', day: 'numeric'});
                return (
                  <div key={item.id} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className={`${chart2Typo.valueClass} text-[11px] tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, item.wpm)}
                    </span>
                    <div className="w-full max-w-[36px] rounded-t-md bg-cyan-400/85" style={{height: `${barPct}%`}} />
                    <span className={`${chart2Typo.bodyClass} text-[10px] truncate max-w-full`}>
                      {locDate}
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
        <div className="px-5 py-4 border-b border-white/[0.07] vf-text-plate-compact rounded-none flex flex-wrap items-center justify-between gap-2">
          <h2 className={`${tableTypo.titleClass} text-lg font-bold`}>{t.sessionLogTitle}</h2>
          {recordings.length > 0 && entries.length === 0 && (
            <span className={`text-xs ${tableTypo.kickerClass}`}>
              {tPlural(uiLanguage, 'meta.savedRecording', recordings.length)} ·{' '}
              {tKey(uiLanguage, 'progress.awaitingCoachSummary', {
                count: formatLocaleNumber(uiLanguage, recordings.length),
              })}
            </span>
          )}
        </div>
        <div className="overflow-x-auto bg-[#05070E]/75">
          <table className="w-full text-start text-sm">
            <thead className={`border-b border-white/[0.08] bg-[#060912]/90 text-xs ${tableTypo.kickerClass}`}>
              <tr>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColDate')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColScene')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColGenre')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColLang')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColPace')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColStability')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColScore')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-800/80 ${tableTypo.bodyClass}`}>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm vf-ink-light">
                    {tKey(uiLanguage, 'progress.tableEmpty')}
                  </td>
                </tr>
              ) : (
                reversedEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/35">
                    <td className={`${tableTypo.valueClass} px-5 py-3 text-xs vf-ink-light whitespace-nowrap`}>
                      {formatLocaleDate(uiLanguage, row.timestamp, {month: 'short', day: 'numeric'})}
                    </td>
                    <td className="px-5 py-3 font-semibold vf-ink-white">{row.title}</td>
                    <td className="px-5 py-3 vf-ink-light">{row.genreName}</td>
                    <td className="px-5 py-3 vf-ink-ice">{row.language}</td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.wpm)}
                    </td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} vf-ink-emerald tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.pitchStability)}%
                    </td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} font-bold vf-ink-warm tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.score)}/{formatLocaleNumber(uiLanguage, 100)}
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
