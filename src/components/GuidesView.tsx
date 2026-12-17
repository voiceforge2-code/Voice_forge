import React, {useDeferredValue, useMemo, useState} from 'react';
import {ArrowLeft, BookOpen, Search} from 'lucide-react';
import {VOICE_GUIDES, type GuideArticle} from '../data/guidesData';
import {getUiStrings} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicSceneBackdrop, type CosmicThemeName} from './CosmicFeatureScenes';

const GUIDE_COSMIC_THEMES: CosmicThemeName[] = [
  'solar-flare',
  'cyan-wave',
  'emerald-crown',
  'violet-void',
  'sapphire-prism',
  'plasma-fusion',
];

interface GuidesViewProps {
  uiLanguage?: string;
}

export const GuidesView: React.FC<GuidesViewProps> = React.memo(({uiLanguage = 'English'}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('guides'), []);
  const [selectedGuide, setSelectedGuide] = useState<GuideArticle | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = useState('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(VOICE_GUIDES.map((g) => g.category)))],
    [],
  );

  const filtered = useMemo(
    () =>
      VOICE_GUIDES.filter((g) => {
        const matchesCat = categoryFilter === 'All' || g.category === categoryFilter;
        const q = deferredSearchQuery.trim().toLowerCase();
        const matchesQuery =
          !q ||
          g.title.toLowerCase().includes(q) ||
          g.summary.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q);
        return matchesCat && matchesQuery;
      }),
    [categoryFilter, deferredSearchQuery],
  );

  if (selectedGuide) {
    const wordCount = selectedGuide.paragraphs.join(' ').split(/\s+/).length;
    return (
      <article className="max-w-3xl mx-auto space-y-8">
        <Tactile3DButton
          type="button"
          icon="guides"
          iconSize="xs"
          variant="dark"
          onClick={() => setSelectedGuide(null)}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium text-amber-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backToGuidesBtn}</span>
        </Tactile3DButton>

        <header className="space-y-3 border-b border-white/[0.07] pb-6 vf-text-plate">
          <div className={`flex flex-wrap items-center gap-2 text-xs ${pageTypo.kickerClass}`}>
            <span className="vf-badge-light rounded px-2 py-0.5 font-bold">{selectedGuide.category}</span>
            <span aria-hidden="true">·</span>
            <span className="vf-ink-light">{selectedGuide.publishedDate}</span>
            <span aria-hidden="true">·</span>
            <span className="vf-ink-ice">{selectedGuide.readTime}</span>
            <span aria-hidden="true">·</span>
            <span className={`${pageTypo.statClass} tabular-nums`}>{wordCount} words</span>
          </div>
          <h1 className={`${pageTypo.pageHeroClass} text-3xl sm:text-4xl font-bold leading-tight`}>
            {selectedGuide.title}
          </h1>
          <p className={`${pageTypo.bodyClass} text-base leading-relaxed`}>{selectedGuide.summary}</p>
        </header>

        <div className={`space-y-5 text-base leading-relaxed vf-text-plate ${pageTypo.bodyClass}`}>
          {selectedGuide.paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>
            {t.guidesHeading}
          </h1>
          <p className={`${pageTypo.bodyClass} text-base`}>
            {t.guidesSubtitle}
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <label htmlFor="guides-search" className="sr-only">
            {t.guidesHeading}
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="guides-search"
            name="guidesSearch"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.guidesSearchPlaceholder}
            aria-label={t.guidesHeading}
            className="w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#11151E] pl-10 pr-3 vf-font-poppins text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const localizedLabel =
            cat === 'All'
              ? (t.allGuidesTab || 'All')
              : cat === 'Technique'
              ? (t.catTechnique || 'Technique')
              : cat === 'Dubbing'
              ? (t.catDubbing || 'Dubbing')
              : cat === 'Gear'
              ? (t.catGear || 'Gear')
              : cat;
          return (
            <Tactile3DButton
              key={cat}
              type="button"
              variant={categoryFilter === cat ? 'amber' : 'dark'}
              onClick={() => setCategoryFilter(cat)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
            >
              {localizedLabel}
            </Tactile3DButton>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((guide, idx) => {
          const cardTypo = getCardTypography('guides', idx);
          return (
            <div
              key={guide.id}
              data-cosmic-theme={GUIDE_COSMIC_THEMES[idx % GUIDE_COSMIC_THEMES.length]}
              className="vf-cosmic-surface rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <CosmicSceneBackdrop variant="guide_holocron" accentIndex={idx} />
              <div className="vf-text-plate space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="vf-badge-light rounded px-2 py-0.5 text-[11px] font-bold">{guide.category}</span>
                  <span className={`${cardTypo.kickerClass} text-[11px]`}>{guide.readTime}</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className={`${cardTypo.valueClass} text-[11px] vf-ink-light`}>{guide.publishedDate}</span>
                </div>
                <h2 className={`${cardTypo.titleClass} text-xl sm:text-2xl font-bold leading-snug`}>
                  {guide.title}
                </h2>
                <p className={`${cardTypo.bodyClass} text-sm leading-relaxed`}>{guide.summary}</p>
              </div>

              <div className="pt-1">
                <Tactile3DButton
                  type="button"
                  icon="guides"
                  iconSize="xs"
                  variant="dark"
                  onClick={() => setSelectedGuide(guide)}
                  className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t.readFullGuideBtn}</span>
                </Tactile3DButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
