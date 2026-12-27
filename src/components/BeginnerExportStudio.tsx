import React, {useMemo, useState} from 'react';
import {Download, FileText, Film, Languages, Loader2, Sparkles, Subtitles} from 'lucide-react';
import {SUPPORTED_LANGUAGES, type ScriptCueLine} from '../data/voiceCatalog';
import {
  detectLipActivityWindows,
  encodeMp3FromChannels,
  encodeWavFromChannels,
  triggerBlobDownload,
} from '../utils/audioAnalysis';
import type {StoredRecordingEntry} from '../utils/gateAndStorage';
import {translateScriptLines} from '../services/geminiClient';

interface BeginnerExportStudioProps {
  recordings: StoredRecordingEntry[];
  dubLanguage: string;
  hasByokKey: boolean;
  onOpenVideoEditor: (takeId?: string) => void;
}

function fmtSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export const BeginnerExportStudio: React.FC<BeginnerExportStudioProps> = ({
  recordings,
  dubLanguage,
  hasByokKey,
  onOpenVideoEditor,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => recordings[0]?.id || '');
  const [transcriptText, setTranscriptText] = useState('');
  const [targetLang, setTargetLang] = useState<string>(dubLanguage || 'English');
  const [translatedText, setTranslatedText] = useState('');
  const [busyAction, setBusyAction] = useState<'none' | 'wav' | 'mp3' | 'sub' | 'tr'>('none');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const activeTake = useMemo(
    () => recordings.find((r) => r.id === selectedId) || recordings[0] || null,
    [recordings, selectedId],
  );

  const decodeSelectedTake = async (): Promise<AudioBuffer | null> => {
    if (!activeTake) return null;
    const ctx = new AudioContext();
    try {
      let ab: ArrayBuffer | null = null;
      if (activeTake.audioBlob) ab = await activeTake.audioBlob.arrayBuffer();
      else if (activeTake.audioBase64) {
        ab = Uint8Array.from(atob(activeTake.audioBase64), (c) => c.charCodeAt(0)).buffer;
      }
      if (!ab) return null;
      return await ctx.decodeAudioData(ab.slice(0));
    } finally {
      void ctx.close();
    }
  };

  const handleExportAudio = async (fmt: 'wav' | 'mp3') => {
    if (!activeTake) {
      setErrorMsg('Record or generate a voice take first to export.');
      return;
    }
    setErrorMsg('');
    setNotice('');
    setBusyAction(fmt);
    try {
      const decoded = await decodeSelectedTake();
      if (!decoded) throw new Error('Could not read audio bytes for this take.');
      const channels = Array.from({length: decoded.numberOfChannels}, (_, i) => decoded.getChannelData(i));
      const safeBase = activeTake.title.replace(/[^a-z0-9-_]+/gi, '_') || 'voice-dub-forge-master';
      if (fmt === 'wav') {
        const bytes = encodeWavFromChannels(channels, decoded.sampleRate);
        triggerBlobDownload(
          new Blob([bytes.buffer as ArrayBuffer], {type: 'audio/wav'}),
          `${safeBase}-master.wav`,
        );
      } else {
        const bytes = encodeMp3FromChannels(channels, decoded.sampleRate, 192);
        triggerBlobDownload(
          new Blob([bytes.buffer as ArrayBuffer], {type: 'audio/mpeg'}),
          `${safeBase}-master.mp3`,
        );
      }
      setNotice(`Saved watermark-free .${fmt.toUpperCase()} master directly to your device Downloads (ready for YouTube/Reels)!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyAction('none');
    }
  };

  const handleAutoBuildTimedTranscript = async () => {
    if (!activeTake) {
      setErrorMsg('Select a saved voice take first.');
      return;
    }
    setErrorMsg('');
    setBusyAction('sub');
    try {
      const decoded = await decodeSelectedTake();
      if (!decoded) throw new Error('Could not decode audio.');
      const wins = detectLipActivityWindows(decoded.getChannelData(0), decoded.sampleRate, 0.08, 0.02);
      const existingLines = transcriptText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (existingLines.length === 0) {
        const cues = (wins.length > 0 ? wins : [{startSec: 0, endSec: Math.max(2, decoded.duration)}]).map(
          (w, i) => `[${w.startSec.toFixed(1)}s-${w.endSec.toFixed(1)}s] Spoken phrase ${i + 1}`,
        );
        setTranscriptText(cues.join('\n'));
        setNotice(`Detected ${cues.length} speech cue windows. Edit your exact lines above, translate if needed, and export .SRT!`);
      } else {
        setNotice(`Ready to export ${existingLines.length} lines timed across ${decoded.duration.toFixed(1)}s.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not analyze audio timing.');
    } finally {
      setBusyAction('none');
    }
  };

  const handleAutoTranslate = async () => {
    const lines = transcriptText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\[[^\]]+\]\s*/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMsg('Type or auto-detect your transcript lines first.');
      return;
    }
    if (!hasByokKey) {
      setErrorMsg('Add your own AI key in Settings to enable 45-language Auto-Translation.');
      return;
    }
    setErrorMsg('');
    setBusyAction('tr');
    try {
      const dur = Math.max(3, activeTake?.durationSec || lines.length * 3);
      const step = dur / lines.length;
      const cueLines: ScriptCueLine[] = lines.map((text, idx) => ({
        id: `tr-${idx + 1}`,
        speaker: 'VOICE',
        text,
        emotionCue: 'natural',
        startSec: Number((idx * step).toFixed(2)),
        endSec: Number(((idx + 1) * step).toFixed(2)),
      }));
      const res = await translateScriptLines({
        lines: cueLines,
        fromLanguage: dubLanguage || 'English',
        toLanguage: targetLang,
        genreName: 'YouTube Narration',
      });
      setTranslatedText(res.lines.map((l) => l.text).join('\n'));
      setNotice(`Translated ${res.lines.length} subtitle lines into ${targetLang}!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto-translation failed.');
    } finally {
      setBusyAction('none');
    }
  };

  const handleExportSubtitles = (format: 'srt' | 'vtt') => {
    const sourceText = (translatedText.trim() || transcriptText.trim());
    const lines = sourceText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\[[^\]]+\]\s*/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMsg('Add transcript or translated lines before exporting subtitles.');
      return;
    }
    const totalDur = Math.max(lines.length * 2.5, activeTake?.durationSec || lines.length * 3);
    const step = totalDur / lines.length;
    const body =
      format === 'srt'
        ? lines
            .map((line, i) => `${i + 1}\n${fmtSrtTime(i * step)} --> ${fmtSrtTime((i + 1) * step)}\n${line}\n`)
            .join('\n')
        : `WEBVTT\n\n${lines
            .map(
              (line, i) =>
                `${fmtSrtTime(i * step).replace(',', '.')} --> ${fmtSrtTime((i + 1) * step).replace(',', '.')}\n${line}\n`,
            )
            .join('\n')}`;

    const base = activeTake?.title.replace(/[^a-z0-9-_]+/gi, '_') || 'voice-dub-forge';
    triggerBlobDownload(new Blob([body], {type: 'text/plain;charset=utf-8'}), `${base}-subtitles.${format}`);
    setNotice(`Saved .${format.toUpperCase()} subtitles to your device Downloads (ready for YouTube upload)!`);
  };

  return (
    <section className="rounded-2xl border border-emerald-400/35 bg-[#0A111D]/95 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Final YouTube-Ready Export (No Watermark · Internal Storage)</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Export Voice Master (.WAV / .MP3), Transcript, Auto-Translate &amp; Subtitles (.SRT / .VTT)
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onOpenVideoEditor(activeTake?.id)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-extrabold text-[#05070E]"
        >
          <Film className="w-3.5 h-3.5" />
          <span>Export Full Video + Burned Subtitles</span>
        </button>
      </div>

      {/* Take Selector + Audio Master Download */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={activeTake?.id || ''}
          onChange={(e) => setSelectedId(e.target.value)}
          className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white"
        >
          {recordings.length === 0 ? (
            <option value="">No recorded/AI takes yet — record in Dubbing or generate above</option>
          ) : (
            recordings.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.durationSec.toFixed(1)}s)
              </option>
            ))
          )}
        </select>

        <button
          type="button"
          disabled={!activeTake || busyAction !== 'none'}
          onClick={() => void handleExportAudio('wav')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-100 disabled:opacity-40"
        >
          {busyAction === 'wav' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>Save .WAV</span>
        </button>

        <button
          type="button"
          disabled={!activeTake || busyAction !== 'none'}
          onClick={() => void handleExportAudio('mp3')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 hover:bg-cyan-500/30 px-3 py-2 text-xs font-bold text-cyan-100 disabled:opacity-40"
        >
          {busyAction === 'mp3' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>Save .MP3</span>
        </button>
      </div>

      {/* Transcript + Auto-Translate + Subtitles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="beginner-transcript" className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-cyan-300" />
              <span>Transcript (One line per subtitle cue)</span>
            </label>
            <button
              type="button"
              disabled={!activeTake || busyAction !== 'none'}
              onClick={() => void handleAutoBuildTimedTranscript()}
              className="text-[11px] font-bold text-cyan-300 hover:underline disabled:opacity-40"
            >
              Detect Speech Cues
            </button>
          </div>
          <textarea
            id="beginner-transcript"
            rows={4}
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            placeholder="Paste or type your spoken lines here (each line becomes a timed YouTube subtitle)..."
            className="w-full rounded-lg border border-white/15 bg-[#070B14] p-2.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-amber-300" />
              <span>Auto-Translate Subtitles</span>
            </span>
            <div className="flex items-center gap-1.5">
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="rounded border border-white/15 bg-[#070B14] px-2 py-0.5 text-[11px] text-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyAction !== 'none'}
                onClick={() => void handleAutoTranslate()}
                className="rounded bg-violet-500/25 border border-violet-400/50 hover:bg-violet-500/35 px-2.5 py-0.5 text-[11px] font-bold text-violet-100"
              >
                {busyAction === 'tr' ? 'Translating...' : 'Translate'}
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={translatedText}
            onChange={(e) => setTranslatedText(e.target.value)}
            placeholder="Translated subtitle lines appear here (optional — or export original transcript directly)..."
            className="w-full rounded-lg border border-white/15 bg-[#070B14] p-2.5 text-xs text-white placeholder:text-slate-500"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExportSubtitles('srt')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-100"
          >
            <Subtitles className="w-3.5 h-3.5" />
            <span>Download .SRT (YouTube)</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportSubtitles('vtt')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200"
          >
            <Subtitles className="w-3.5 h-3.5" />
            <span>Download .VTT</span>
          </button>
        </div>

        {notice && <span className="text-xs text-emerald-300">{notice}</span>}
        {errorMsg && <span className="text-xs text-rose-300">{errorMsg}</span>}
      </div>
    </section>
  );
};
