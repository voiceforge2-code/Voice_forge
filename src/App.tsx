import {startTransition, useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import {isRtlLanguage} from './utils/i18n';
import {
  clearAllUserProgressAsync,
  computeProgressSummary,
  deleteStoredRecordingFromIdb,
  getStoredByokKey,
  hasAnyAiProviderConfigured,
  loadActiveTakeId,
  loadBonusXp,
  loadFavoritePresetIds,
  loadProgressEntries,
  loadStoredRecordingsFromIdb,
  loadUiLanguagePreference,
  resolveNextActiveTakeId,
  sanitizeProgressEntry,
  saveActiveTakeId,
  saveBonusXp,
  saveFavoritePresetIds,
  saveProgressEntries,
  saveStoredByokKey,
  saveStoredRecordingItemToIdb,
  saveUiLanguagePreference,
  updateStoredRecordingAudioInIdb,
  type StoredRecordingEntry,
} from './utils/gateAndStorage';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {Header, type AppTab} from './components/Header';
import {Footer} from './components/Footer';
import {HomeDashboard} from './components/HomeDashboard';
import {DubStudio} from './components/DubStudio';
import {NewDrillView} from './components/NewDrillView';
import {ProgressView} from './components/ProgressView';
import {GuidesView} from './components/GuidesView';
import {SettingsView} from './components/SettingsView';
import {LegalView} from './components/LegalView';
import {ByokSettingsModal} from './components/ByokSettingsModal';
import {VoiceEditorView} from './components/VoiceEditorView';
import {VideoEditorView} from './components/VideoEditorView';
import {ArenaView} from './components/ArenaView';
import {CosmicSpaceBackdrop} from './components/CosmicSpaceBackdrop';
import {AuthModal} from './components/AuthModal';
import {UserProfileModal} from './components/UserProfileModal';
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

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.vfTransitioning = 'false';
      }
      setRenderedTab(nextTab);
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
        startTransition(() => {
          setRenderedTab(nextTab);
          setRevealSeq((r) => r + 1);
        });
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
  const [legalSection, setLegalSection] = useState<LegalSectionId>('privacy');
  const [activeScene, setActiveScene] = useState<DrillScene>(() => {
    const initialLang = loadUiLanguagePreference();
    return localizeDefaultSceneIfKnown(getTodaysPersonalizedChallenge(), initialLang).scene;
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
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isUserProfileModalOpen, setIsUserProfileModalOpen] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(() => loadActiveTakeId());

  const handleAuthenticated = useCallback((session: AuthSession) => {
    setAuthSession(session);
  }, []);

  const handleSignOut = useCallback(() => {
    setAuthSession(null);
    void signOutUser();
  }, []);

  useEffect(() => {
    return subscribeToAuthSession(
      (session) => {
        setAuthSession(session);
        if (session) {
          setIsAuthModalOpen(false);
        }
      },
      () => {
        setIsPasswordRecovery(true);
        setIsUserProfileModalOpen(true);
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
    setActiveScene((prev) => localizeDefaultSceneIfKnown(prev, cleaned).scene);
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
      directorBrief: `Target archetype: ${preset.mimicTarget}. ${preset.summary}`,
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
    setUiLanguage(preset.language);
    saveUiLanguagePreference(preset.language);
    navigateTab('studio');
  }, [navigateTab]);

  const summary = useMemo(
    () => computeProgressSummary(progressEntries, recordings, new Date(), bonusXp),
    [progressEntries, recordings, bonusXp],
  );

  const userSummary = useMemo(
    () => ({
      totalXp: summary.totalXp,
      avgScore: summary.avgScore,
      totalRecordings: summary.totalRecordings,
    }),
    [summary.totalXp, summary.avgScore, summary.totalRecordings],
  );

  const handleDismissStorageWarning = useCallback(() => setStorageWarning(''), []);
  const handleOpenSettings = useCallback(() => setIsByokModalOpen(true), []);
  const handleOpenNewDrill = useCallback(() => navigateTab('drill'), [navigateTab]);
  const handleBackHome = useCallback(() => navigateTab('home'), [navigateTab]);

  const handleLaunchChallenge = useCallback(
    (scene: DrillScene) => {
      const {scene: localizedScene} = localizeDefaultSceneIfKnown(scene, uiLanguage);
      setActiveScene(localizedScene);
      navigateTab('studio');
    },
    [uiLanguage, navigateTab],
  );

  const handleDrillReady = useCallback((scene: DrillScene) => {
    setActiveScene(scene);
    setUiLanguage(scene.language);
    saveUiLanguagePreference(scene.language);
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

  const handleOpenDubbingStudio = useCallback(() => {
    navigateTab('studio');
  }, [navigateTab]);

  const handleCloseByokModal = useCallback(() => {
    handleRefreshAiState();
    setIsByokModalOpen(false);
  }, [handleRefreshAiState]);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#05070E] text-slate-100 overflow-x-clip">
      <CosmicSpaceBackdrop paused={isTransitioning} />
      <CosmicRouteTransitionLayer
        transitionSeq={navSeq}
        onComplete={handleTransitionComplete}
      />
      <CosmicPointerVfxLayer paused={isTransitioning} />

      <Header
        activeTab={activeTab}
        onNavigate={navigateTab}
        uiLanguage={uiLanguage}
        onChangeUiLanguage={handleChangeUiLanguage}
        currentUser={authSession?.user || null}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onOpenProfile={() => setIsUserProfileModalOpen(true)}
      />

      <AuthModal
        uiLanguage={uiLanguage}
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onOpenLegal={handleOpenLegal}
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
          />
        )}

        {renderedTab === 'studio' && (
          <DubStudio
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
            hasByokKey={hasAiConfigured}
            onSaveByokKey={handleSaveByokKey}
            onOpenSettings={handleOpenSettings}
            onUpdateScene={setActiveScene}
            onSaveRecording={handleSaveRecording}
            onUpdateRecordingAudio={handleUpdateRecordingAudio}
            onSaveProgress={handleSaveProgress}
            onAwardXp={handleAwardXp}
            onSendToVoiceEditor={handleSendTakeToVoiceEditor}
            onSendToVideoEditor={handleSendTakeToVideoEditor}
          />
        )}

        {renderedTab === 'drill' && (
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
          />
        )}

        {renderedTab === 'progress' && (
          <ProgressView
            uiLanguage={uiLanguage}
            entries={progressEntries}
            recordings={recordings}
            bonusXp={bonusXp}
          />
        )}

        {renderedTab === 'guides' && <GuidesView uiLanguage={uiLanguage} />}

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
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            selectedTakeId={activeTakeId}
            onSelectTakeId={handleSelectActiveTake}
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

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 left-4 z-50 rounded-lg border border-amber-500/40 bg-[#11151E] px-3.5 py-2 text-xs font-medium text-amber-200"
        >
          Offline Mode — Cached guides and local audio editor remain available.
        </div>
      )}
    </div>
  );
}
