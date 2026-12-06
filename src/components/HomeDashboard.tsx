import React, {useMemo, useState} from 'react';
import {ArrowRight, Mic2, Play, Star, Trophy} from 'lucide-react';
import {
  ARCHETYPE_PRESETS,
  getGenreById,
  getTodaysPersonalizedChallenge,
  type ArchetypePreset,
  type DrillScene,
} from '../data/voiceCatalog';
import {localizeDefaultSceneIfKnown} from '../data/offlineLocalizedScenes';
import {getUiStrings} from '../utils/i18n';
import type {AppTab} from './Header';
import {
  InteractionVfxLayer,
  Orbital3DIcon,
  Tactile3DButton,
  useInteractionVfx,
  usePointerTilt3D,
  type OrbitalIconId,
  type VfxTone,
} from './Studio3DControls';
import {
  CosmicSceneBackdrop,
  PortalCosmicStage,
  getPresetCosmicTheme,
  type CosmicThemeName,
} from './CosmicFeatureScenes';

interface HomeDashboardProps {
  uiLanguage: string;
  streakDays: number;
  totalRecordings: number;
  avgScore: number;
  avgWpm: number;
  totalXp: number;
  xpLevel: number;
  rankTitle: string;
  hasAnalyzedTakes: boolean;
  favoritePresetIds: string[];
  onToggleFavorite: (presetId: string) => void;
  onLaunchChallenge: (scene: DrillScene) => void;
  onSelectArchetype: (preset: ArchetypePreset) => void;
  onOpenNewDrill: () => void;
  onNavigate?: (tab: AppTab) => void;
}

type PresetFilter = 'all' | 'favorites' | 'Character & Dub' | 'Broadcast & Narration' | 'Gaming & Social';

interface PortalItem {
  id: AppTab;
  title: string;
  subtitle: string;
  icon: OrbitalIconId;
  tone: VfxTone;
  portalKey: 'studio' | 'drill' | 'voice_editor' | 'video_editor';
  cosmicTheme: CosmicThemeName;
  glowGradient: string;
}

const WorkspacePortalCard: React.FC<{
  portal: PortalItem;
  onOpen: (tab: AppTab) => void;
}> = React.memo(({portal, onOpen}) => {
  const {pulses, triggerVfx} = useInteractionVfx(portal.tone);
  const tilt = usePointerTilt3D(6);
  return (
    <button
      type="button"
      data-cosmic-theme={portal.cosmicTheme}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={(e) => {
        triggerVfx(e);
        window.setTimeout(() => onOpen(portal.id), 140);
      }}
      className="vf-3d-portal group rounded-xl p-4 sm:p-5 text-left flex items-center gap-3.5 w-full min-h-[104px]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75 group-hover:opacity-100 transition-opacity"
        style={{background: portal.glowGradient}}
      />
      <PortalCosmicStage portal={portal.portalKey} />
      <div className="relative z-10">
        <Orbital3DIcon id={portal.icon} size="lg" active />
      </div>
      <div className="relative z-10 min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base sm:text-lg font-bold text-slate-100 truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            {portal.title}
          </h3>
          <ArrowRight className="w-4 h-4 text-sky-300 group-hover:text-amber-300 group-hover:translate-x-1 transition-all shrink-0" />
        </div>
        <p className="text-xs text-slate-300/90 truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          {portal.subtitle}
        </p>
      </div>
      <InteractionVfxLayer pulses={pulses} />
    </button>
  );
});

export const HomeDashboard: React.FC<HomeDashboardProps> = React.memo(({
  uiLanguage,
  streakDays,
  totalRecordings,
  avgScore,
  avgWpm,
  totalXp,
  xpLevel,
  rankTitle,
  hasAnalyzedTakes,
  favoritePresetIds,
  onToggleFavorite,
  onLaunchChallenge,
  onSelectArchetype,
  onOpenNewDrill,
  onNavigate,
}) => {
  const t = getUiStrings(uiLanguage);
  const challenge = useMemo(
    () => localizeDefaultSceneIfKnown(getTodaysPersonalizedChallenge(), uiLanguage).scene,
    [uiLanguage],
  );
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [presetFilter, setPresetFilter] = useState<PresetFilter>('all');

  const portals = useMemo<PortalItem[]>(
    () => [
      {
        id: 'studio',
        title: t.navDubbing || 'AI Studio',
        subtitle: 'Live dubbing booth, pitch tracker & AI coach',
        icon: 'studio',
        tone: 'ice',
        portalKey: 'studio',
        cosmicTheme: 'cyan-wave',
        glowGradient: 'radial-gradient(circle at 22% 50%, rgba(56, 189, 248, 0.24), transparent 66%)',
      },
      {
        id: 'drill',
        title: t.navDrill || 'AI Drill',
        subtitle: 'Random scenes, custom prompts & script parser',
        icon: 'drill',
        tone: 'amber',
        portalKey: 'drill',
        cosmicTheme: 'solar-flare',
        glowGradient: 'radial-gradient(circle at 22% 50%, rgba(245, 158, 11, 0.24), transparent 66%)',
      },
      {
        id: 'voice_editor',
        title: t.navVoiceEditor || 'Voice Editing',
        subtitle: 'OLA pitch, voice changer, stems & studio EQ',
        icon: 'voice',
        tone: 'cyan',
        portalKey: 'voice_editor',
        cosmicTheme: 'plasma-fusion',
        glowGradient: 'radial-gradient(circle at 22% 50%, rgba(244, 63, 94, 0.22), transparent 66%)',
      },
      {
        id: 'video_editor',
        title: t.navVideoEditor || 'Video Editing',
        subtitle: 'Full-length cuts, live FX, lip-sync & 3-bus mix',
        icon: 'video',
        tone: 'amber',
        portalKey: 'video_editor',
        cosmicTheme: 'violet-void',
        glowGradient: 'radial-gradient(circle at 22% 50%, rgba(167, 139, 250, 0.24), transparent 66%)',
      },
    ],
    [t.navDubbing, t.navDrill, t.navVoiceEditor, t.navVideoEditor],
  );

  const filteredPresets = useMemo(
    () =>
      ARCHETYPE_PRESETS.filter((preset) => {
        if (presetFilter === 'all') return true;
        if (presetFilter === 'favorites') return favoritePresetIds.includes(preset.id);
        return preset.category === presetFilter;
      }),
    [presetFilter, favoritePresetIds],
  );

  return (
    <div className="space-y-8">
      {/* Tactile 3D Studio Launchpad (4 Core Workspaces with Living Celestial Interiors) */}
      {onNavigate && (
        <section aria-label="Studio Workspaces" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {portals.map((portal) => (
            <WorkspacePortalCard key={portal.id} portal={portal} onOpen={onNavigate} />
          ))}
        </section>
      )}

      {/* Hero Banner: Today's Personalized Challenge */}
      <section aria-labelledby="home-hero-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          data-cosmic-theme="solar-flare"
          className="lg:col-span-7 vf-cosmic-surface rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <CosmicSceneBackdrop variant="home_daily_hero" />
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-amber-400">
              <span>{t.heroBadge}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-200">{challenge.genreName}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300/90">{challenge.language}</span>
            </div>

            <h1
              id="home-hero-heading"
              className="font-display text-3xl sm:text-4xl font-bold text-slate-100 leading-tight"
            >
              {challenge.title}
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
              {challenge.sceneSummary} {challenge.directorBrief}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-400 tabular-nums">
              <span>
                Target Pitch: <strong className="text-sky-200 font-mono">{challenge.targetPitchHz} Hz</strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">/</span>
              <span>
                Target Pace: <strong className="text-amber-300 font-mono">{challenge.targetWpm} WPM</strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">/</span>
              <span>
                Runtime: <strong className="text-slate-100 font-mono">{challenge.durationSec}s</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Tactile3DButton
              type="button"
              variant="amber"
              vfxTone="amber"
              onClick={() => onLaunchChallenge(challenge)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.heroPracticeCta}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="drill"
              iconSize="xs"
              variant="dark"
              vfxTone="ice"
              onClick={onOpenNewDrill}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0"
            >
              <span>{t.heroCustomDrillCta}</span>
              <ArrowRight className="w-4 h-4 text-amber-400" />
            </Tactile3DButton>
          </div>
        </div>

        <div
          data-cosmic-theme="cyan-wave"
          className="lg:col-span-5 vf-cosmic-surface rounded-xl overflow-hidden relative min-h-[260px] flex flex-col justify-end p-6"
        >
          <CosmicSceneBackdrop variant="home_studio_booth" />
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-300 text-xs font-semibold backdrop-blur-md">
              <Mic2 className="w-3.5 h-3.5 text-sky-400" />
              <span>{t.heroBoothBadge}</span>
            </div>
            <p className="text-sm text-slate-200 font-medium leading-relaxed drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {t.heroBoothDesc}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Stats Strip + Offline XP Progress — each KPI hosts a distinct cosmic micro-scene */}
      <section
        aria-label="Studio performance summary"
        className="grid grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div data-cosmic-theme="solar-flare" className="vf-cosmic-subcard rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_streak" />
          <div className="text-xs font-medium text-slate-400">{t.kpiStreak}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {streakDays} {streakDays === 1 ? 'Day' : 'Days'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {streakDays > 0 ? 'Active daily streak' : 'Record today to begin'}
          </div>
        </div>
        <div data-cosmic-theme="emerald-crown" className="vf-cosmic-subcard rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_xp" />
          <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t.kpiXp}</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
            {totalXp} XP
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Lv.{xpLevel} · {rankTitle}
          </div>
        </div>
        <div data-cosmic-theme="sapphire-prism" className="vf-cosmic-subcard rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_recordings" />
          <div className="text-xs font-medium text-slate-400">{t.kpiRecordings}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {totalRecordings}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {totalRecordings > 0 ? 'Saved locally' : 'No recordings yet'}
          </div>
        </div>
        <div data-cosmic-theme="violet-void" className="vf-cosmic-subcard rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_score" />
          <div className="text-xs font-medium text-slate-400">{t.kpiScore}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-violet-300 tabular-nums">
            {hasAnalyzedTakes ? `${avgScore}/100` : '0/100'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {hasAnalyzedTakes ? 'Delivery, clarity & pitch' : 'Analyze a take'}
          </div>
        </div>
        <div data-cosmic-theme="cyan-wave" className="col-span-2 lg:col-span-1 vf-cosmic-subcard rounded-xl p-5">
          <CosmicSceneBackdrop variant="kpi_pace" />
          <div className="text-xs font-medium text-slate-400">{t.kpiPace}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-200 tabular-nums">
            {hasAnalyzedTakes ? `${avgWpm} WPM` : '0 WPM'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {hasAnalyzedTakes ? 'Across analyzed takes' : 'No analyzed takes yet'}
          </div>
        </div>
      </section>

      {/* Rich Archetype & Character Preset Library */}
      <section aria-labelledby="archetypes-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 id="archetypes-heading" className="font-display text-2xl font-semibold text-slate-100">
              {t.presetsHeading}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              {t.presetsSubheading}
            </p>
          </div>
        </div>

        {/* Category & Favorites Filter */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter character presets">
          {(
            [
              {id: 'all', label: `All Presets (${ARCHETYPE_PRESETS.length})`},
              {id: 'favorites', label: `Favorites (${favoritePresetIds.length})`},
              {id: 'Character & Dub', label: 'Character & Dub'},
              {id: 'Broadcast & Narration', label: 'Broadcast & Narration'},
              {id: 'Gaming & Social', label: 'Gaming & Social'},
            ] as const
          ).map((tab) => (
            <Tactile3DButton
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={presetFilter === tab.id}
              variant={presetFilter === tab.id ? 'amber' : 'dark'}
              vfxTone="amber"
              onClick={() => setPresetFilter(tab.id)}
              className="min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs whitespace-nowrap"
            >
              {tab.label}
            </Tactile3DButton>
          ))}
        </div>

        {filteredPresets.length === 0 ? (
          <div className="vf-cosmic-surface rounded-xl border-dashed p-8 text-center text-sm text-slate-400">
            No favorites yet. Star any preset card to pin it here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPresets.map((preset) => {
              const genre = getGenreById(preset.genreId);
              const isFavorite = favoritePresetIds.includes(preset.id);
              const cosmic = getPresetCosmicTheme(preset.id);
              return (
                <div
                  key={preset.id}
                  data-cosmic-theme={cosmic.theme}
                  className="vf-cosmic-surface rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <CosmicSceneBackdrop variant={cosmic.scene} />
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-slate-400">
                        <span className="text-amber-400 font-medium">{genre.shortName}</span>
                        <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                        <span>{preset.language}</span>
                      </div>
                      <Tactile3DButton
                        type="button"
                        variant={isFavorite ? 'active' : 'dark'}
                        vfxTone="amber"
                        onClick={() => onToggleFavorite(preset.id)}
                        aria-label={isFavorite ? `Remove ${preset.title} from favorites` : `Save ${preset.title} to favorites`}
                        aria-pressed={isFavorite}
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md px-2"
                      >
                        <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                      </Tactile3DButton>
                    </div>
                    <h3 className="text-lg font-semibold text-slate-100">{preset.title}</h3>
                    <p className="text-xs text-sky-300/80">Target: {preset.mimicTarget}</p>
                    <p className="text-sm text-slate-300 leading-relaxed">{preset.summary}</p>
                    <p className="text-xs italic text-slate-400 pt-2 border-t border-white/[0.08]">
                      &ldquo;{preset.sampleLine}&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="font-mono text-xs text-slate-300 tabular-nums">
                      {preset.targetPitchHz} Hz · {preset.targetWpm} WPM
                    </span>
                    <Tactile3DButton
                      type="button"
                      icon="studio"
                      iconSize="xs"
                      variant="dark"
                      vfxTone="ice"
                      onClick={() => onSelectArchetype(preset)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>{t.loadPreset}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                    </Tactile3DButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
});
