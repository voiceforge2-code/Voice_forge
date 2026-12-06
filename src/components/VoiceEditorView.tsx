import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Loader2, Mic, Upload} from 'lucide-react';
import {VOICE_GENRES, getGenreById} from '../data/voiceCatalog';
import {getUiStrings} from '../utils/i18n';
import {ProAudioEditor, type StudioTake} from './ProAudioEditor';
import {toLocalDateKey, type StoredRecordingEntry} from '../utils/gateAndStorage';
import {
  base64ToBytes,
  computeRmsDb,
  computeStabilityScore,
  detectPitchAutocorrelation,
} from '../utils/audioAnalysis';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface VoiceEditorViewProps {
  uiLanguage: string;
  storedRecordings: StoredRecordingEntry[];
  onSaveRecording: (rec: StoredRecordingEntry) => void;
  onUpdateTakeBuffer: (takeId: string, updatedBuffer: AudioBuffer) => void;
  onAwardXp?: (amount: number) => void;
}

export const VoiceEditorView: React.FC<VoiceEditorViewProps> = React.memo(({
  uiLanguage,
  storedRecordings,
  onSaveRecording,
  onUpdateTakeBuffer,
  onAwardXp,
}) => {
  const t = getUiStrings(uiLanguage);
  const [selectedGenreId, setSelectedGenreId] = useState(VOICE_GENRES[0].id);
  const genre = getGenreById(selectedGenreId);

  const [decodedTakes, setDecodedTakes] = useState<StudioTake[]>([]);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [currentDecodedTake, setCurrentDecodedTake] = useState<StudioTake | null>(null);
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
      setCurrentDecodedTake((prev) =>
        prev ? cachedResults.find((r) => r.id === prev.id) || cachedResults[0] || null : cachedResults[0] || null,
      );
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
          setCurrentDecodedTake((prev) =>
            prev ? results.find((r) => r.id === prev.id) || results[0] : results[0],
          );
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
  }, [storedRecordings]);

  const handleSelectId = useCallback(
    (id: string) => {
      const found = decodedTakes.find((d) => d.id === id);
      if (found) setCurrentDecodedTake(found);
    },
    [decodedTakes],
  );

  const handleImportAudioFile = async (file: File | undefined | null) => {
    if (!file) return;
    setIsImporting(true);
    setImportError('');
    try {
      const ab = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      void ctx.close();

      const ch0 = decoded.getChannelData(0);
      const step = Math.max(2048, Math.floor(decoded.sampleRate * 0.15));
      const pitches: number[] = [];
      for (let i = 0; i + 2048 <= ch0.length; i += step) {
        const pitch = detectPitchAutocorrelation(ch0.subarray(i, i + 2048), decoded.sampleRate);
        if (pitch) pitches.push(pitch);
      }
      const avgPitchHz =
        pitches.length > 0
          ? Math.round(pitches.reduce((a, b) => a + b, 0) / pitches.length)
          : 145;
      const pitchStability = pitches.length > 1 ? computeStabilityScore(pitches) : 85;
      const peakDb = computeRmsDb(ch0);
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
    } catch {
      setImportError('Could not decode this audio file. Try a standard .WAV, .MP3, .M4A, or .WebM file.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <div className="text-xs text-amber-400 font-medium">
            {t.proEditorHeading} · {t.voiceEditorSubtitle}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100 mt-0.5">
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
            Vocal FX preset genre
          </label>
          <select
            id="voice-editor-genre"
            name="voiceEditorGenre"
            aria-label="Vocal FX preset genre"
            value={selectedGenreId}
            onChange={(e) => setSelectedGenreId(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-700 bg-[#11151E] px-3 text-xs sm:text-sm text-slate-100"
          >
            {VOICE_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.targetPitchMinHz}-{g.targetPitchMaxHz} Hz)
              </option>
            ))}
          </select>
        </div>
      </div>

      <CosmicProcessSimulation
        active={isImporting || isDecoding}
        phase={importSim.phase}
        theme="harmonic_stems"
        compact
        label={isImporting ? 'Decoding & Analyzing Imported Audio...' : 'Hydrating Studio Vocal Cache...'}
        sublabel="Measuring PCM dynamics, vocal pitch tracks & OLA waveform peaks"
      />

      {importError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {importError}
        </div>
      )}

      {/* Take Selector Bar */}
      {storedRecordings.length > 0 && (
        <div
          data-cosmic-theme="plasma-fusion"
          className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <CosmicSceneBackdrop variant="voice_stem_fission" />
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <Mic className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Select recorded or imported take ({storedRecordings.length} saved locally):</span>
          </div>
          <div className="flex items-center gap-2">
            {isDecoding && <Loader2 className="w-4 h-4 animate-spin text-amber-400" />}
            <label htmlFor="voice-editor-take-select" className="sr-only">
              Select saved studio take
            </label>
            <select
              id="voice-editor-take-select"
              name="voiceEditorTakeSelect"
              aria-label="Select saved studio take"
              value={currentDecodedTake?.id || ''}
              onChange={(e) => handleSelectId(e.target.value)}
              className="w-full sm:w-auto min-w-[240px] min-h-[38px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs text-slate-100 font-mono"
            >
              {decodedTakes.map((take) => (
                <option key={take.id} value={take.id}>
                  {take.title} ({take.durationSec.toFixed(1)}s · {take.avgPitchHz} Hz)
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Pro Audio Editor & FX Rack Component */}
      <ProAudioEditor
        uiLanguage={uiLanguage}
        take={currentDecodedTake}
        defaultPresetId={genre.defaultFxPreset}
        videoElement={null}
        hasCustomVideo={false}
        backingAudioBuffer={null}
        originalVideoMixPct={25}
        onChangeOriginalVideoMix={noopOriginalMix}
        onUpdateTakeBuffer={onUpdateTakeBuffer}
        onAwardXp={onAwardXp}
      />
    </div>
  );
});
