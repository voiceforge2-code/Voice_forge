import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crop,
  Eye,
  Film,
  Loader2,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  analyzeVideoViaRest,
  detectScenesViaRest,
  transcribeWithWordsViaRest,
} from '../services/aiEngineWs';
import {
  AUTO_REFRAME_PRESETS,
  computeAutoReframeCrop,
  detectSmartSilenceCuts,
  generateBeatMarkers,
  renderStackedWebGLEffects,
  type AutoReframePreset,
  type StackedTransitionItem,
  type WebGLEffectType,
} from '../utils/webglTransitions';

interface CapCutEffectsToolkitProps {
  defaultExpanded?: boolean;
  videoDurationSec?: number;
  modeLabel?: 'Studio Mode' | 'Practice Mode';
  activeVideoBlob?: Blob | null;
  activeVideoFileName?: string;
  activeVideoUrl?: string | null;
  onApplyAspect?: (aspect: AutoReframePreset['id']) => void;
}

function formatVideoAiBackendLabel(raw?: string): string {
  const low = (raw || '').toLowerCase();
  if (low.includes('pyscenedetect') || low.includes('ffmpeg-scene') || low.includes('scene')) return 'Scene Cut Engine';
  if (low.includes('florence-2') || low.includes('microsoft/florence')) return 'Visual Scene AI';
  if (low.includes('stub') || low.includes('fallback')) return 'Visual Preview Fallback';
  return 'Studio Video AI';
}

const EFFECT_LABELS: Record<WebGLEffectType, string> = {
  zoom: 'Zoom Pulse',
  glitch: 'Glitch RGB Split',
  flash: 'Flash White',
  blur: 'Directional Blur',
  'speed-ramp': 'Speed-Ramp Ease',
};

function createSampleFrameCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 270;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e3a8a');
    grad.addColorStop(1, '#7c3aed');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x < c.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, c.height);
      ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(240, 125, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VOICE & DUB FORGE — STUDIO FX', 240, 212);
  }
  return c;
}

export const CapCutEffectsToolkit: React.FC<CapCutEffectsToolkitProps> = ({
  defaultExpanded = false,
  videoDurationSec = 15,
  modeLabel = 'Practice Mode',
  activeVideoBlob = null,
  activeVideoFileName = '',
  activeVideoUrl = null,
  onApplyAspect,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  // Multi-Transition Stack
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleFrameRef = useRef<HTMLCanvasElement | null>(null);
  const liveFrameRef = useRef<HTMLCanvasElement | null>(null);
  const [liveFrameVersion, setLiveFrameVersion] = useState(0);
  const [fxStack, setFxStack] = useState<StackedTransitionItem[]>([
    {id: 'fx-zoom', type: 'zoom', intensity: 0.65, enabled: true},
    {id: 'fx-glitch', type: 'glitch', intensity: 0.45, enabled: true},
  ]);
  const [newFxType, setNewFxType] = useState<WebGLEffectType>('flash');
  const [progress, setProgress] = useState(0.5);
  const [renderBackend, setRenderBackend] = useState<'webgl' | 'canvas2d'>('webgl');

  // Beat Markers
  const [bpm, setBpm] = useState(120);
  const tapTimesRef = useRef<number[]>([]);
  const beats = useMemo(() => generateBeatMarkers(Math.max(4, videoDurationSec), bpm), [videoDurationSec, bpm]);

  // Auto-Reframe
  const [reframePreset, setReframePreset] = useState<AutoReframePreset['id']>('9:16');
  const [focalX, setFocalX] = useState(0.5);
  const cropPreview = useMemo(() => computeAutoReframeCrop(1920, 1080, reframePreset, focalX), [reframePreset, focalX]);

  // Smart Silence Cutter + Scene Cuts + Florence-2 Video Recognition
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [silenceResult, setSilenceResult] = useState<{
    silences: Array<{start: number; end: number; gapSec: number}>;
    keepRanges: Array<{start: number; end: number}>;
    totalSilenceSec: number;
    wordCount: number;
  } | null>(null);
  const [sceneResult, setSceneResult] = useState<{
    scenes: Array<{start_sec: number; end_sec: number}>;
    backend_used: string;
    scene_ms: number;
  } | null>(null);
  const [visionResult, setVisionResult] = useState<{
    captions: Array<{frame_index: number; timestamp_sec: number; caption: string}>;
    backend_used: string;
    note?: string;
  } | null>(null);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  // Capture a real frame from the active Video Editor clip for the FX preview canvas
  useEffect(() => {
    if (!activeVideoUrl) {
      liveFrameRef.current = null;
      setLiveFrameVersion((v) => v + 1);
      return;
    }
    let cancelled = false;
    const probe = document.createElement('video');
    probe.muted = true;
    probe.playsInline = true;
    probe.crossOrigin = 'anonymous';
    probe.src = activeVideoUrl;

    const captureFrame = () => {
      if (cancelled || probe.videoWidth <= 0 || probe.videoHeight <= 0) return;
      const off = document.createElement('canvas');
      off.width = 480;
      off.height = 270;
      const ctx = off.getContext('2d');
      if (ctx) {
        ctx.drawImage(probe, 0, 0, off.width, off.height);
        liveFrameRef.current = off;
        setLiveFrameVersion((v) => v + 1);
      }
      probe.src = '';
    };

    const handleLoaded = () => {
      const targetSec = probe.duration && Number.isFinite(probe.duration) ? Math.min(0.5, probe.duration * 0.2) : 0;
      if (targetSec > 0.05) {
        probe.currentTime = targetSec;
      } else {
        captureFrame();
      }
    };

    probe.addEventListener('loadeddata', handleLoaded, {once: true});
    probe.addEventListener('seeked', captureFrame, {once: true});
    probe.load();

    return () => {
      cancelled = true;
      probe.removeEventListener('loadeddata', handleLoaded);
      probe.removeEventListener('seeked', captureFrame);
      probe.src = '';
    };
  }, [activeVideoUrl]);

  useEffect(() => {
    if (!expanded || !canvasRef.current) return;
    if (!sampleFrameRef.current) {
      sampleFrameRef.current = createSampleFrameCanvas();
    }
    const sourceFrame = liveFrameRef.current || sampleFrameRef.current;
    const mode = renderStackedWebGLEffects(canvasRef.current, sourceFrame, fxStack, progress);
    setRenderBackend(mode);
  }, [expanded, fxStack, progress, liveFrameVersion]);

  const handleAddEffect = () => {
    setFxStack((prev) => [
      ...prev,
      {id: `fx-${Date.now()}`, type: newFxType, intensity: 0.6, enabled: true},
    ]);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = [...tapTimesRef.current.filter((t) => now - t < 4000), now];
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      const diffs = recent.slice(1).map((t, i) => t - recent[i]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      setBpm(Math.max(60, Math.min(180, Math.round(60000 / avgMs))));
    }
  };

  const effectiveFile = aiFile || activeVideoBlob || null;
  const effectiveFileName = aiFile?.name || activeVideoFileName || 'editor-video.mp4';

  const handleRunSilenceCutter = async () => {
    if (!effectiveFile) return;
    setIsBusy(true);
    setAiError('');
    try {
      const res = await transcribeWithWordsViaRest({file: effectiveFile, filename: effectiveFileName});
      const cuts = detectSmartSilenceCuts(res.words || [], 0.45);
      setSilenceResult({...cuts, wordCount: (res.words || []).length});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Smart Silence Cutter failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunSceneDetect = async () => {
    if (!effectiveFile) return;
    setIsBusy(true);
    setAiError('');
    try {
      const res = await detectScenesViaRest({file: effectiveFile, filename: effectiveFileName, threshold: 27});
      setSceneResult({scenes: res.scenes, backend_used: res.backend_used, scene_ms: res.scene_ms});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Scene-cut detection failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunFlorenceVision = async () => {
    if (!effectiveFile) return;
    setIsBusy(true);
    setAiError('');
    try {
      const res = await analyzeVideoViaRest({file: effectiveFile, filename: effectiveFileName, maxFrames: 4});
      setVisionResult({captions: res.captions, backend_used: res.backend_used, note: res.note});
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Video recognition failed.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      data-guide="fx-stack-panel"
      className="rounded-2xl border border-fuchsia-500/30 bg-slate-900/80 backdrop-blur-md overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-fuchsia-500/10 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-fuchsia-400 shrink-0" />
          <div>
            <div className="text-xs sm:text-sm font-bold text-fuchsia-100 flex flex-wrap items-center gap-2">
              <span>Pro FX Stack, Smart Cuts &amp; Video AI</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">
                {modeLabel}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Multi-Layer Transitions • Smart Silence Cutter • Beat Sync • Auto-Reframe • Scene Intelligence
            </div>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
          {/* 1. WebGL Multi-Transition Stack */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">Live Multi-Transition Preview</span>
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-fuchsia-300">
                  {renderBackend === 'webgl' ? 'Hardware FX' : 'Standard FX'}
                </span>
              </div>
              <canvas
                ref={canvasRef}
                width={480}
                height={270}
                className="w-full rounded-xl border border-slate-700 bg-black"
              />
              <label className="block text-[11px] text-slate-400 space-y-1">
                <span>Transition Progress: {Math.round(progress * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full accent-fuchsia-500"
                />
              </label>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={newFxType}
                  onChange={(e) => setNewFxType(e.target.value as WebGLEffectType)}
                  className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {(Object.keys(EFFECT_LABELS) as WebGLEffectType[]).map((k) => (
                    <option key={k} value={k}>
                      {EFFECT_LABELS[k]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddEffect}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Stack Effect</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {fxStack.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-xs"
                  >
                    <label className="inline-flex items-center gap-2 font-medium text-slate-200">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          setFxStack((prev) =>
                            prev.map((x) => (x.id === item.id ? {...x, enabled: e.target.checked} : x)),
                          )
                        }
                        className="accent-fuchsia-500"
                      />
                      <span>{EFFECT_LABELS[item.type]}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={item.intensity}
                        onChange={(e) =>
                          setFxStack((prev) =>
                            prev.map((x) => (x.id === item.id ? {...x, intensity: Number(e.target.value)} : x)),
                          )
                        }
                        className="w-24 accent-fuchsia-400"
                      />
                      <span className="font-mono text-[11px] w-8 text-right text-slate-400">
                        {Math.round(item.intensity * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setFxStack((prev) => prev.filter((x) => x.id !== item.id))}
                        className="text-slate-500 hover:text-rose-400"
                        aria-label="Remove effect"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Beat Markers & Auto-Reframe (16:9 -> 9:16) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Beat Markers ({bpm} BPM)</span>
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-bold text-amber-200"
                >
                  Tap Tempo
                </button>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
              <div className="flex flex-wrap gap-1 max-h-14 overflow-y-auto">
                {beats.slice(0, 24).map((b) => (
                  <span key={b} className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-amber-300">
                    {b.toFixed(1)}s
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <Crop className="w-3.5 h-3.5 text-cyan-400" />
                <span>Auto-Reframe Presets (16:9 → 9:16)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AUTO_REFRAME_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setReframePreset(p.id);
                      onApplyAspect?.(p.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      reframePreset === p.id
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="block text-[11px] text-slate-400 space-y-1">
                <span>Focal Point X: {Math.round(focalX * 100)}% (Crop {cropPreview.sw}×{cropPreview.sh} @ x={cropPreview.sx})</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={focalX}
                  onChange={(e) => setFocalX(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
            </div>
          </div>

          {/* 3. Smart Silence Cutter, Scene Cuts & Visual Recognition */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  Smart Video Intelligence: Silence Cutter, Scene Cuts &amp; Visual Analysis
                </span>
                {effectiveFile && (
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                    Active clip: {effectiveFileName}
                  </span>
                )}
              </div>
              <input
                type="file"
                accept="video/*,audio/*"
                onChange={(e) => setAiFile(e.target.files?.[0] || null)}
                className="text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!effectiveFile || isBusy}
                onClick={() => void handleRunSilenceCutter()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
                <span>Smart Silence Cutter</span>
              </button>
              <button
                type="button"
                disabled={!effectiveFile || isBusy}
                onClick={() => void handleRunSceneDetect()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Detect Scene Cuts</span>
              </button>
              <button
                type="button"
                disabled={!effectiveFile || isBusy}
                onClick={() => void handleRunFlorenceVision()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Analyze Scene Visuals</span>
              </button>
            </div>

            {aiError && <p className="text-xs text-rose-400">{aiError}</p>}

            {silenceResult && (
              <div className="text-xs rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-slate-200">
                Words: <strong>{silenceResult.wordCount}</strong> • Silent gaps (&ge;0.45s):{' '}
                <strong>{silenceResult.silences.length}</strong> ({silenceResult.totalSilenceSec}s removable) • Keep ranges:{' '}
                {silenceResult.keepRanges.map((r) => `${r.start}s–${r.end}s`).join(', ')}
              </div>
            )}

            {sceneResult && (
              <div className="text-xs rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-slate-200">
                Scenes detected (<strong>{formatVideoAiBackendLabel(sceneResult.backend_used)}</strong>, {sceneResult.scene_ms}ms):{' '}
                {sceneResult.scenes.map((s, i) => `#${i + 1} ${s.start_sec}s–${s.end_sec}s`).join(' | ')}
              </div>
            )}

            {visionResult && (
              <div className="text-xs rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1 text-slate-200">
                <div className="text-[11px] text-purple-300 font-semibold">
                  Engine: {formatVideoAiBackendLabel(visionResult.backend_used)}
                </div>
                {visionResult.note && (
                  <p className="text-[11px] text-amber-300">
                    Visual analysis preview mode — restart your Studio GPU server after updating to enable full frame captioning.
                  </p>
                )}
                {visionResult.captions.map((c) => (
                  <div key={c.frame_index}>
                    <span className="font-mono text-slate-400">[{c.timestamp_sec}s]</span> {c.caption}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
