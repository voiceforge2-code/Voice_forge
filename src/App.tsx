import {lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  DEFAULT_DRILL_SCENES,
  getGenreById,
  getTodaysPersonalizedChallenge,
  type ArchetypePreset,
  type DrillScene,
  type ProgressEntry,
} from './data/voiceCatalog';
import type {LegalSectionId} from './data/legalData';
import {localizeDefaultSceneIfKnown} from './data/offlineLocalizedScenes';
import {getHtmlLangTag, getUiStrings, isRtlLanguage, tKey} from './utils/i18n';
import {
  clearAllUserProgressAsync,
  computeProgressSummary,
  dismissOnboardingGuidePermanently,
  deleteStoredRecordingFromIdb,
  getStoredByokKey,
  hasAnyAiProviderConfigured,
  loadActiveTakeId,
  loadBonusXp,
  loadFavoritePresetIds,
  loadProgressEntries,
  loadStoredRecordingsFromIdb,
  loadDubLanguagePreference,
  loadUiLanguagePreference,
  loadWorkspaceMode,
  recordOnboardingVisit,
  resolveNextActiveTakeId,
  sanitizeProgressEntry,
  saveActiveTakeId,
  saveBonusXp,
  saveFavoritePresetIds,
  saveProgressEntries,
  saveStoredByokKey,
  saveStoredRecordingItemToIdb,
  saveDubLanguagePreference,
  saveUiLanguagePreference,
  saveWorkspaceMode,
  updateStoredRecordingAudioInIdb,
  type StoredRecordingEntry,
  type WorkspaceMode,
} from './utils/gateAndStorage';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {Header, type AppTab} from './components/Header';
import {Footer} from './components/Footer';
import {HomeDashboard} from './components/HomeDashboard';
import {LevelUpCelebration, type LevelUpEvent} from './components/LevelUpCelebration';
import {GuidedOnboardingTour} from './components/GuidedOnboardingTour';
import {CosmicSpaceBackdrop} from './components/CosmicSpaceBackdrop';
import {AuthModal} from './components/AuthModal';
import {UserProfileModal} from './components/UserProfileModal';
import {ByokSettingsModal} from './components/ByokSettingsModal';
import {ForgeGuideAssistant} from './components/ForgeGuideAssistant';

// Lazy-load heavy studio screens on demand so Home stays fast & light on 2 GB RAM Android devices
const DubStudio = lazy(() => import('./components/DubStudio').then((m) => ({default: m.DubStudio})));
const NewDrillView = lazy(() => import('./components/NewDrillView').then((m) => ({default: m.NewDrillView})));
const ProgressView = lazy(() => import('./components/ProgressView').then((m) => ({default: m.ProgressView})));
const GuidesView = lazy(() => import('./components/GuidesView').then((m) => ({default: m.GuidesView})));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({default: m.SettingsView})));
const LegalView = lazy(() => import('./components/LegalView').then((m) => ({default: m.LegalView})));
const VoiceEditorView = lazy(() => import('./components/VoiceEditorView').then((m) => ({default: m.VoiceEditorView})));
const VideoEditorView = lazy(() => import('./components/VideoEditorView').then((m) => ({default: m.VideoEditorView})));
const ArenaView = lazy(() => import('./components/ArenaView').then((m) => ({default: m.ArenaView})));
import {
  getStoredAuthSession,
  signOutUser,
  subscribeToAuthSession,
  type AuthSession,
} from './utils/auth';
import {CosmicPointerVfxLayer} from './components/CosmicPointerVfxLayer';
import {
  BLACK_HOLE_SWAP_DELAY_MS,
  CosmicRouteTransitionLayer,
  getRouteStageClass,
} from './components/CosmicSpatialTransition';
import {prewarmCosmicPhotos} from './utils/cosmicAssetRegistry';
import {audioBufferToChannels, encodeWavFromChannels} from './utils/audioAnalysis';

export default function App() {
  const isOnline = useOnlineStatus();

  const [initialArenaCode] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('arena') || '';
    }
    return '';
  });

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('arena')) return 'arena';
      if (params.get('autostart') === '1') return 'studio';
    }
    return 'home';
  });
  const [renderedTab, setRenderedTab] = useState<AppTab>(activeTab);
  const [navSeq, setNavSeq] = useState<number>(0);
  const [revealSeq, setRevealSeq] = useState<number>(0);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const activeTabRef = useRef<AppTab>(activeTab);
  const swapTimerRef = useRef<number | null>(null);
  activeTabRef.current = activeTab;

  useEffect(() => {
    // Skip aggressive background image prewarming on low-RAM / mobile devices (e.g., 2 GB RAM Android)
    const nav = typeof navigator !== 'undefined' ? (navigator as {deviceMemory?: number}) : undefined;
    const isLowRamOrSmallScreen =
      (typeof nav?.deviceMemory === 'number' && nav.deviceMemory <= 4) ||
      (typeof window !== 'undefined' && window.innerWidth < 1024);
    if (isLowRamOrSmallScreen) return;
    const cancelPrewarm = prewarmCosmicPhotos();
    return () => {
      cancelPrewarm();
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.vfTransitioning = 'false';
      }
      if (swapTimerRef.current !== null) {
        window.clearTimeout(swapTimerRef.current);
        swapTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.vfTransitioning = isTransitioning ? 'true' : 'false';
    }
  }, [isTransitioning]);

  const navigateTab = useCallback((nextTab: AppTab) => {
    if (activeTabRef.current === nextTab) return;

    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }

    activeTabRef.current = nextTab;
    setActiveTab(nextTab);
    setRenderedTab(nextTab);
    setRevealSeq((r) => r + 1);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || nextTab === 'legal') {
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.vfTransitioning = 'false';
      }
      setIsTransitioning(false);
      return;
    }

    // Freeze non-essential CSS animations & background rAF loops synchronously at t = 0ms
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.vfTransitioning = 'true';
    }
    setIsTransitioning(true);
    setNavSeq((n) => n + 1);
    swapTimerRef.current = window.setTimeout(() => {
      swapTimerRef.current = null;
      if (activeTabRef.current === nextTab) {
        setRenderedTab(nextTab);
      }
    }, BLACK_HOLE_SWAP_DELAY_MS);
  }, []);

  const handleTransitionComplete = useCallback(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.vfTransitioning = 'false';
    }
    setRenderedTab(activeTabRef.current);
    setIsTransitioning(false);
  }, []);

  const [uiLanguage, setUiLanguage] = useState<string>(() => loadUiLanguagePreference());
  const [dubLanguage, setDubLanguage] = useState<string>(() => loadDubLanguagePreference());
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode | null>(() => loadWorkspaceMode());
  const [onboardingState] = useState<{visitCount: number; showGuide: boolean}>(() =>
    recordOnboardingVisit(),
  );
  const [isTourOpen, setIsTourOpen] = useState<boolean>(() => onboardingState.showGuide);
  const [legalSection, setLegalSection] = useState<LegalSectionId>('privacy');
  const [pendingVideoProjectId, setPendingVideoProjectId] = useState<string | null>(null);
  const [pendingAutoDubVideo, setPendingAutoDubVideo] = useState<File | null>(null);
  const [activeScene, setActiveScene] = useState<DrillScene>(() => {
    const initialDubLang = loadDubLanguagePreference();
    return localizeDefaultSceneIfKnown(getTodaysPersonalizedChallenge(), initialDubLang).scene;
  });
  const [progressEntries, setProgressEntries] = useState<ProgressEntry[]>(() =>
    loadProgressEntries(),
  );
  const [recordings, setRecordings] = useState<StoredRecordingEntry[]>([]);
  const [recordingsLoading, setRecordingsLoading] = useState<boolean>(true);
  const [storageWarning, setStorageWarning] = useState<string>('');
  const [favoritePresetIds, setFavoritePresetIds] = useState<string[]>(() =>
    loadFavoritePresetIds(),
  );
  const [bonusXp, setBonusXp] = useState<number>(() => loadBonusXp());
  const [byokKey, setByokKey] = useState<string>(() => getStoredByokKey());
  const [hasSharedProxy, setHasSharedProxy] = useState<boolean>(false);
  const [hasAiConfigured, setHasAiConfigured] = useState<boolean>(
    () => Boolean(getStoredByokKey()) || hasAnyAiProviderConfigured(),
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getStoredAuthSession());
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserProfileModalOpen, setIsUserProfileModalOpen] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(() => loadActiveTakeId());

  const handleAuthenticated = useCallback((session: AuthSession) => {
    setAuthCallbackError(null);
    setAuthSession(session);
  }, []);

  const handleSignOut = useCallback(() => {
    setAuthCallbackError(null);
    setAuthSession(null);
    void signOutUser();
  }, []);

  useEffect(() => {
    return subscribeToAuthSession(
      (session) => {
        setAuthSession(session);
        if (session) {
          setAuthCallbackError(null);
          setIsAuthModalOpen(false);
        }
      },
      () => {
        setIsPasswordRecovery(true);
        setIsUserProfileModalOpen(true);
      },
      (errMessage) => {
        setAuthCallbackError(errMessage);
        setIsAuthModalOpen(true);
      },
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    setRecordingsLoading(true);
    void loadStoredRecordingsFromIdb()
      .then((res) => {
        if (cancelled) return;
        setRecordings(res.recordings);
        setActiveTakeId((prev) => {
          const resolved = resolveNextActiveTakeId(res.recordings, prev);
          saveActiveTakeId(resolved);
          return resolved;
        });
        if (res.error) {
          setStorageWarning(res.error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRecordingsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChangeUiLanguage = useCallback((lang: string) => {
    const cleaned = lang.trim() || 'English';
    setUiLanguage(cleaned);
    saveUiLanguagePreference(cleaned);
  }, []);

  const handleChangeDubLanguage = useCallback((lang: string) => {
    const cleaned = lang.trim() || 'English';
    setDubLanguage(cleaned);
    saveDubLanguagePreference(cleaned);
    setActiveScene((prev) => {
      const {scene: localized, translatedOffline} = localizeDefaultSceneIfKnown(prev, cleaned);
      return translatedOffline ? localized : {...prev, language: cleaned};
    });
  }, []);

  const handleUpdateScene = useCallback((scene: DrillScene) => {
    setActiveScene(scene);
    if (scene.language?.trim()) {
      const cleaned = scene.language.trim();
      setDubLanguage(cleaned);
      saveDubLanguagePreference(cleaned);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {sharedGeminiProxy?: boolean} | null) => {
        if (cancelled) return;
        const proxyOn = Boolean(data?.sharedGeminiProxy);
        setHasSharedProxy(proxyOn);
        setHasAiConfigured(proxyOn || hasAnyAiProviderConfigured() || Boolean(getStoredByokKey()));
      })
      .catch(() => {
        // Offline or dev static mode — keep local key check
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshAiState = useCallback(
    (nextGeminiKey?: string) => {
      if (typeof nextGeminiKey === 'string') {
        setByokKey(nextGeminiKey);
      } else {
        setByokKey(getStoredByokKey());
      }
      setHasAiConfigured(
        hasSharedProxy || hasAnyAiProviderConfigured() || Boolean(getStoredByokKey()),
      );
    },
    [hasSharedProxy],
  );

  const handleSaveByokKey = useCallback(
    (_nextKey?: string) => {
      handleRefreshAiState();
    },
    [handleRefreshAiState],
  );

  const handleSaveProgress = useCallback((entry: ProgressEntry) => {
    const clean = sanitizeProgressEntry(entry);
    setProgressEntries((prev) => {
      const updated = [...prev, clean];
      saveProgressEntries(updated);
      return updated;
    });
  }, []);

  const handleSelectActiveTake = useCallback((takeId: string | null) => {
    const cleaned = typeof takeId === 'string' && takeId.trim() ? takeId.trim() : null;
    setActiveTakeId(cleaned);
    saveActiveTakeId(cleaned);
  }, []);

  const handleSaveRecording = useCallback((rec: StoredRecordingEntry) => {
    setStorageWarning('');
    setRecordings((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)]);
    setActiveTakeId(rec.id);
    saveActiveTakeId(rec.id);
    void saveStoredRecordingItemToIdb(rec).then((res) => {
      if (!res.ok && res.error) {
        setStorageWarning(res.error);
      }
    });
  }, []);

  const handleUpdateRecordingAudio = useCallback(
    (id: string, durationSec: number, audioBlob: Blob, mimeType: string) => {
      setStorageWarning('');
      setRecordings((prev) =>
        prev.map((r) =>
          r.id === id ? {...r, durationSec, audioBlob, audioBase64: undefined, mimeType} : r,
        ),
      );
      void updateStoredRecordingAudioInIdb(id, durationSec, audioBlob, mimeType).then((res) => {
        if (!res.ok && res.error) {
          setStorageWarning(res.error);
        }
      });
    },
    [],
  );

  const handleUpdateTakeBuffer = useCallback(
    (takeId: string, updatedBuffer: AudioBuffer) => {
      const wavBytes = encodeWavFromChannels(audioBufferToChannels(updatedBuffer), updatedBuffer.sampleRate);
      const blob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});
      handleUpdateRecordingAudio(takeId, updatedBuffer.duration, blob, 'audio/wav');
    },
    [handleUpdateRecordingAudio],
  );

  const handleDeleteRecording = useCallback((id: string) => {
    setStorageWarning('');
    setRecordings((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      setActiveTakeId((cur) => {
        if (cur && cur !== id) return cur;
        const fallback = resolveNextActiveTakeId(remaining, null);
        saveActiveTakeId(fallback);
        return fallback;
      });
      return remaining;
    });
    void deleteStoredRecordingFromIdb(id);
  }, []);

  const handleResetProgress = useCallback(() => {
    void clearAllUserProgressAsync();
    setProgressEntries([]);
    setRecordings([]);
    setActiveTakeId(null);
    saveActiveTakeId(null);
    setBonusXp(0);
    setStorageWarning('');
  }, []);

  const handleToggleFavoritePreset = useCallback((presetId: string) => {
    setFavoritePresetIds((prev) => {
      const next = prev.includes(presetId)
        ? prev.filter((id) => id !== presetId)
        : [...prev, presetId];
      saveFavoritePresetIds(next);
      return next;
    });
  }, []);

  const handleAwardXp = useCallback((amount: number) => {
    if (amount <= 0) return;
    setBonusXp((prev) => {
      const next = prev + amount;
      saveBonusXp(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = getHtmlLangTag(uiLanguage);
      document.documentElement.dir = isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr';
      const ui = getUiStrings(uiLanguage);
      const legalTitleMap: Record<LegalSectionId, string> = {
        privacy: ui.footerPrivacy,
        terms: ui.footerTerms,
        disclaimer: ui.footerDisclaimer,
        about: ui.footerAbout,
        contact: ui.footerContact,
      };
      const tabTitleMap: Record<AppTab, string> = {
        home: '',
        studio: ui.navDubbing,
        voice_editor: ui.navVoiceEditor,
        video_editor: ui.navVideoEditor,
        drill: ui.navDrill,
        arena: ui.navArena,
        progress: ui.navProgress,
        guides: ui.navGuides,
        settings: ui.navSettings,
        legal: legalTitleMap[legalSection] || ui.footerPrivacy,
      };
      const tabLabel = tabTitleMap[activeTab];
      document.title = tabLabel
        ? tKey(uiLanguage, 'meta.appTitleTab', {tab: tabLabel})
        : tKey(uiLanguage, 'meta.appTitle');
    }
  }, [uiLanguage, activeTab, legalSection]);

  const handleSelectArchetype = useCallback((preset: ArchetypePreset) => {
    const genre = getGenreById(preset.genreId);
    const scene: DrillScene = {
      id: `archetype-${preset.id}`,
      title: preset.title,
      language: preset.language,
      genreId: genre.id,
      genreName: genre.name,
      mimicTarget: preset.mimicTarget,
      durationSec: 20,
      sceneSummary: preset.summary,
      directorBrief: tKey(uiLanguage, 'meta.targetArchetypePrefix', {
        target: preset.mimicTarget,
        summary: preset.summary,
      }),
      targetPitchHz: preset.targetPitchHz,
      targetWpm: preset.targetWpm,
      storyboardImage: genre.storyboardImage,
      lines: [
        {
          id: `${preset.id}-1`,
          speaker: preset.mimicTarget.toUpperCase(),
          text: preset.sampleLine,
          emotionCue: genre.cueStyle,
          startSec: 0,
          endSec: 8,
        },
        ...(DEFAULT_DRILL_SCENES[genre.id]?.lines.slice(1) || []),
      ],
    };
    setActiveScene(scene);
    setDubLanguage(preset.language);
    saveDubLanguagePreference(preset.language);
    navigateTab('studio');
  }, [navigateTab]);

  const summary = useMemo(
    () => computeProgressSummary(progressEntries, recordings, new Date(), bonusXp),
    [progressEntries, recordings, bonusXp],
  );

  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const prevLevelRankRef = useRef<{level: number; rank: string} | null>(null);

  useEffect(() => {
    if (recordingsLoading) return;
    const prev = prevLevelRankRef.current;
    if (!prev) {
      prevLevelRankRef.current = {level: summary.xpLevel, rank: summary.rankTitle};
      return;
    }
    if (summary.xpLevel > prev.level || summary.rankTitle !== prev.rank) {
      setLevelUpEvent({
        prevLevel: prev.level,
        newLevel: summary.xpLevel,
        prevRank: prev.rank,
        newRank: summary.rankTitle,
        totalXp: summary.totalXp,
        isRankUp: summary.rankTitle !== prev.rank,
      });
    }
    prevLevelRankRef.current = {level: summary.xpLevel, rank: summary.rankTitle};
  }, [recordingsLoading, summary.xpLevel, summary.rankTitle, summary.totalXp]);

  const userSummary = useMemo(
    () => ({
      totalXp: summary.totalXp,
      avgScore: summary.avgScore,
      totalRecordings: summary.totalRecordings,
    }),
    [summary.totalXp, summary.avgScore, summary.totalRecordings],
  );

  const handleDismissStorageWarning = useCallback(() => setStorageWarning(''), []);
  const handleChangeWorkspaceMode = useCallback(
    (mode: WorkspaceMode) => {
      setWorkspaceMode(mode);
      saveWorkspaceMode(mode);
      if (
        mode === 'pro' &&
        (activeTabRef.current === 'drill' ||
          activeTabRef.current === 'progress' ||
          activeTabRef.current === 'guides')
      ) {
        navigateTab('home');
      }
    },
    [navigateTab],
  );

  const handleOpenSettings = useCallback(() => setIsByokModalOpen(true), []);
  const handleOpenNewDrill = useCallback(() => navigateTab('drill'), [navigateTab]);
  const handleBackHome = useCallback(() => navigateTab('home'), [navigateTab]);

  const handleLaunchChallenge = useCallback(
    (scene: DrillScene) => {
      const {scene: localizedScene} = localizeDefaultSceneIfKnown(scene, dubLanguage);
      setActiveScene(localizedScene);
      navigateTab('studio');
    },
    [dubLanguage, navigateTab],
  );

  const handleDrillReady = useCallback((scene: DrillScene) => {
    setActiveScene(scene);
    setDubLanguage(scene.language);
    saveDubLanguagePreference(scene.language);
    navigateTab('studio');
  }, [navigateTab]);

  const handleOpenLegal = useCallback((section: LegalSectionId) => {
    setLegalSection(section);
    navigateTab('legal');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [navigateTab]);

  const handleSendTakeToVoiceEditor = useCallback(
    (takeId: string) => {
      handleSelectActiveTake(takeId);
      navigateTab('voice_editor');
    },
    [handleSelectActiveTake, navigateTab],
  );

  const handleSendTakeToVideoEditor = useCallback(
    (takeId: string) => {
      handleSelectActiveTake(takeId);
      navigateTab('video_editor');
    },
    [handleSelectActiveTake, navigateTab],
  );

  const handleOpenVideoProject = useCallback(
    (projectId: string) => {
      setPendingVideoProjectId(projectId);
      navigateTab('video_editor');
    },
    [navigateTab],
  );

  const handleOpenVideoEditorBlank = useCallback(
    (takeId?: string) => {
      if (takeId) {
        handleSendTakeToVideoEditor(takeId);
      } else {
        navigateTab('video_editor');
      }
    },
    [handleSendTakeToVideoEditor, navigateTab],
  );

  const handleOpenDubbingStudio = useCallback(() => {
    navigateTab('studio');
  }, [navigateTab]);

  const handleCloseByokModal = useCallback(() => {
    handleRefreshAiState();
    setIsByokModalOpen(false);
  }, [handleRefreshAiState]);

  const isHeavyStudioTab =
    renderedTab === 'video_editor' ||
    renderedTab === 'voice_editor' ||
    renderedTab === 'studio';

  return (
    <div
      dir={isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr'}
      className={`relative min-h-screen flex flex-col bg-[#05070E] text-slate-100 overflow-x-clip ${
        isHeavyStudioTab ? 'vf-studio-active' : ''
      }`}
    >
      <CosmicSpaceBackdrop paused={isTransitioning} staticMode={isHeavyStudioTab} />
      <CosmicRouteTransitionLayer
        transitionSeq={navSeq}
        onComplete={handleTransitionComplete}
      />
      <CosmicPointerVfxLayer paused={isTransitioning} studioMode={isHeavyStudioTab} />

      <LevelUpCelebration event={levelUpEvent} onDismiss={() => setLevelUpEvent(null)} />
      <GuidedOnboardingTour
        visitCount={onboardingState.visitCount}
        isOpen={isTourOpen}
        onNavigate={navigateTab}
        onClose={() => setIsTourOpen(false)}
        onSkipForever={() => {
          dismissOnboardingGuidePermanently();
          setIsTourOpen(false);
        }}
      />

      <Header
        activeTab={activeTab}
        onNavigate={navigateTab}
        workspaceMode={workspaceMode}
        onChangeWorkspaceMode={handleChangeWorkspaceMode}
        uiLanguage={uiLanguage}
        onChangeUiLanguage={handleChangeUiLanguage}
        dubLanguage={dubLanguage}
        onChangeDubLanguage={handleChangeDubLanguage}
        currentUser={authSession?.user || null}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenProfile={() => setIsUserProfileModalOpen(true)}
      />

      <AuthModal
        uiLanguage={uiLanguage}
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthCallbackError(null);
        }}
        onAuthenticated={handleAuthenticated}
        onOpenLegal={handleOpenLegal}
        initialError={authCallbackError}
      />

      {authSession && (
        <UserProfileModal
          uiLanguage={uiLanguage}
          isOpen={isUserProfileModalOpen}
          onClose={() => {
            setIsUserProfileModalOpen(false);
            setIsPasswordRecovery(false);
          }}
          session={authSession}
          onSignOut={handleSignOut}
          onAccountDeleted={() => {
            handleSignOut();
            setIsUserProfileModalOpen(false);
            setIsPasswordRecovery(false);
          }}
          onOpenLegal={handleOpenLegal}
          initialTab={isPasswordRecovery ? 'security' : 'profile'}
          isPasswordRecovery={isPasswordRecovery}
          summary={summary}
        />
      )}

      <main
        dir={isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr'}
        className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 pb-20 md:pb-10"
      >
        <div className={getRouteStageClass(revealSeq > 0)}>
        {renderedTab === 'home' && (
          <HomeDashboard
            uiLanguage={uiLanguage}
            dubLanguage={dubLanguage}
            workspaceMode={workspaceMode}
            onSelectWorkspaceMode={handleChangeWorkspaceMode}
            hasByokKey={hasAiConfigured}
            streakDays={summary.streakDays}
            totalRecordings={summary.totalRecordings}
            avgScore={summary.avgScore}
            avgWpm={summary.avgWpm}
            totalXp={summary.totalXp}
            xpLevel={summary.xpLevel}
            rankTitle={summary.rankTitle}
            hasAnalyzedTakes={progressEntries.length > 0}
            favoritePresetIds={favoritePresetIds}
            onToggleFavorite={handleToggleFavoritePreset}
            onLaunchChallenge={handleLaunchChallenge}
            onSelectArchetype={handleSelectArchetype}
            onOpenNewDrill={handleOpenNewDrill}
            onNavigate={navigateTab}
            onSaveRecording={handleSaveRecording}
            onAutoDubVideoReady={(takeId, videoFile) => {
              if (videoFile) setPendingAutoDubVideo(videoFile);
              handleSendTakeToVideoEditor(takeId);
            }}
            onOpenSettings={handleOpenSettings}
            recordings={recordings}
            onOpenVideoEditor={handleOpenVideoEditorBlank}
          />
        )}

        <Suspense
          fallback={
            <div className="py-16 text-center text-sm text-slate-300">
              Loading module…
            </div>
          }
        >
        {renderedTab === 'studio' && (
          <DubStudio
            workspaceMode={workspaceMode || 'practice'}
            activeScene={activeScene}
            storedRecordings={recordings}
            recordingsLoading={recordingsLoading}
            storageWarning={storageWarning}
            onDismissStorageWarning={handleDismissStorageWarning}
            onDeleteRecording={handleDeleteRecording}
            selectedTakeId={activeTakeId}
            onSelectTakeId={handleSelectActiveTake}
            uiLanguage={uiLanguage}
            onChangeUiLanguage={handleChangeUiLanguage}
            dubLanguage={dubLanguage}
            onChangeDubLanguage={handleChangeDubLanguage}
            hasByokKey={hasAiConfigured}
            onSaveByokKey={handleSaveByokKey}
            onOpenSettings={handleOpenSettings}
            onUpdateScene={handleUpdateScene}
            onSaveRecording={handleSaveRecording}
            onUpdateRecordingAudio={handleUpdateRecordingAudio}
            onSaveProgress={handleSaveProgress}
            onAwardXp={handleAwardXp}
            onSendToVoiceEditor={handleSendTakeToVoiceEditor}
            onSendToVideoEditor={handleSendTakeToVideoEditor}
          />
        )}

        {renderedTab === 'drill' && workspaceMode !== 'pro' && (
          <NewDrillView
            uiLanguage={uiLanguage}
            hasByokKey={hasAiConfigured}
            onSaveByokKey={handleSaveByokKey}
            onOpenSettings={handleOpenSettings}
            onDrillReady={handleDrillReady}
          />
        )}

        {renderedTab === 'arena' && (
          <ArenaView
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            userSummary={userSummary}
            initialRoomCode={initialArenaCode}
            onAwardXp={handleAwardXp}
            currentUser={authSession?.user || null}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />
        )}

        {renderedTab === 'progress' && workspaceMode !== 'pro' && (
          <ProgressView
            uiLanguage={uiLanguage}
            entries={progressEntries}
            recordings={recordings}
            bonusXp={bonusXp}
            onDeleteRecording={handleDeleteRecording}
            onOpenVoiceEditor={handleSendTakeToVoiceEditor}
            onOpenVideoEditor={handleOpenVideoEditorBlank}
            onOpenVideoProject={handleOpenVideoProject}
            onOpenDubbing={handleOpenDubbingStudio}
          />
        )}

        {renderedTab === 'guides' && workspaceMode !== 'pro' && <GuidesView uiLanguage={uiLanguage} />}

        {renderedTab === 'voice_editor' && (
          <VoiceEditorView
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            hasAiConfigured={hasAiConfigured}
            selectedTakeId={activeTakeId}
            onSelectTakeId={handleSelectActiveTake}
            onSaveRecording={handleSaveRecording}
            onUpdateTakeBuffer={handleUpdateTakeBuffer}
            onSendToVideoEditor={handleSendTakeToVideoEditor}
            onOpenDubbing={handleOpenDubbingStudio}
            onAwardXp={handleAwardXp}
          />
        )}

        {renderedTab === 'video_editor' && (
          <VideoEditorView
            workspaceMode={workspaceMode || 'practice'}
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            selectedTakeId={activeTakeId}
            onSelectTakeId={handleSelectActiveTake}
            selectedProjectId={pendingVideoProjectId}
            onProjectLoadedFromExternal={() => setPendingVideoProjectId(null)}
            pendingVideoFile={pendingAutoDubVideo}
            onPendingVideoConsumed={() => setPendingAutoDubVideo(null)}
            onOpenDubbing={handleOpenDubbingStudio}
            onSendToVoiceEditor={handleSendTakeToVoiceEditor}
            byokKey={byokKey}
            hasAiConfigured={hasAiConfigured}
            onAwardXp={handleAwardXp}
          />
        )}

        {renderedTab === 'settings' && (
          <SettingsView
            uiLanguage={uiLanguage}
            storageWarning={storageWarning}
            recordingsCount={recordings.length}
            byokKey={byokKey}
            onByokKeyChange={handleRefreshAiState}
            onResetProgress={handleResetProgress}
            onOpenLegal={handleOpenLegal}
            currentUser={authSession?.user || null}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onOpenProfile={() => setIsUserProfileModalOpen(true)}
          />
        )}

        {renderedTab === 'legal' && (
          <LegalView
            sectionId={legalSection}
            onSelectSection={setLegalSection}
            onBackHome={handleBackHome}
            uiLanguage={uiLanguage}
          />
        )}
        </Suspense>
        </div>
      </main>

      <div className="relative z-10">
        <Footer uiLanguage={uiLanguage} onOpenLegal={handleOpenLegal} />
      </div>

      <ByokSettingsModal
        isOpen={isByokModalOpen}
        uiLanguage={uiLanguage}
        byokKey={byokKey}
        onSaveKey={handleRefreshAiState}
        onClose={handleCloseByokModal}
      />

      <ForgeGuideAssistant
        activeTab={activeTab}
        workspaceMode={workspaceMode || 'practice'}
        uiLanguage={uiLanguage}
        onNavigate={navigateTab}
        onChangeWorkspaceMode={handleChangeWorkspaceMode}
      />

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 start-4 z-50 rounded-lg border border-amber-500/40 bg-[#11151E] px-3.5 py-2 text-xs font-medium text-amber-200"
        >
          {tKey(uiLanguage, 'meta.offlineBanner')}
        </div>
      )}
    </div>
  );
}
