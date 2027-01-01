import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Loader2} from 'lucide-react';
import {
  VOICE_GENRES,
  getLocalizedVoiceGenres,
  getLocalizedGenreById,
} from '../data/voiceCatalog';
import {
  formatLocaleNumber,
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  type UiMessage,
} from '../utils/i18n';
import {ProAudioEditor, type StudioTake} from './ProAudioEditor';
import {SimpleStepStrip} from './SimplePageGuide';
import {toLocalDateKey, type StoredRecordingEntry} from '../utils/gateAndStorage';
import {
  analyzeVocalPerformanceFrames,
  base64ToBytes,
  computeStabilityScore,
  detectPitchAutocorrelation,
  formatLocalizedStudioError,
  inspectAudioBufferAudibility,
  sanitizeUserFacingStudioError,
  type FxChainSettings,
} from '../utils/audioAnalysis';
import {adaptScriptAndRecommendFx} from '../services/geminiClient';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';

interface VoiceEditorViewProps {
  uiLanguage: string;
  storedRecordings: StoredRecordingEntry[];
  hasAiConfigured?: boolean;
  selectedTakeId?: string | null;
  onSelectTakeId?: (takeId: string) => void;
  onSaveRecording: (rec: StoredRecordingEntry) => void;
  onUpdateTakeBuffer: (takeId: string, updatedBuffer: AudioBuffer) => void;
  onSendToVideoEditor?: (takeId: string) => void;
  onOpenDubbing?: () => void;
  onAwardXp?: (amount: number) => void;
}

export const VoiceEditorView: React.FC<VoiceEditorViewProps> = React.memo(({
  uiLanguage,
  storedRecordings,
  hasAiConfigured = false,
  selectedTakeId = null,
  onSelectTakeId,
  onSaveRecording,
  onUpdateTakeBuffer,
  onSendToVideoEditor,
  onOpenDubbing,
  onAwardXp,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('voice_editor'), []);
  const headerTypo = useMemo(() => getCardTypography('voice_editor', 0), []);
  const localizedGenres = useMemo(() => getLocalizedVoiceGenres(uiLanguage), [uiLanguage]);
  const genreOptions = useMemo(
    () =>
      localizedGenres.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name} ({formatLocaleNumber(uiLanguage, g.targetPitchMinHz)}–
          {formatLocaleNumber(uiLanguage, g.targetPitchMaxHz)} Hz)
        </option>
      )),
    [localizedGenres, uiLanguage],
  );
  const [selectedGenreId, setSelectedGenreId] = useState(VOICE_GENRES[0].id);
  const genre = useMemo(
    () => getLocalizedGenreById(selectedGenreId, uiLanguage),
    [selectedGenreId, uiLanguage],
  );

  const [decodedTakes, setDecodedTakes] = useState<StudioTake[]>([]);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<UiMessage>(null);
  const [currentDecodedTake, setCurrentDecodedTake] = useState<StudioTake | null>(null);
  const [isAiTailoringFx, setIsAiTailoringFx] = useState(false);
  const [recommendedFxUpdate, setRecommendedFxUpdate] = useState<{
    seq: number;
    fx: Partial<FxChainSettings>;
    rationale?: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const decodedCacheRef = useRef<Map<string, {sig: string; take: StudioTake}>>(new Map());
  const noopOriginalMix = useCallback(() => {}, []);
  const importSim = useCosmicSimulation(isImporting || isDecoding, decodedTakes.length > 0, Boolean(importError));

  useEffect(() => {
    let cancelled = false;
    if (storedRecordings.length === 0) {
      decodedCacheRef.current.clear();
      setDecodedTakes([]);
      setCurrentDecodedTake(null);
      setIsDecoding(false);
      return;
    }

    const activeIds = new Set(storedRecordings.map((r) => r.id));
    for (const cachedId of decodedCacheRef.current.keys()) {
      if (!activeIds.has(cachedId)) {
        decodedCacheRef.current.delete(cachedId);
      }
    }

    const getRecSig = (rec: StoredRecordingEntry) =>
      `${rec.id}|${rec.durationSec}|${rec.mimeType}|${rec.title}|${rec.audioBlob?.size || 0}`;

    const needsDecode = storedRecordings.some((rec) => {
      const cached = decodedCacheRef.current.get(rec.id);
      return !cached || cached.sig !== getRecSig(rec);
    });

    if (!needsDecode) {
      const cachedResults = storedRecordings
        .map((rec) => decodedCacheRef.current.get(rec.id)?.take)
        .filter((item): item is StudioTake => Boolean(item));
      setDecodedTakes(cachedResults);
      setCurrentDecodedTake((prev) => {
        if (selectedTakeId) {
          const requested = cachedResults.find((r) => r.id === selectedTakeId);
          if (requested) return requested;
        }
        return prev ? cachedResults.find((r) => r.id === prev.id) || cachedResults[0] || null : cachedResults[0] || null;
      });
      setIsDecoding(false);
      return;
    }

    setIsDecoding(true);
    const decodeAll = async () => {
      const results: StudioTake[] = [];
      let ctx: AudioContext | null = null;
      try {
        for (const rec of storedRecordings) {
          if (cancelled) break;
          const sig = getRecSig(rec);
          const cached = decodedCacheRef.current.get(rec.id);
          if (cached && cached.sig === sig) {
            results.push(cached.take);
            continue;
          }
          try {
            let ab: ArrayBuffer;
            if (rec.audioBlob) {
              ab = await rec.audioBlob.arrayBuffer();
            } else if (rec.audioBase64) {
              ab = base64ToBytes(rec.audioBase64).buffer as ArrayBuffer;
            } else {
              continue;
            }
            if (!ctx) ctx = new AudioContext();
            const audioBuffer = await ctx.decodeAudioData(ab.slice(0));
            const blob = rec.audioBlob || new Blob([ab], {type: rec.mimeType || 'audio/wav'});
            const take: StudioTake = {
              id: rec.id,
              title: rec.title,
              createdAt: rec.createdAt,
              durationSec: rec.durationSec || audioBuffer.duration,
              audioBuffer,
              blob,
              mimeType: rec.mimeType || 'audio/wav',
              avgPitchHz: rec.avgPitchHz || 140,
              pitchStability: rec.pitchStability || 85,
              peakDb: rec.peakDb || -6,
            };
            decodedCacheRef.current.set(rec.id, {sig, take});
            results.push(take);
            // Yield between decodes so UI interactions remain fluid
            await new Promise((resolve) => window.setTimeout(resolve, 0));
          } catch {
            // ignore decode error for corrupted take
          }
        }
      } finally {
        if (ctx) void ctx.close();
      }
      if (!cancelled) {
        setDecodedTakes(results);
        if (results.length > 0) {
          setCurrentDecodedTake((prev) => {
            if (selectedTakeId) {
              const requested = results.find((r) => r.id === selectedTakeId);
              if (requested) return requested;
            }
            return prev ? results.find((r) => r.id === prev.id) || results[0] : results[0];
          });
        } else {
          setCurrentDecodedTake(null);
        }
        setIsDecoding(false);
      }
    };

    void decodeAll();
    return () => {
      cancelled = true;
    };
  }, [storedRecordings, selectedTakeId]);

  useEffect(() => {
    if (!selectedTakeId || decodedTakes.length === 0) return;
    const requested = decodedTakes.find((d) => d.id === selectedTakeId);
    if (requested) {
      setCurrentDecodedTake(requested);
    }
  }, [selectedTakeId, decodedTakes]);

  const handleSelectId = useCallback(
    (id: string) => {
      const found = decodedTakes.find((d) => d.id === id);
      if (found) {
        setCurrentDecodedTake(found);
        onSelectTakeId?.(found.id);
      }
    },
    [decodedTakes, onSelectTakeId],
  );

  const handleImportAudioFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (file.size === 0) {
      setImportError(formatLocalizedStudioError('short_audio', uiLanguage));
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setImportError(formatLocalizedStudioError('file_too_large', uiLanguage));
      return;
    }
    setIsImporting(true);
    setImportError('');
    const ctx = new AudioContext();
    try {
      const ab = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      const ch0 = decoded.getChannelData(0);
      const audibility = inspectAudioBufferAudibility(ch0, decoded.sampleRate);
      if (!audibility.isUsable) {
        setImportError(
          formatLocalizedStudioError(
            audibility.isTooShort ? 'short_audio' : 'silent_audio',
            uiLanguage,
          ),
        );
        return;
      }

      const step = Math.max(2048, Math.floor(decoded.sampleRate * 0.15));
      const pitches: number[] = [];
      for (let i = 0; i + 2048 <= ch0.length; i += step) {
        const pitch = detectPitchAutocorrelation(ch0.subarray(i, i + 2048), decoded.sampleRate);
        if (pitch) pitches.push(pitch);
      }
      const avgPitchHz =
        pitches.length > 0
          ? Math.round(pitches.reduce((a, b) => a + b, 0) / pitches.length)
          : Math.round((genre.targetPitchMinHz + genre.targetPitchMaxHz) / 2);
      const pitchStability = pitches.length > 1 ? computeStabilityScore(pitches) : 0;
      const peakDb = audibility.peakDb;
      const now = Date.now();
      const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 60) || 'Imported Audio';

      const newEntry: StoredRecordingEntry = {
        id: `voice-import-${now}`,
        title: `${cleanName} (Voice FX)`,
        createdAt: new Date(now).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
        timestamp: now,
        dateKey: toLocalDateKey(now),
        durationSec: Math.round(decoded.duration * 10) / 10,
        avgPitchHz,
        pitchStability,
        peakDb,
        mimeType: file.type || 'audio/wav',
        audioBlob: file,
      };
      onSaveRecording(newEntry);
      onAwardXp?.(10);
    } catch (err) {
      console.error('VoiceEditor import decode failed:', err);
      setImportError(formatLocalizedStudioError('decode_failed', uiLanguage));
    } finally {
      void ctx.close();
      setIsImporting(false);
    }
  };

  const handleAiTailorFx = async () => {
    setImportError('');
    setIsAiTailoringFx(true);
    try {
      const acousticDiag = currentDecodedTake
        ? analyzeVocalPerformanceFrames(
            currentDecodedTake.audioBuffer.getChannelData(0),
            currentDecodedTake.audioBuffer.sampleRate,
            {targetPitchMinHz: genre.targetPitchMinHz, targetPitchMaxHz: genre.targetPitchMaxHz},
          )
        : null;
      const tailored = await adaptScriptAndRecommendFx({
        lines: [],
        language: uiLanguage,
        genreName: genre.name,
        sceneIntent: genre.description,
        acousticDiagnostics: acousticDiag,
      });
      setRecommendedFxUpdate({
        seq: Date.now(),
        fx: tailored.recommendedFx,
        rationale: `${tailored.fxRationale} (${tailored.modelUsed})`,
      });
      onAwardXp?.(10);
    } catch (err) {
      console.error('VoiceEditor AI tailor failed:', err);
      setImportError(
        sanitizeUserFacingStudioError(
          err,
          tKey(uiLanguage, 'voiceEditor.suggestFxFailed'),
          uiLanguage,
        ),
      );
    } finally {
      setIsAiTailoringFx(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Select or Upload Audio', active: !currentDecodedTake},
          {num: 2, label: 'Trim, Clean & Apply FX', active: Boolean(currentDecodedTake)},
          {num: 3, label: 'Save or Send to Video'},
        ]}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div className="vf-text-plate-compact">
          <div className={`${headerTypo.kickerClass} text-[11px]`}>
            {t.proEditorHeading} · {t.voiceEditorSubtitle}
          </div>
          <h1 className={`${pageTypo.pageHeroClass} text-2xl sm:text-3xl font-bold tracking-wide mt-0.5`}>
            {t.voiceEditorTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            id="voice-editor-import-audio"
            name="voiceEditorAudioImport"
            type="file"
            accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
            aria-label={t.importAudioBtn}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              void handleImportAudioFile(file);
              e.target.value = '';
            }}
          />
          <Tactile3DButton
            type="button"
            icon={isImporting ? undefined : 'audio'}
            iconSize="xs"
            variant="amber"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs disabled:opacity-50"
          >
            {isImporting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t.importAudioBtn}</span>
          </Tactile3DButton>

          <label htmlFor="voice-editor-genre" className="sr-only">
            {tKey(uiLanguage, 'voiceEditor.presetGenreAria')}
          </label>
          <select
            id="voice-editor-genre"
            name="voiceEditorGenre"
            aria-label={tKey(uiLanguage, 'voiceEditor.presetGenreAria')}
            value={selectedGenreId}
            onChange={(e) => setSelectedGenreId(e.target.value)}
            className="w-full sm:w-auto max-w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#11151E] px-3 text-xs sm:text-sm text-slate-100"
          >
            {genreOptions}
          </select>
        </div>
      </div>

      <CosmicProcessSimulation
        active={isImporting || isDecoding}
        phase={importSim.phase}
        theme="harmonic_stems"
        compact
        label={
          isImporting
            ? tKey(uiLanguage, 'voiceEditor.decodingAudio')
            : tKey(uiLanguage, 'voiceEditor.hydratingCache')
        }
        sublabel={tKey(uiLanguage, 'voiceEditor.decodingSublabel')}
      />

      {importError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {resolveUiMessage(uiLanguage, importError)}
        </div>
      )}

      {/* Pro Audio Editor & FX Rack Component (Unified Active Voice Bar + Live DSP) */}
      <ProAudioEditor
        uiLanguage={uiLanguage}
        take={currentDecodedTake}
        availableTakes={decodedTakes}
        onSelectTakeId={handleSelectId}
        onSendToVideoEditor={onSendToVideoEditor}
        onOpenDubbing={onOpenDubbing}
        onRequestImportAudio={() => fileInputRef.current?.click()}
        isHydratingTakes={isDecoding || isImporting}
        defaultPresetId={genre.defaultFxPreset}
        videoElement={null}
        hasCustomVideo={false}
        backingAudioBuffer={null}
        originalVideoMixPct={25}
        onChangeOriginalVideoMix={noopOriginalMix}
        onUpdateTakeBuffer={onUpdateTakeBuffer}
        onAwardXp={onAwardXp}
        recommendedFxUpdate={recommendedFxUpdate}
        onAiTailorFx={() => void handleAiTailorFx()}
        isAiTailoringFx={isAiTailoringFx}
        canRunAiTailor={hasAiConfigured}
      />
    </div>
  );
});
