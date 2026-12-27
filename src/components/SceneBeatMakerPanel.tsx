import React, {useRef, useState} from 'react';
import {Music, Play, Plus, Save, Sliders, Sparkles, Square, Wand2} from 'lucide-react';
import {
  SCENE_BEAT_PRESETS,
  playBeatPatternPreview,
  renderBeatPatternToWavBlob,
  suggestBeatPatternFromPrompt,
  type BeatPatternConfig,
  type BeatScaleKey,
} from '../utils/beatMakerEngine';
import type {MusicLibraryItem} from '../data/musicLibrary';

interface SceneBeatMakerPanelProps {
  onSaveTrackToVault: (item: MusicLibraryItem) => Promise<void>;
  onAttachToVideo?: (payload: {title: string; blob: Blob; mimeType: string}) => void;
}

const ROWS: Array<{key: 'kick' | 'snare' | 'hihat' | 'bass'; label: string; activeCls: string}> = [
  {key: 'kick', label: 'Kick', activeCls: 'bg-rose-400 border-rose-300 text-[#05070E]'},
  {key: 'snare', label: 'Snare', activeCls: 'bg-amber-400 border-amber-300 text-[#05070E]'},
  {key: 'hihat', label: 'Hi-Hat', activeCls: 'bg-cyan-400 border-cyan-300 text-[#05070E]'},
  {key: 'bass', label: 'Bass/Synth', activeCls: 'bg-violet-400 border-violet-300 text-[#05070E]'},
];

export const SceneBeatMakerPanel: React.FC<SceneBeatMakerPanelProps> = ({
  onSaveTrackToVault,
  onAttachToVideo,
}) => {
  const [config, setConfig] = useState<BeatPatternConfig>(() => ({...SCENE_BEAT_PRESETS[0].config}));
  const [scenePrompt, setScenePrompt] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [notice, setNotice] = useState('');
  const stopRef = useRef<(() => void) | null>(null);

  const toggleStep = (row: 'kick' | 'snare' | 'hihat' | 'bass', idx: number) => {
    setConfig((prev) => ({
      ...prev,
      [row]: prev[row].map((v, i) => (i === idx ? !v : v)),
    }));
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopRef.current?.();
      stopRef.current = null;
      setIsPlaying(false);
      return;
    }
    const ctrl = playBeatPatternPreview(config, () => setIsPlaying(false));
    stopRef.current = ctrl.stop;
    setIsPlaying(true);
  };

  const handleAiCompose = () => {
    const clean = scenePrompt.trim();
    if (!clean) {
      setNotice('Describe a scene mood first (e.g., "Dark horror chase", "Lo-Fi study", "Anime fight").');
      return;
    }
    const suggested = suggestBeatPatternFromPrompt(clean);
    setConfig(suggested);
    setNotice(`AI composed "${suggested.name}" (${suggested.bpm} BPM · ${suggested.scaleKey}). Tap Play or tweak steps!`);
  };

  const handleRenderAndSave = async (attachAfter: boolean) => {
    setIsRendering(true);
    setNotice('');
    try {
      const {blob, durationSec} = await renderBeatPatternToWavBlob(config);
      const item: MusicLibraryItem = {
        id: `beat-${Date.now()}`,
        title: config.name.trim() || 'Custom Scene Beat',
        category: 'music',
        durationSec,
        tags: ['beatmaker', config.scaleKey.toLowerCase(), `${config.bpm}bpm`],
        source: 'user',
        mimeType: 'audio/wav',
        fileName: `${(config.name || 'scene-beat').replace(/[^a-z0-9-_]+/gi, '_')}.wav`,
        createdAt: Date.now(),
        audioBlob: blob,
      };
      await onSaveTrackToVault(item);
      if (attachAfter && onAttachToVideo) {
        onAttachToVideo({title: item.title, blob, mimeType: 'audio/wav'});
        setNotice(`Rendered "${item.title}" (.WAV) and attached to Video Editor!`);
      } else {
        setNotice(`Saved "${item.title}" (.WAV, ${durationSec}s) to your Music & SFX Vault!`);
      }
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <section className="rounded-2xl border border-violet-400/35 bg-[#0A0F1D]/95 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
            <Sliders className="w-3.5 h-3.5" />
            <span>Scene Beat &amp; Sound Maker (BandLab-Style Synth)</span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white">
            Create Custom Scene Music &amp; Beats — Manual Grid or AI Prompt
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENE_BEAT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setConfig({...p.config})}
              className="rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* AI Scene Prompt Bar */}
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={scenePrompt}
          onChange={(e) => setScenePrompt(e.target.value)}
          placeholder="Describe your scene mood (e.g., Dark horror tension, Anime boss fight, Chill Lo-Fi)..."
          className="flex-1 min-w-[220px] rounded-lg border border-white/15 bg-[#070A12] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAiCompose}
          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/20 hover:bg-violet-500/30 px-3 py-1.5 text-xs font-bold text-violet-100"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>AI Compose Beat</span>
        </button>
      </div>

      {/* Controls Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Track Name</span>
          <input
            type="text"
            value={config.name}
            onChange={(e) => setConfig((p) => ({...p, name: e.target.value}))}
            className="w-full rounded-lg border border-white/10 bg-[#070A12] px-2.5 py-1.5 text-white"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Tempo: {config.bpm} BPM</span>
          <input
            type="range"
            min={65}
            max={165}
            value={config.bpm}
            onChange={(e) => setConfig((p) => ({...p, bpm: Number(e.target.value)}))}
            className="w-full studio-slider"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Length: {config.bars} Bars</span>
          <input
            type="range"
            min={1}
            max={4}
            value={config.bars}
            onChange={(e) => setConfig((p) => ({...p, bars: Number(e.target.value)}))}
            className="w-full studio-slider"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-slate-400">Key / Scale</span>
          <select
            value={config.scaleKey}
            onChange={(e) => setConfig((p) => ({...p, scaleKey: e.target.value as BeatScaleKey}))}
            className="w-full rounded-lg border border-white/10 bg-[#070A12] px-2.5 py-1.5 text-white"
          >
            <option value="Am">A Minor (Emotional / Lo-Fi)</option>
            <option value="Cm">C Minor (Suspense / Anime)</option>
            <option value="Dm">D Minor (Epic / Trailer)</option>
            <option value="F">F Major (Warm / Uplifting)</option>
          </select>
        </label>
      </div>

      {/* 8-Step Multi-Track Pattern Grid */}
      <div className="space-y-1.5 overflow-x-auto">
        {ROWS.map((row) => (
          <div key={row.key} className="flex items-center gap-1.5 min-w-[340px]">
            <span className="w-20 shrink-0 text-[11px] font-bold text-slate-300">{row.label}</span>
            <div className="grid grid-cols-8 gap-1 flex-1">
              {config[row.key].map((active, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleStep(row.key, idx)}
                  aria-label={`${row.label} step ${idx + 1}`}
                  className={`h-7 rounded border text-[10px] font-mono font-bold transition ${
                    active
                      ? row.activeCls
                      : 'border-white/10 bg-[#070A12] text-slate-500 hover:border-white/25'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={config.padEnabled}
            onChange={(e) => setConfig((p) => ({...p, padEnabled: e.target.checked}))}
          />
          <Music className="w-3.5 h-3.5 text-cyan-300" />
          <span>Ambient Chord Pad</span>
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold border ${
              isPlaying
                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                : 'border-white/15 bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Stop' : 'Preview Loop'}</span>
          </button>

          <button
            type="button"
            disabled={isRendering}
            onClick={() => void handleRenderAndSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-1.5 text-xs font-bold text-emerald-100 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isRendering ? 'Rendering...' : 'Save .WAV to Vault'}</span>
          </button>

          {onAttachToVideo && (
            <button
              type="button"
              disabled={isRendering}
              onClick={() => void handleRenderAndSave(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-xs font-extrabold text-[#05070E] disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Use in Video</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="text-xs text-emerald-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{notice}</span>
        </p>
      )}
    </section>
  );
};
