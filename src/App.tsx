import {useCallback, useEffect, useMemo, useState} from 'react';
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
  loadBonusXp,
  loadFavoritePresetIds,
  loadProgressEntries,
  loadStoredRecordingsFromIdb,
  loadUiLanguagePreference,
  sanitizeProgressEntry,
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
import {CosmicPointerVfxLayer} from './components/CosmicPointerVfxLayer';
import {CosmicRouteTransitionLayer, getRouteStageClass} from './components/CosmicSpatialTransition';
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

  const [uiLanguage, setUiLanguage] = useState<string>(() => loadUiLanguagePreference());
  const [legalSection, setLegalSection] = useState<LegalSectionId>('privacy');
  const [activeScene, setActiveScene] = useState<DrillScene>(() =>
    getTodaysPersonalizedChallenge(),
  );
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
  const [hasAiConfigured, setHasAiConfigured] = useState<boolean>(
    () => Boolean(getStoredByokKey()) || hasAnyAiProviderConfigured(),
  );
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRecordingsLoading(true);
    void loadStoredRecordingsFromIdb()
      .then((res) => {
        if (cancelled) return;
        setRecordings(res.recordings);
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

  const handleRefreshAiState = useCallback((nextGeminiKey?: string) => {
    if (typeof nextGeminiKey === 'string') {
      setByokKey(nextGeminiKey);
    } else {
      setByokKey(getStoredByokKey());
    }
    setHasAiConfigured(hasAnyAiProviderConfigured() || Boolean(getStoredByokKey()));
  }, []);

  const handleSaveByokKey = useCallback(
    (nextKey: string) => {
      if (nextKey.trim()) {
        const saved = saveStoredByokKey(nextKey);
        handleRefreshAiState(saved.apiKey);
      } else {
        handleRefreshAiState(getStoredByokKey());
      }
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

  const handleSaveRecording = useCallback((rec: StoredRecordingEntry) => {
    setStorageWarning('');
    setRecordings((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)]);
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
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    void deleteStoredRecordingFromIdb(id);
  }, []);

  const handleResetProgress = useCallback(() => {
    void clearAllUserProgressAsync();
    setProgressEntries([]);
    setRecordings([]);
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
    setActiveTab('studio');
  }, []);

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
  const handleOpenNewDrill = useCallback(() => setActiveTab('drill'), []);
  const handleBackHome = useCallback(() => setActiveTab('home'), []);

  const handleLaunchChallenge = useCallback(
    (scene: DrillScene) => {
      const {scene: localizedScene} = localizeDefaultSceneIfKnown(scene, uiLanguage);
      setActiveScene(localizedScene);
      setActiveTab('studio');
    },
    [uiLanguage],
  );

  const handleDrillReady = useCallback((scene: DrillScene) => {
    setActiveScene(scene);
    setUiLanguage(scene.language);
    saveUiLanguagePreference(scene.language);
    setActiveTab('studio');
  }, []);

  const handleOpenLegal = useCallback((section: LegalSectionId) => {
    setLegalSection(section);
    setActiveTab('legal');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleCloseByokModal = useCallback(() => {
    handleRefreshAiState();
    setIsByokModalOpen(false);
  }, [handleRefreshAiState]);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#06080E] text-slate-100 overflow-x-clip">
      <CosmicSpaceBackdrop warpTriggerKey={activeTab} />
      <CosmicRouteTransitionLayer activeTab={activeTab} />
      <CosmicPointerVfxLayer />

      <Header
        activeTab={activeTab}
        onNavigate={setActiveTab}
        uiLanguage={uiLanguage}
        onChangeUiLanguage={handleChangeUiLanguage}
      />

      <main
        dir={isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr'}
        className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 pb-20 md:pb-10"
      >
        <div key={activeTab} className={getRouteStageClass(activeTab)}>
        {activeTab === 'home' && (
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
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'studio' && (
          <DubStudio
            activeScene={activeScene}
            storedRecordings={recordings}
            recordingsLoading={recordingsLoading}
            storageWarning={storageWarning}
            onDismissStorageWarning={handleDismissStorageWarning}
            onDeleteRecording={handleDeleteRecording}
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
          />
        )}

        {activeTab === 'drill' && (
          <NewDrillView
            uiLanguage={uiLanguage}
            hasByokKey={hasAiConfigured}
            onSaveByokKey={handleSaveByokKey}
            onOpenSettings={handleOpenSettings}
            onDrillReady={handleDrillReady}
          />
        )}

        {activeTab === 'arena' && (
          <ArenaView
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            userSummary={userSummary}
            initialRoomCode={initialArenaCode}
            onAwardXp={handleAwardXp}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            uiLanguage={uiLanguage}
            entries={progressEntries}
            recordings={recordings}
            bonusXp={bonusXp}
          />
        )}

        {activeTab === 'guides' && <GuidesView uiLanguage={uiLanguage} />}

        {activeTab === 'voice_editor' && (
          <VoiceEditorView
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            onSaveRecording={handleSaveRecording}
            onUpdateTakeBuffer={handleUpdateTakeBuffer}
            onAwardXp={handleAwardXp}
          />
        )}

        {activeTab === 'video_editor' && (
          <VideoEditorView
            uiLanguage={uiLanguage}
            storedRecordings={recordings}
            byokKey={byokKey}
            onAwardXp={handleAwardXp}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            uiLanguage={uiLanguage}
            storageWarning={storageWarning}
            recordingsCount={recordings.length}
            byokKey={byokKey}
            onByokKeyChange={handleRefreshAiState}
            onResetProgress={handleResetProgress}
          />
        )}

        {activeTab === 'legal' && (
          <LegalView
            sectionId={legalSection}
            onSelectSection={setLegalSection}
            onBackHome={handleBackHome}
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
