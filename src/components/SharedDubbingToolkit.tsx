import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Mic,
  Play,
  Sliders,
  Sparkles,
  Square,
  Timer,
  Volume2,
} from 'lucide-react';
import type {ScriptCueLine} from '../data/voiceCatalog';

interface SharedDubbingToolkitProps {
  lines: ScriptCueLine[];
  playheadSec: number;
  defaultExpanded?: boolean;
  modeLabel?: 'Studio Mode' | 'Practice Mode';
}

export const SharedDubbingToolkit: React.FC<SharedDubbingToolkitProps> = ({
  lines,
  playheadSec,
  defaultExpanded = false,
  modeLabel = 'Practice Mode',
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  // Synced Teleprompter / Karaoke Cue + 3-2-1 Lead-In
  const [countdown, setCountdown] = useState<number | null>(null);
  const [autoDuckEnabled, setAutoDuckEnabled] = useState(true);
  const [duckLevelPct, setDuckLevelPct] = useState(25);
  const [bgmDucked, setBgmDucked] = useState(false);

  // Punch-In Retake per timeline segment (preserves all other takes!)
  const [selectedLineId, setSelectedLineId] = useState<string>(lines[0]?.id || '');
  const [segmentTakes, setSegmentTakes] = useState<Record<string, {url: string; durationSec: number}>>({});
  const [recordingLineId, setRecordingLineId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bgmGainRef = useRef<GainNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Instant A/B Original vs. Dub Toggle
  const [abMode, setAbMode] = useState<'original' | 'dub'>('dub');

  // Lightweight Web Audio Mic Voice Polish chain toggles
  const [polishGate, setPolishGate] = useState(true);
  const [polishEq, setPolishEq] = useState(true);
  const [polishCompressor, setPolishCompressor] = useState(true);
  const [isMonitoringPolish, setIsMonitoringPolish] = useState(false);
  const monitorStreamRef = useRef<MediaStream | null>(null);
  const monitorCtxRef = useRef<AudioContext | null>(null);
  const [toolkitError, setToolkitError] = useState('');

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  useEffect(() => {
    if (lines.length > 0 && !lines.some((l) => l.id === selectedLineId)) {
      setSelectedLineId(lines[0].id);
    }
  }, [lines, selectedLineId]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      monitorStreamRef.current?.getTracks().forEach((t) => t.stop());
      void monitorCtxRef.current?.close();
      void audioCtxRef.current?.close();
      Object.values(segmentTakes).forEach((t) => URL.revokeObjectURL(t.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCueIndex = useMemo(() => {
    if (!lines.length) return -1;
    const idx = lines.findIndex((l) => playheadSec >= l.startSec && playheadSec <= l.endSec);
    return idx >= 0 ? idx : 0;
  }, [lines, playheadSec]);

  const activeCue = activeCueIndex >= 0 ? lines[activeCueIndex] : null;
  const nextCue = activeCueIndex >= 0 && activeCueIndex + 1 < lines.length ? lines[activeCueIndex + 1] : null;

  const karaokeProgressPct = useMemo(() => {
    if (!activeCue) return 0;
    const span = Math.max(0.2, activeCue.endSec - activeCue.startSec);
    return Math.max(0, Math.min(100, ((playheadSec - activeCue.startSec) / span) * 100));
  }, [activeCue, playheadSec]);

  const playBeep = (freq = 660, durationMs = 110) => {
    try {
      const ctx = audioCtxRef.current || new AudioContext();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch {
      // AudioContext may be blocked before gesture
    }
  };

  const applyDuckGain = (ducked: boolean) => {
    setBgmDucked(ducked);
    if (bgmGainRef.current && audioCtxRef.current) {
      const target = ducked && autoDuckEnabled ? Math.max(0.05, duckLevelPct / 100) : 1.0;
      bgmGainRef.current.gain.setTargetAtTime(target, audioCtxRef.current.currentTime, 0.08);
    }
  };

  const runLeadInCountdown = async (onComplete: () => void) => {
    for (const num of [3, 2, 1]) {
      setCountdown(num);
      playBeep(num === 1 ? 880 : 520, 120);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 700));
    }
    setCountdown(null);
    playBeep(1040, 160);
    onComplete();
  };

  const startPunchInRecording = async (lineId: string) => {
    setToolkitError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: polishGate,
          noiseSuppression: polishGate,
          autoGainControl: polishCompressor,
        },
      });
      const rec = new MediaRecorder(stream);
      const startedAt = performance.now();
      chunksRef.current = [];
      applyDuckGain(true);

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        applyDuckGain(false);
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
        setSegmentTakes((prev) => {
          if (prev[lineId]) URL.revokeObjectURL(prev[lineId].url);
          return {...prev, [lineId]: {url, durationSec}};
        });
        setRecordingLineId(null);
      };

      mediaRecorderRef.current = rec;
      setRecordingLineId(lineId);
      rec.start();
    } catch (err) {
      applyDuckGain(false);
      setToolkitError(err instanceof Error ? err.message : 'Microphone access denied for Punch-In Retake.');
      setRecordingLineId(null);
    }
  };

  const handlePunchInToggle = async () => {
    if (recordingLineId) {
      mediaRecorderRef.current?.stop();
      return;
    }
    if (!selectedLineId) return;
    await runLeadInCountdown(() => {
      void startPunchInRecording(selectedLineId);
    });
  };

  const handleTogglePolishMonitor = async () => {
    setToolkitError('');
    if (isMonitoringPolish) {
      monitorStreamRef.current?.getTracks().forEach((t) => t.stop());
      monitorStreamRef.current = null;
      await monitorCtxRef.current?.close();
      monitorCtxRef.current = null;
      setIsMonitoringPolish(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {noiseSuppression: polishGate, echoCancellation: polishGate},
      });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      let node: AudioNode = source;

      if (polishEq) {
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 85;
        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 3200;
        presence.gain.value = 3.5;
        presence.Q.value = 1.2;
        node.connect(highpass);
        highpass.connect(presence);
        node = presence;
      }

      if (polishCompressor) {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        node.connect(comp);
        node = comp;
      }

      const outGain = ctx.createGain();
      outGain.gain.value = 0.65;
      node.connect(outGain);
      outGain.connect(ctx.destination);

      monitorStreamRef.current = stream;
      monitorCtxRef.current = ctx;
      setIsMonitoringPolish(true);
    } catch (err) {
      setToolkitError(err instanceof Error ? err.message : 'Unable to start live mic voice polish monitor.');
    }
  };

  return (
    <div
      data-guide="dubbing-toolkit"
      className="rounded-xl border border-cyan-500/30 bg-slate-900/80 backdrop-blur-md overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-cyan-500/10 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <Headphones className="w-4 h-4 text-cyan-400 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-cyan-100 tracking-wide flex flex-wrap items-center gap-2">
              <span>Shared Dubbing &amp; Voice Toolkit</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                {modeLabel}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              Karaoke Teleprompter • 3-2-1 Lead-In • Auto Audio Ducking • Punch-In Retake • Instant A/B • Mic Polish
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
          {/* 1. Synced Teleprompter / Karaoke Cue Overlay + 3-2-1 Lead-In */}
          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Timer className="w-3.5 h-3.5" />
                <span>Synced Teleprompter / Karaoke Cue</span>
              </div>
              <button
                type="button"
                disabled={countdown !== null}
                onClick={() => void runLeadInCountdown(() => {})}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-bold text-amber-200 disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                <span>{countdown !== null ? `Starting in ${countdown}...` : '3-2-1 Lead-In'}</span>
              </button>
            </div>

            {countdown !== null && (
              <div className="py-2 text-center text-3xl font-extrabold tracking-widest text-amber-300 animate-pulse">
                {countdown}
              </div>
            )}

            {activeCue ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-bold text-cyan-300">{activeCue.speaker}</span>
                  <span className="font-mono">
                    {activeCue.startSec.toFixed(1)}s – {activeCue.endSec.toFixed(1)}s
                  </span>
                </div>
                <div className="text-sm sm:text-base font-bold text-white leading-snug">
                  {activeCue.text}
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-100"
                    style={{width: `${karaokeProgressPct}%`}}
                  />
                </div>
                {nextCue && (
                  <div className="text-xs text-slate-500 truncate">
                    Next ({nextCue.speaker}): {nextCue.text}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Load a scene or add script lines to activate karaoke cue sync.</p>
            )}
          </div>

          {/* 2. Punch-In Retake + Auto Audio Ducking */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-rose-400" />
                <span>Punch-In Retake (Single Segment)</span>
              </div>
              <select
                value={selectedLineId}
                onChange={(e) => setSelectedLineId(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {lines.map((l, i) => (
                  <option key={l.id} value={l.id}>
                    #{i + 1} {l.speaker} ({l.startSec.toFixed(1)}s–{l.endSec.toFixed(1)}s): {l.text.slice(0, 32)}
                    {segmentTakes[l.id] ? ' ✓' : ''}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!selectedLineId || countdown !== null}
                  onClick={() => void handlePunchInToggle()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    recordingLineId
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-50'
                  }`}
                >
                  {recordingLineId ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{recordingLineId ? 'Stop Retake' : '3-2-1 Punch-In Record'}</span>
                </button>
                <span className="text-[11px] text-slate-400">
                  Saved: {Object.keys(segmentTakes).length}/{lines.length} takes
                </span>
              </div>
              {selectedLineId && segmentTakes[selectedLineId] && (
                <audio controls src={segmentTakes[selectedLineId].url} className="w-full h-8" />
              )}
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Auto Audio Ducking (Web Audio)</span>
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    bgmDucked && autoDuckEnabled
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {bgmDucked && autoDuckEnabled ? `BGM Ducked (${duckLevelPct}%)` : 'BGM Normal (100%)'}
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={autoDuckEnabled}
                  onChange={(e) => setAutoDuckEnabled(e.target.checked)}
                  className="rounded border-slate-600 accent-emerald-500"
                />
                <span>Auto-lower BGM while mic recording is active</span>
              </label>
              <label className="block text-[11px] text-slate-400 space-y-1">
                <span>Duck Level: {duckLevelPct}%</span>
                <input
                  type="range"
                  min={10}
                  max={50}
                  step={5}
                  value={duckLevelPct}
                  onChange={(e) => setDuckLevelPct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </label>
            </div>
          </div>

          {/* 3. Instant A/B Toggle + Lightweight Mic Voice Polish */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Instant A/B Compare (Original vs. Dub)</span>
              </div>
              <div className="inline-flex rounded-lg bg-slate-900 p-1 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setAbMode('original')}
                  className={`px-3 py-1 rounded-md font-bold transition ${
                    abMode === 'original' ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  A: Original
                </button>
                <button
                  type="button"
                  onClick={() => setAbMode('dub')}
                  className={`px-3 py-1 rounded-md font-bold transition ${
                    abMode === 'dub' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  B: Dubbed
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Active preview focus: <strong className="text-white">{abMode === 'original' ? 'Original Audio' : 'Dubbed Voice Track'}</strong>
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Mic Voice Polish (Web Audio API)</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleTogglePolishMonitor()}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    isMonitoringPolish ? 'bg-rose-600 text-white' : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                  }`}
                >
                  {isMonitoringPolish ? 'Stop Monitor' : 'Live Mic Monitor'}
                </button>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={polishGate}
                    onChange={(e) => setPolishGate(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Noise Gate</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={polishEq}
                    onChange={(e) => setPolishEq(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Presence EQ</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={polishCompressor}
                    onChange={(e) => setPolishCompressor(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Compressor</span>
                </label>
              </div>
            </div>
          </div>

          {toolkitError && <p className="text-xs text-rose-400">{toolkitError}</p>}
        </div>
      )}
    </div>
  );
};
