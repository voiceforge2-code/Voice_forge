import React, {useMemo, useState} from 'react';
import {ArrowRight, Briefcase, GraduationCap, Mic2, Play, Trophy} from 'lucide-react';
import {
  getTodaysPersonalizedChallenge,
  type ArchetypePreset,
  type DrillScene,
} from '../data/voiceCatalog';
import {localizeDefaultSceneIfKnown} from '../data/offlineLocalizedScenes';
import {ENABLE_ADSENSE_SLOTS} from '../config/adConfig';
import {AdCooldownModal} from './AdCooldownModal';
import {
  formatLocaleNumber,
  formatLocaleSeconds,
  getUiStrings,
  tKey,
  tPlural,
} from '../utils/i18n';
import {getXpRankTitle, type StoredRecordingEntry, type WorkspaceMode} from '../utils/gateAndStorage';
import {BeginnerPracticePlanner} from './BeginnerPracticePlanner';
import {BeginnerVoiceoverStudio} from './BeginnerVoiceoverStudio';
import {PracticeVoiceCloneStudio} from './PracticeVoiceCloneStudio';
import {BeginnerExportStudio} from './BeginnerExportStudio';
import {SimpleDisclosureSection, SimpleStepStrip} from './SimplePageGuide';
import {getCardTypography, getPageTypography, type CardTypographyTokens} from '../utils/cosmicTypography';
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
  type CosmicThemeName,
} from './CosmicFeatureScenes';

interface HomeDashboardProps {
  uiLanguage: string;
  dubLanguage?: string;
  workspaceMode: WorkspaceMode | null;
  onSelectWorkspaceMode: (mode: WorkspaceMode) => void;
  hasByokKey?: boolean;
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
  onSaveRecording?: (rec: StoredRecordingEntry) => void;
  onAutoDubVideoReady?: (takeId: string, videoFile?: File | null) => void;
  onOpenSettings?: () => void;
  recordings?: StoredRecordingEntry[];
  onOpenVideoEditor?: (takeId?: string) => void;
}

interface PortalItem {
  id: AppTab;
  title: string;
  subtitle: string;
  icon: OrbitalIconId;
  tone: VfxTone;
  portalKey: 'studio' | 'drill' | 'voice_editor' | 'video_editor';
  cosmicTheme: CosmicThemeName;
}

const WorkspacePortalCard: React.FC<{
  portal: PortalItem;
  typo: CardTypographyTokens;
  onOpen: (tab: AppTab) => void;
}> = React.memo(({portal, typo, onOpen}) => {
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
        onOpen(portal.id);
      }}
      className="vf-3d-portal group rounded-xl p-4 sm:p-5 text-left flex items-center gap-3.5 w-full min-h-[104px]"
    >
      <PortalCosmicStage portal={portal.portalKey} />
      <div className="relative z-10">
        <Orbital3DIcon id={portal.icon} size="lg" active />
      </div>
      <div className="relative z-10 min-w-0 flex-1 vf-text-plate-compact space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`${typo.titleClass} text-[clamp(1.02rem,2.4vw,1.2rem)] font-bold leading-snug break-normal`}>
            {portal.title}
          </h3>
          <ArrowRight className="w-4 h-4 text-sky-300 group-hover:text-amber-300 group-hover:translate-x-1 transition-all shrink-0 mt-1" />
        </div>
        <p className={`${typo.subtitleClass} text-xs leading-relaxed break-words`}>
          {portal.subtitle}
        </p>
      </div>
      <InteractionVfxLayer pulses={pulses} />
    </button>
  );
});

export const HomeDashboard: React.FC<HomeDashboardProps> = React.memo(({
  uiLanguage,
  dubLanguage = 'English',
  workspaceMode,
  onSelectWorkspaceMode,
  hasByokKey = false,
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
  onSaveRecording,
  onAutoDubVideoReady,
  onOpenSettings,
  recordings = [],
  onOpenVideoEditor,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('home'), []);
  const challenge = useMemo(
    () => localizeDefaultSceneIfKnown(getTodaysPersonalizedChallenge(), uiLanguage).scene,
    [uiLanguage],
  );
  const [creatorName, setCreatorName] = useState<string>(() => {
    try {
      return typeof window !== 'undefined' ? (window.localStorage.getItem('voiceforge_creator_name_v1') || '').trim() : '';
    } catch {
      return '';
    }
  });
  const [editingCreatorName, setEditingCreatorName] = useState(false);
  const [creatorNameDraft, setCreatorNameDraft] = useState('');
  const [practiceToolTab, setPracticeToolTab] = useState<'planner' | 'voiceover' | 'clone' | 'export'>('planner');

  const {heroTypo, boothTypo, kpiTypo0, kpiTypo1, kpiTypo2, kpiTypo3, kpiTypo4, portalTypos, cardTypos} = useMemo(() => ({
    heroTypo: getCardTypography('home', 4),
    boothTypo: getCardTypography('home', 5),
    kpiTypo0: getCardTypography('home', 6),
    kpiTypo1: getCardTypography('home', 7),
    kpiTypo2: getCardTypography('home', 8),
    kpiTypo3: getCardTypography('home', 9),
    kpiTypo4: getCardTypography('home', 0),
    portalTypos: [0, 1, 2, 3, 4].map((i) => getCardTypography('home', i)),
    cardTypos: Array.from({length: 10}, (_, i) => getCardTypography('home', i)),
  }), []);

  const portals = useMemo<PortalItem[]>(
    () => [
      {
        id: 'studio',
        title: t.navDubbing || tKey(uiLanguage, 'home.portalStudioTitle'),
        subtitle: t.portalStudioDesc || tKey(uiLanguage, 'home.portalStudioDesc'),
        icon: 'studio',
        tone: 'ice',
        portalKey: 'studio',
        cosmicTheme: 'cyan-wave',
      },
      {
        id: 'drill',
        title: t.navDrill || tKey(uiLanguage, 'home.portalDrillTitle'),
        subtitle: t.portalDrillDesc || tKey(uiLanguage, 'home.portalDrillDesc'),
        icon: 'drill',
        tone: 'amber',
        portalKey: 'drill',
        cosmicTheme: 'solar-flare',
      },
      {
        id: 'voice_editor',
        title: t.navVoiceEditor || tKey(uiLanguage, 'home.portalVoiceTitle'),
        subtitle: t.portalVoiceDesc || tKey(uiLanguage, 'home.portalVoiceDesc'),
        icon: 'voice',
        tone: 'cyan',
        portalKey: 'voice_editor',
        cosmicTheme: 'plasma-fusion',
      },
      {
        id: 'video_editor',
        title: t.navVideoEditor || tKey(uiLanguage, 'home.portalVideoTitle'),
        subtitle: t.portalVideoDesc || tKey(uiLanguage, 'home.portalVideoDesc'),
        icon: 'video',
        tone: 'amber',
        portalKey: 'video_editor',
        cosmicTheme: 'violet-void',
      },
      {
        id: 'arena',
        title: t.navArena || tKey(uiLanguage, 'header.tabArenaLabel'),
        subtitle: '1v1–8v8 Local Practice Lobbies, Hybrid Scoring & Demo XP Ranks',
        icon: 'arena',
        tone: 'amber',
        portalKey: 'drill',
        cosmicTheme: 'crimson-duel',
      },
    ],
    [t, uiLanguage],
  );

  const activePortals = useMemo(
    () =>
      workspaceMode === 'pro'
        ? portals.filter(
            (p) =>
              p.id === 'studio' ||
              p.id === 'voice_editor' ||
              p.id === 'video_editor' ||
              p.id === 'arena',
          )
        : portals,
    [portals, workspaceMode],
  );

  return (
    <div className="space-y-8">
      {/* First-Visit 2-Option Workspace Chooser (Pro Studio vs Practice & Learn) */}
      {workspaceMode === null && (
        <section
          aria-label="Choose your workspace mode"
          className="rounded-2xl border border-amber-400/35 bg-[#090F1D]/95 p-5 sm:p-7 space-y-5"
        >
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-amber-400/20 border border-amber-400/40 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Choose Your Workspace Flow
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              How do you want to use Voice &amp; Dub Forge today?
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Saved takes, video projects, and SFX libraries stay shared across both modes — switch anytime from the top bar.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onSelectWorkspaceMode('pro')}
              className="group rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-500/15 via-[#0B1120] to-[#070B14] p-5 text-left hover:border-amber-300 transition space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-[#05070E]">
                  <Briefcase className="w-4 h-4" />
                  <span>1. Studio Mode (Full Timeline)</span>
                </span>
                <ArrowRight className="w-4 h-4 text-amber-300 group-hover:translate-x-1 transition" />
              </div>
              <div className="text-base font-bold text-white">
                Full Multi-Track Dubbing, Voice Editor &amp; Video Editor
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Full timeline workspace with all transitions, keyframes, AI stem tracks, voiceover tools, and advanced controls open by default.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectWorkspaceMode('practice')}
              className="group rounded-xl border border-cyan-400/45 bg-gradient-to-br from-cyan-500/15 via-[#0B1120] to-[#070B14] p-5 text-left hover:border-cyan-300 transition space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-3 py-1 text-xs font-extrabold text-[#05070E]">
                  <GraduationCap className="w-4 h-4" />
                  <span>2. Practice Mode (Guided + Full AI)</span>
                </span>
                <ArrowRight className="w-4 h-4 text-cyan-300 group-hover:translate-x-1 transition" />
              </div>
              <div className="text-base font-bold text-white">
                AI Practice Planner, Drills, Arena &amp; Full AI Studio Tools
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Guided Practice Mode: clean recording &amp; dubbing focus with expandable editing &amp; AI tools, plus drills &amp; arena.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Compact Greeting & Optional Display Name Chip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        {editingCreatorName ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = creatorNameDraft.trim().slice(0, 40);
              if (!clean) return;
              setCreatorName(clean);
              setEditingCreatorName(false);
              try {
                window.localStorage.setItem('voiceforge_creator_name_v1', clean);
              } catch {
                // ignore storage errors
              }
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <label htmlFor="home-creator-name" className="text-xs font-semibold text-slate-300">
              Your name:
            </label>
            <input
              id="home-creator-name"
              type="text"
              maxLength={40}
              value={creatorNameDraft}
              onChange={(e) => setCreatorNameDraft(e.target.value)}
              placeholder="Enter your name..."
              className="w-48 rounded-lg border border-slate-700 bg-[#0B111E] px-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-cyan-400 hover:bg-cyan-300 px-2.5 py-1 text-xs font-bold text-[#05070E]"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingCreatorName(false)}
              className="text-xs text-slate-400 hover:text-slate-200 px-1.5"
            >
              Cancel
            </button>
          </form>
        ) : (
          <>
            <div className="text-sm font-semibold text-slate-200">
              {creatorName ? (
                <>
                  Welcome back, <span className="text-amber-300 font-bold">{creatorName}</span>
                </>
              ) : (
                <span>Welcome to Voice &amp; Dub Forge</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatorNameDraft(creatorName);
                setEditingCreatorName(true);
              }}
              className="text-xs font-medium text-slate-400 hover:text-cyan-300 transition"
            >
              {creatorName ? 'Change name' : '+ Set your name'}
            </button>
          </>
        )}
      </div>

      {/* Simple 3-Step Getting Started Strip */}
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Pick a Tool', hint: 'below', active: true},
          {num: 2, label: 'Record or Upload', hint: 'audio / video'},
          {num: 3, label: 'Edit & Export', hint: 'zero watermark'},
        ]}
        modeHint={workspaceMode === 'pro' ? 'Studio Mode · All tools open' : 'Practice Mode · Simple guided view'}
      />

      {/* Tactile 3D Studio Launchpad — strictly filtered by Pro vs Practice mode */}
      {onNavigate && workspaceMode !== null && (
        <section
          aria-label={tKey(uiLanguage, 'home.workspacesAria')}
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            workspaceMode === 'pro' ? 'lg:grid-cols-4' : 'lg:grid-cols-5'
          } gap-4`}
        >
          {activePortals.map((portal, idx) => (
            <WorkspacePortalCard
              key={portal.id}
              portal={portal}
              typo={portalTypos[idx % portalTypos.length]}
              onOpen={onNavigate}
            />
          ))}
        </section>
      )}

      {/* Studio Mode Quick Strip + Shared AI Voiceover Storytelling */}
      {workspaceMode === 'pro' && onNavigate && (
        <>
          <section className="rounded-xl border border-amber-400/25 bg-[#0A101D]/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-200">
              <strong className="text-amber-300">Studio Mode Active:</strong>{' '}
              <span>{totalRecordings} shared saved audio take(s) &amp; saved video projects ready across Dubbing, Voice Editor, and Video Editor — full timeline &amp; AI tools open by default.</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-xs font-extrabold text-[#05070E]"
              >
                Open Dubbing
              </button>
              <button
                type="button"
                onClick={() => onNavigate('video_editor')}
                className="rounded-lg border border-white/15 bg-[#111625] hover:bg-white/10 px-3 py-1.5 text-xs font-bold text-white"
              >
                Open Video Editor
              </button>
            </div>
          </section>

          <SimpleDisclosureSection
            title="AI Story Voiceover Studio"
            subtitle="Write or speak a short story to generate timed narration in multiple voices."
            badge="Optional"
            defaultOpen={false}
          >
            <BeginnerVoiceoverStudio dubLanguage={dubLanguage} />
          </SimpleDisclosureSection>
        </>
      )}

      {/* Practice Mode: Sleek 4-Tab Practice Toolkit + Hero Challenge + Stats */}
      {workspaceMode === 'practice' && (
        <>
          <section className="rounded-2xl border border-slate-800/90 bg-[#0B111E]/95 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white">Practice Toolkit</h2>
                <p className="text-xs text-slate-400">Everything you need in 4 simple tabs — zero clutter.</p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Practice toolkit tools">
                {(
                  [
                    {id: 'planner', label: '1. Practice Plan'},
                    {id: 'voiceover', label: '2. AI Voiceover'},
                    ...(onSaveRecording && onAutoDubVideoReady && onOpenSettings
                      ? [{id: 'clone' as const, label: '3. Voice Clone'}]
                      : []),
                    ...(onOpenVideoEditor ? [{id: 'export' as const, label: '4. Quick Export'}] : []),
                  ] as Array<{id: 'planner' | 'voiceover' | 'clone' | 'export'; label: string}>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={practiceToolTab === tab.id}
                    onClick={() => setPracticeToolTab(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition whitespace-nowrap ${
                      practiceToolTab === tab.id
                        ? 'bg-cyan-400 text-[#05070E] border-cyan-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {practiceToolTab === 'planner' && (
              <BeginnerPracticePlanner
                uiLanguage={uiLanguage}
                dubLanguage={dubLanguage}
                hasByokKey={hasByokKey}
                onLaunchExercise={onLaunchChallenge}
              />
            )}
            {practiceToolTab === 'voiceover' && (
              <BeginnerVoiceoverStudio dubLanguage={dubLanguage} />
            )}
            {practiceToolTab === 'clone' && onSaveRecording && onAutoDubVideoReady && onOpenSettings && (
              <PracticeVoiceCloneStudio
                dubLanguage={dubLanguage}
                hasByokKey={hasByokKey}
                onSaveRecording={onSaveRecording}
                onAutoDubVideoReady={onAutoDubVideoReady}
                onOpenSettings={onOpenSettings}
              />
            )}
            {practiceToolTab === 'export' && onOpenVideoEditor && (
              <BeginnerExportStudio
                recordings={recordings}
                dubLanguage={dubLanguage}
                hasByokKey={hasByokKey}
                onOpenVideoEditor={onOpenVideoEditor}
              />
            )}
          </section>

      {/* Hero Banner: Today's Personalized Challenge */}
      <section aria-labelledby="home-hero-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          data-cosmic-theme="solar-flare"
          className="lg:col-span-7 vf-cosmic-surface rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <CosmicSceneBackdrop variant="home_daily_hero" />
          <div className="vf-text-plate space-y-3.5">
            <div className={`${heroTypo.kickerClass} flex flex-wrap items-center gap-2 text-xs`}>
              <span className="vf-badge-light rounded px-2 py-0.5 font-extrabold tracking-widest">{t.heroBadge}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="vf-ink-white font-semibold">{challenge.genreName}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="vf-ink-ice font-semibold">{challenge.language}</span>
            </div>

            <h1
              id="home-hero-heading"
              className={`${heroTypo.titleClass} text-[clamp(1.6rem,4.8vw,2.25rem)] font-bold leading-tight break-words`}
            >
              {challenge.title}
            </h1>

            <p className={`${heroTypo.bodyClass} text-sm sm:text-base leading-relaxed max-w-2xl`}>
              {challenge.sceneSummary} {challenge.directorBrief}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm vf-ink-light tabular-nums">
              <span>
                {t.targetPitchLbl}: <strong className={`${heroTypo.valueClass} vf-ink-ice font-bold`}>{formatLocaleNumber(uiLanguage, challenge.targetPitchHz)} Hz</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">/</span>
              <span>
                {t.targetPaceLbl}: <strong className={`${heroTypo.valueClass} vf-ink-warm font-bold`}>{formatLocaleNumber(uiLanguage, challenge.targetWpm)} WPM</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">/</span>
              <span>
                {t.runtimeLbl}: <strong className={`${heroTypo.valueClass} vf-ink-white font-bold`}>{formatLocaleSeconds(uiLanguage, challenge.durationSec, 0)}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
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
          <div className="relative z-10 vf-text-plate space-y-2.5">
            <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md vf-badge-light text-xs font-extrabold ${boothTypo.titleClass} !text-[#05070E] [text-shadow:none]`}>
              <Mic2 className="w-3.5 h-3.5 text-[#05070E]" />
              <span>{t.heroBoothBadge}</span>
            </div>
            <p className={`${boothTypo.bodyClass} text-sm vf-ink-white leading-relaxed`}>
              {t.heroBoothDesc}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Stats Strip + Offline XP Progress — each KPI gets a distinct non-repeated font + cosmic scene */}
      <section
        aria-label={tKey(uiLanguage, 'home.kpiSummaryAria')}
        className="grid grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div data-cosmic-theme="solar-flare" className="vf-cosmic-subcard rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_streak" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpiTypo0.titleClass} text-[clamp(0.88rem,2.5vw,1.1rem)] font-bold leading-snug break-words`}>{t.kpiStreak}</div>
            <div className={`${kpiTypo0.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, streakDays)} {tPlural(uiLanguage, 'meta.day', streakDays)}
            </div>
            <div className={`${kpiTypo0.bodyClass} text-xs leading-snug`}>
              {streakDays > 0 ? t.activeStreakLbl : t.recordTodayLbl}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="emerald-crown" className="vf-cosmic-subcard rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_xp" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpiTypo1.titleClass} flex items-center gap-1.5 text-[clamp(0.88rem,2.5vw,1.1rem)] font-bold leading-snug break-words`}>
              <Trophy className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{t.kpiXp}</span>
            </div>
            <div className={`${kpiTypo1.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-emerald`}>
              {formatLocaleNumber(uiLanguage, totalXp)} XP
            </div>
            <div className={`${kpiTypo1.bodyClass} text-xs leading-snug break-words`}>
              {tKey(uiLanguage, 'meta.lvRankLabel', {
                level: formatLocaleNumber(uiLanguage, xpLevel),
                rank: getXpRankTitle(xpLevel, uiLanguage),
              })}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="sapphire-prism" className="vf-cosmic-subcard rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_recordings" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpiTypo2.titleClass} text-[clamp(0.88rem,2.5vw,1.1rem)] font-bold leading-snug break-words`}>{t.kpiRecordings}</div>
            <div className={`${kpiTypo2.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, totalRecordings)}
            </div>
            <div className={`${kpiTypo2.bodyClass} text-xs vf-ink-ice leading-snug`}>
              {totalRecordings > 0 ? t.savedLocallyLbl : t.noRecordingsLbl}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="violet-void" className="vf-cosmic-subcard rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_score" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpiTypo3.titleClass} text-[clamp(0.88rem,2.5vw,1.1rem)] font-bold leading-snug break-words`}>{t.kpiScore}</div>
            <div className={`${kpiTypo3.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-warm`}>
              {hasAnalyzedTakes
                ? `${formatLocaleNumber(uiLanguage, avgScore)}/${formatLocaleNumber(uiLanguage, 100)}`
                : `${formatLocaleNumber(uiLanguage, 0)}/${formatLocaleNumber(uiLanguage, 100)}`}
            </div>
            <div className={`${kpiTypo3.bodyClass} text-xs leading-snug`}>
              {hasAnalyzedTakes ? t.scorePillarsLbl : t.analyzeTakePrompt}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="cyan-wave" className="col-span-2 lg:col-span-1 vf-cosmic-subcard rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_pace" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpiTypo4.titleClass} text-[clamp(0.88rem,2.5vw,1.1rem)] font-bold leading-snug break-words`}>{t.kpiPace}</div>
            <div className={`${kpiTypo4.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-ice`}>
              {hasAnalyzedTakes
                ? `${formatLocaleNumber(uiLanguage, avgWpm)} WPM`
                : `${formatLocaleNumber(uiLanguage, 0)} WPM`}
            </div>
            <div className={`${kpiTypo4.bodyClass} text-xs leading-snug`}>
              {hasAnalyzedTakes ? t.acrossTakesLbl : t.noAnalyzedTakesLbl}
            </div>
          </div>
        </div>
      </section>
        </>
      )}

      {/* Reserved Future AdSense Slot Spacer (prevents any overlap with interactive studio buttons) */}
      {ENABLE_ADSENSE_SLOTS && (
        <aside
          aria-label="Sponsored placement"
          className="my-6 min-h-[100px] rounded-xl border border-white/10 bg-[#070A12]/60 flex items-center justify-center text-xs text-slate-400"
        >
          Ad placement container
        </aside>
      )}
      <AdCooldownModal isOpen={false} onComplete={() => {}} />

      {/* Rich Editorial & SEO Guide Section (Always visible in HTML DOM for users & AdSense review) */}
      <article
        aria-labelledby="seo-what-is-voiceforge"
        className="mt-8 space-y-8 rounded-2xl border border-white/[0.08] bg-[#070B14]/90 p-5 sm:p-8 text-slate-200"
      >
        {/* What is Voice & Dub Forge? */}
        <section className="space-y-3">
          <h2 id="seo-what-is-voiceforge" className="text-2xl sm:text-3xl font-bold text-white">
            What is Voice &amp; Dub Forge?
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Voice &amp; Dub Forge (voice-forge.in) is a free, browser-first voice-over, multilingual dubbing, and audio post-production workstation built for solo creators, Hindi and regional dubbing artists, podcast hosts, narrators, and video editors. Instead of forcing creators to jump between separate apps for voice recording, noise reduction, vocal stem separation, script timing, and video mixing, Voice &amp; Dub Forge brings every essential studio tool together inside one fast, privacy-respecting web application powered by the native Web Audio API.
          </p>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Whether you are rehearsing dramatic anime dialogues, tightening timing for YouTube documentary narration, removing original vocals from a clip to lay down your own voice, or fine-tuning EQ and compression before exporting a broadcast-ready track, Voice &amp; Dub Forge runs directly inside your desktop or mobile browser without requiring heavy desktop software installations.
          </p>
        </section>

        {/* How It Works (3 Simple Steps) */}
        <section aria-labelledby="seo-how-it-works" className="space-y-4">
          <h2 id="seo-how-it-works" className="text-xl sm:text-2xl font-bold text-amber-200">
            How It Works in 3 Simple Steps
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#0D1322]/90 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Step 1 · Record or Upload
              </div>
              <h3 className="text-base font-bold text-white">Capture Fresh Audio or Import Media</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Open the Dubbing Studio to record straight from your microphone using timed cue cards in 45 languages, or import an existing WAV, MP3, or MP4 clip directly from your device into the Voice or Video Editor.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0D1322]/90 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Step 2 · Polish &amp; Sync
              </div>
              <h3 className="text-base font-bold text-white">Apply Studio DSP, Stems &amp; Lip-Sync</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Trim silence cleanly, normalize levels to -1 dB, shape your tone with 13 real-time audio controls (pitch, formant, EQ, noise gate, compressor, de-esser), isolate vocals from background music, and align voice timing automatically against video speech cues.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0D1322]/90 p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Step 3 · Export &amp; Publish
              </div>
              <h3 className="text-base font-bold text-white">Download Ready-to-Use Masters</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Export lossless WAV or compact MP3 vocal tracks, save standalone SRT or WebVTT subtitle files, capture PNG video thumbnails, or render complete multi-track WebM videos with burned-in captions and auto-ducked background music.
              </p>
            </div>
          </div>
        </section>

        {/* Key Features */}
        <section aria-labelledby="seo-key-features" className="space-y-4">
          <h2 id="seo-key-features" className="text-xl sm:text-2xl font-bold text-sky-200">
            Key Studio Features for Voice &amp; Video Creators
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/[0.07] bg-[#0B101D] p-4 space-y-1.5">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Hindi &amp; 45-Language Dubbing Practice
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Switch your interface language independently from your practice script language. Rehearse Hindi, Hinglish, English, Spanish, Japanese, Korean, Arabic, and 38 other languages with syllable-paced cue bars and live microphone level monitoring.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0B101D] p-4 space-y-1.5">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Pro Vocal Effects &amp; Stem Separation
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Cut awkward pauses with non-destructive Undo/Redo waveform trimming, dial in podcast warmth or trailer bass via one-click presets, and separate center vocals from stereo instrumental tracks for clean re-dubbing.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0B101D] p-4 space-y-1.5">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Multi-Track Video Mixing &amp; Auto-Ducking
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Combine video footage, dubbed narration, and background music through a 3-bus mixer with automatic voice-priority BGM ducking, color grading presets, clip transitions, timed captions, and common SFX bookmarking.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0B101D] p-4 space-y-1.5">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Lightweight PWA for Budget Phones
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Built with on-demand lazy loading and client-side Web Audio processing so Voice &amp; Dub Forge starts smoothly even on low-memory 2 GB RAM Android devices and keeps your personal takes stored offline in IndexedDB.
              </p>
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions (Collapsible accordions keep every answer in DOM cleanly) */}
        <section aria-labelledby="seo-faq" className="space-y-3">
          <h2 id="seo-faq" className="text-xl sm:text-2xl font-bold text-emerald-200">
            Frequently Asked Questions (FAQ)
          </h2>
          <div className="space-y-2">
            <details className="rounded-xl border border-slate-800 bg-[#0B101D] p-4 group">
              <summary className="cursor-pointer text-sm sm:text-base font-bold text-white list-none flex items-center justify-between gap-2">
                <span>1. Is Voice &amp; Dub Forge free to use?</span>
                <span className="text-xs text-slate-400 group-open:hidden">+</span>
                <span className="text-xs text-cyan-300 hidden group-open:inline">−</span>
              </summary>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Yes. Core dubbing practice, microphone recording, waveform trimming, vocal effects, stem separation, multi-track video mixing, and WAV/MP3/WebM exports are free to use directly in your browser. Optional AI features use your own Bring Your Own Key (BYOK) API key so you stay in control of your usage.
              </p>
            </details>
            <details className="rounded-xl border border-slate-800 bg-[#0B101D] p-4 group">
              <summary className="cursor-pointer text-sm sm:text-base font-bold text-white list-none flex items-center justify-between gap-2">
                <span>2. Which browsers and devices are supported?</span>
                <span className="text-xs text-slate-400 group-open:hidden">+</span>
                <span className="text-xs text-cyan-300 hidden group-open:inline">−</span>
              </summary>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Voice &amp; Dub Forge works on modern versions of Google Chrome, Microsoft Edge, Brave, Safari, and Firefox across Windows, macOS, Linux, and Android smartphones. For live microphone capture and PWA installation, always access the site over HTTPS.
              </p>
            </details>
            <details className="rounded-xl border border-slate-800 bg-[#0B101D] p-4 group">
              <summary className="cursor-pointer text-sm sm:text-base font-bold text-white list-none flex items-center justify-between gap-2">
                <span>3. What audio and video file formats does Voice &amp; Dub Forge support?</span>
                <span className="text-xs text-slate-400 group-open:hidden">+</span>
                <span className="text-xs text-cyan-300 hidden group-open:inline">−</span>
              </summary>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                You can import standard browser-playable audio files such as WAV, MP3, OGG, M4A, and FLAC, along with MP4 and WebM video clips. Finished projects export as lossless WAV, compressed MP3, WebM video, SRT/WebVTT subtitle files, and PNG frame thumbnails.
              </p>
            </details>
            <details className="rounded-xl border border-slate-800 bg-[#0B101D] p-4 group">
              <summary className="cursor-pointer text-sm sm:text-base font-bold text-white list-none flex items-center justify-between gap-2">
                <span>4. How is my voice and audio privacy handled?</span>
                <span className="text-xs text-slate-400 group-open:hidden">+</span>
                <span className="text-xs text-cyan-300 hidden group-open:inline">−</span>
              </summary>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Your microphone captures audio strictly while recording is active, and DSP effects, stem separation, and video rendering run locally inside your browser. Saved studio takes and drafts remain on your own device via IndexedDB and localStorage rather than being uploaded to any public server.
              </p>
            </details>
            <details className="rounded-xl border border-slate-800 bg-[#0B101D] p-4 group">
              <summary className="cursor-pointer text-sm sm:text-base font-bold text-white list-none flex items-center justify-between gap-2">
                <span>5. Can I export edited audio and dubbed videos for YouTube or Reels?</span>
                <span className="text-xs text-slate-400 group-open:hidden">+</span>
                <span className="text-xs text-cyan-300 hidden group-open:inline">−</span>
              </summary>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Yes. All exported WAV, MP3, SRT, WebVTT, PNG, and WebM files download straight to your device storage and include zero watermarks, making them ready for YouTube, Instagram Reels, podcasts, client voice-over auditions, and educational lessons.
              </p>
            </details>
          </div>
        </section>
      </article>
    </div>
  );
});
