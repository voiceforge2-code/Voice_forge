import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Film,
  Languages,
  Loader2,
  Mic,
  Radio,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  LiveAudioChunkStreamer,
  exportDubViaRest,
  getAiEngineHttpBaseUrl,
  lipSyncViaRest,
  translateDubViaRest,
  type LiveDubChunkResult,
} from '../services/aiEngineWs';

interface LiveAiDubPipelinePanelProps {
  defaultLanguage?: string;
  defaultDurationSec?: number;
  onTrackJob?: (jobId: string) => void;
}

type PipelineTab = 'live-stream' | 'translate-dub' | 'master-export' | 'lip-sync';

interface SavedVoiceOption {
  voice_id: string;
  name: string;
}

export const LiveAiDubPipelinePanel: React.FC<LiveAiDubPipelinePanelProps> = ({
  defaultLanguage = 'Hindi',
  defaultDurationSec = 0,
  onTrackJob,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<PipelineTab>('live-stream');
  const [targetLanguage, setTargetLanguage] = useState(defaultLanguage || 'Hindi');
  const [chunkMs, setChunkMs] = useState(3000);

  // Live chunk streamer state
  const streamerRef = useRef<LiveAudioChunkStreamer | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveFeed, setLiveFeed] = useState<Array<{id: string; src: string; translated: string; backend: string}>>([]);
  const [liveError, setLiveError] = useState('');

  // Translate & Dub state
  const [translateFile, setTranslateFile] = useState<File | null>(null);
  const [savedVoices, setSavedVoices] = useState<SavedVoiceOption[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [isTranslatingDub, setIsTranslatingDub] = useState(false);
  const [translateResult, setTranslateResult] = useState<{
    transcription: string;
    translated_text: string;
    translator_backend: string;
    audio_url?: string;
  } | null>(null);
  const [translateError, setTranslateError] = useState('');

  // Master Export (FFmpeg + SRT + Timing Sync) state
  const [dubAudioFile, setDubAudioFile] = useState<File | null>(null);
  const [sourceVideoFile, setSourceVideoFile] = useState<File | null>(null);
  const [bgmStemFile, setBgmStemFile] = useState<File | null>(null);
  const [bgmVolume, setBgmVolume] = useState(0.25);
  const [targetDurationSec, setTargetDurationSec] = useState<number>(defaultDurationSec > 0 ? defaultDurationSec : 0);
  const [autoSubtitles, setAutoSubtitles] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportResult, setExportResult] = useState<{
    output_url: string;
    srt_url: string;
    srt_content: string;
    media_type: string;
    storage_backend: string;
  } | null>(null);
  const [exportError, setExportError] = useState('');

  // AI Lip-Sync (Wav2Lip / SadTalker + Real-ESRGAN / High-Bitrate MP4) state
  const [lsVideoFile, setLsVideoFile] = useState<File | null>(null);
  const [lsAudioFile, setLsAudioFile] = useState<File | null>(null);
  const [lsEngine, setLsEngine] = useState<'wav2lip' | 'sadtalker'>('wav2lip');
  const [lsEnhanceFace, setLsEnhanceFace] = useState(true);
  const [isLipSyncing, setIsLipSyncing] = useState(false);
  const [lsResult, setLsResult] = useState<{
    video_url: string;
    engine_used: string;
    postprocess_used: string;
    note?: string;
  } | null>(null);
  const [lsError, setLsError] = useState('');

  useEffect(() => {
    if (defaultLanguage) setTargetLanguage(defaultLanguage);
  }, [defaultLanguage]);

  useEffect(() => {
    return () => {
      streamerRef.current?.stop();
    };
  }, []);

  const loadSavedVoices = async () => {
    try {
      const res = await fetch(`${getAiEngineHttpBaseUrl()}/voices`);
      if (!res.ok) return;
      const data = (await res.json()) as {voices?: SavedVoiceOption[]};
      if (Array.isArray(data.voices)) {
        setSavedVoices(data.voices);
      }
    } catch {
      // Backend may be offline in pure-local browser mode
    }
  };

  useEffect(() => {
    if (expanded && activeTab === 'translate-dub' && savedVoices.length === 0) {
      void loadSavedVoices();
    }
  }, [expanded, activeTab, savedVoices.length]);

  const handleToggleLiveStream = async () => {
    if (isStreaming) {
      streamerRef.current?.stop();
      streamerRef.current = null;
      setIsStreaming(false);
      return;
    }
    setLiveError('');
    const streamer = new LiveAudioChunkStreamer();
    streamerRef.current = streamer;
    try {
      await streamer.start({
        targetLanguage,
        chunkIntervalMs: chunkMs,
        onResult: (evt: LiveDubChunkResult) => {
          if (evt.type === 'error') {
            setLiveError(evt.message || 'Live dubbing error.');
            return;
          }
          if (evt.type === 'chunk_result' && (evt.transcription || evt.translated_text)) {
            setLiveFeed((prev) => [
              {
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                src: evt.transcription || '',
                translated: evt.translated_text || '',
                backend: evt.translator_backend || 'ai-engine',
              },
              ...prev.slice(0, 14),
            ]);
          }
        },
        onError: (err) => setLiveError(err),
      });
      setIsStreaming(true);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to start mic stream.');
      setIsStreaming(false);
    }
  };

  const handleRunTranslateDub = async () => {
    if (!translateFile) return;
    setIsTranslatingDub(true);
    setTranslateError('');
    setTranslateResult(null);
    const jobId = `tr_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await translateDubViaRest({
        file: translateFile,
        filename: translateFile.name,
        targetLanguage,
        voiceId: selectedVoiceId || undefined,
        jobId,
      });
      setTranslateResult({
        transcription: res.transcription,
        translated_text: res.translated_text,
        translator_backend: res.translator_backend,
        audio_url: res.audio_url,
      });
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Translate & Dub failed.');
    } finally {
      setIsTranslatingDub(false);
    }
  };

  const handleRunMasterExport = async () => {
    if (!dubAudioFile) return;
    setIsExporting(true);
    setExportError('');
    setExportResult(null);
    const jobId = `exp_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await exportDubViaRest({
        dubAudio: dubAudioFile,
        dubFilename: dubAudioFile.name,
        video: sourceVideoFile || undefined,
        videoFilename: sourceVideoFile?.name,
        bgmAudio: bgmStemFile || undefined,
        bgmFilename: bgmStemFile?.name,
        bgmVolume,
        targetDurationSec: targetDurationSec > 0 ? targetDurationSec : undefined,
        autoSubtitles,
        jobId,
      });
      setExportResult({
        output_url: res.output_url,
        srt_url: res.srt_url,
        srt_content: res.srt_content,
        media_type: res.media_type,
        storage_backend: res.storage_backend,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Master export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleRunLipSync = async () => {
    if (!lsVideoFile || !lsAudioFile) return;
    setIsLipSyncing(true);
    setLsError('');
    setLsResult(null);
    const jobId = `ls_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await lipSyncViaRest({
        video: lsVideoFile,
        videoFilename: lsVideoFile.name,
        audio: lsAudioFile,
        audioFilename: lsAudioFile.name,
        engine: lsEngine,
        upscale: lsEnhanceFace ? 'auto' : 'none',
        enhanceFace: lsEnhanceFace,
        jobId,
      });
      setLsResult({
        video_url: res.video_url,
        engine_used: res.engine_used,
        postprocess_used: res.postprocess_used,
        note: res.note,
      });
    } catch (err) {
      setLsError(err instanceof Error ? err.message : 'AI Lip-Sync failed.');
    } finally {
      setIsLipSyncing(false);
    }
  };

  return (
    <div className="rounded-xl border border-indigo-500/30 bg-slate-900/75 backdrop-blur-md overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-indigo-500/10 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-indigo-100 tracking-wide">
              AI Engine Pipeline — Live Stream, Translate &amp; Master Export
            </div>
            <div className="text-[11px] text-slate-400">
              2–5s Mic Chunks (WSS) • Whisper + LLM Translation • FFmpeg BGM Merge + Timing Sync + SRT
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
        <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('live-stream')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'live-stream'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>1. Live Mic Chunks</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('translate-dub')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'translate-dub'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>2. Translate &amp; Voice Dub</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('master-export')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'master-export'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>3. Master Export (FFmpeg + SRT)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lip-sync')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'lip-sync'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>4. AI Lip-Sync (Wav2Lip)</span>
            </button>
          </div>

          {/* Tab 1: Live Mic Chunk Streamer */}
          {activeTab === 'live-stream' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Target Language</span>
                  <input
                    type="text"
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    placeholder="Hindi, English, Spanish..."
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Chunk Interval</span>
                  <select
                    value={chunkMs}
                    onChange={(e) => setChunkMs(Number(e.target.value))}
                    disabled={isStreaming}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value={2000}>2 seconds (Low latency)</option>
                    <option value={3000}>3 seconds (Balanced)</option>
                    <option value={5000}>5 seconds (Higher accuracy)</option>
                  </select>
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => void handleToggleLiveStream()}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      isStreaming
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {isStreaming ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{isStreaming ? 'Stop Live Stream' : 'Start Live Mic Stream'}</span>
                  </button>
                </div>
              </div>

              {liveError && <p className="text-xs text-rose-400">{liveError}</p>}

              {liveFeed.length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-lg bg-slate-950/80 p-2.5 border border-slate-800">
                  {liveFeed.map((item) => (
                    <div key={item.id} className="text-xs border-b border-slate-800/80 pb-1.5 last:border-0 last:pb-0">
                      <div className="text-slate-400">{item.src}</div>
                      <div className="text-emerald-300 font-medium">{item.translated}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Translate & Voice-Clone Dub */}
          {activeTab === 'translate-dub' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Audio / Video Clip</span>
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    onChange={(e) => setTranslateFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Target Language</span>
                  <input
                    type="text"
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Cloned Voice (Optional)</span>
                  <select
                    value={selectedVoiceId}
                    onChange={(e) => setSelectedVoiceId(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">Translation only (no TTS)</option>
                    {savedVoices.map((v) => (
                      <option key={v.voice_id} value={v.voice_id}>
                        {v.name} ({v.voice_id})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                disabled={!translateFile || isTranslatingDub}
                onClick={() => void handleRunTranslateDub()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {isTranslatingDub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                <span>{isTranslatingDub ? 'Processing...' : 'Run Transcribe + Translate + Dub'}</span>
              </button>

              {translateError && <p className="text-xs text-rose-400">{translateError}</p>}

              {translateResult && (
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400">Transcript: </span>
                    <span className="text-slate-200">{translateResult.transcription || '(no speech detected)'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Translated ({translateResult.translator_backend}): </span>
                    <span className="text-emerald-300 font-medium">{translateResult.translated_text}</span>
                  </div>
                  {translateResult.audio_url && (
                    <div className="pt-1 flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-indigo-400" />
                      <audio controls src={translateResult.audio_url} className="h-8 flex-1" />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Master Export (FFmpeg + BGM + Timing Sync + SRT) */}
          {activeTab === 'master-export' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Dubbed Voice (Required)</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setDubAudioFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Source Video (Optional MP4/WebM)</span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={(e) => setSourceVideoFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>BGM Stem (Optional no_vocals.wav)</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setBgmStemFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>BGM Volume: {Math.round(bgmVolume * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgmVolume}
                    onChange={(e) => setBgmVolume(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Timing Sync Duration (sec, 0 = auto)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={targetDurationSec}
                    onChange={(e) => setTargetDurationSec(Number(e.target.value) || 0)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 pt-4">
                  <input
                    type="checkbox"
                    checked={autoSubtitles}
                    onChange={(e) => setAutoSubtitles(e.target.checked)}
                    className="rounded border-slate-600 accent-indigo-500"
                  />
                  <span>Auto-generate SRT Subtitles</span>
                </label>
              </div>

              <button
                type="button"
                disabled={!dubAudioFile || isExporting}
                onClick={() => void handleRunMasterExport()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                <span>{isExporting ? 'Exporting via FFmpeg...' : 'Export Master + SRT'}</span>
              </button>

              {exportError && <p className="text-xs text-rose-400">{exportError}</p>}

              {exportResult && (
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={exportResult.output_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Master ({exportResult.media_type})</span>
                    </a>
                    <a
                      href={exportResult.srt_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Download .SRT</span>
                    </a>
                    <span className="text-[11px] text-slate-400">Storage: {exportResult.storage_backend}</span>
                  </div>
                  {exportResult.srt_content && (
                    <pre className="max-h-28 overflow-y-auto text-[11px] text-slate-300 bg-slate-900 p-2 rounded border border-slate-800 whitespace-pre-wrap">
                      {exportResult.srt_content}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: AI Lip-Sync (Wav2Lip / SadTalker + Real-ESRGAN / High-Bitrate MP4) */}
          {activeTab === 'lip-sync' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Source Video (MP4 / WebM / MOV)</span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={(e) => setLsVideoFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Dubbed / Cloned Voice Audio</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setLsAudioFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Lip-Sync AI Model</span>
                  <select
                    value={lsEngine}
                    onChange={(e) => setLsEngine(e.target.value as 'wav2lip' | 'sadtalker')}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="wav2lip">Wav2Lip (Fast &amp; Reliable — Colab T4 GPU)</option>
                    <option value="sadtalker">SadTalker (Expressive Face Animation)</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 pt-4">
                  <input
                    type="checkbox"
                    checked={lsEnhanceFace}
                    onChange={(e) => setLsEnhanceFace(e.target.checked)}
                    className="rounded border-slate-600 accent-indigo-500"
                  />
                  <span>Quality Post-Processing (Real-ESRGAN / Sharp MP4)</span>
                </label>
              </div>

              <button
                type="button"
                disabled={!lsVideoFile || !lsAudioFile || isLipSyncing}
                onClick={() => void handleRunLipSync()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {isLipSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isLipSyncing ? 'Rendering Lip-Sync MP4...' : 'Run AI Lip-Sync & High-Bitrate Encode'}</span>
              </button>

              {lsError && <p className="text-xs text-rose-400">{lsError}</p>}

              {lsResult && (
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={lsResult.video_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Lip-Synced MP4</span>
                    </a>
                    <span className="text-[11px] text-slate-400">
                      Engine: {lsResult.engine_used} • Post-process: {lsResult.postprocess_used}
                    </span>
                  </div>
                  {lsResult.note && <p className="text-[11px] text-amber-300">{lsResult.note}</p>}
                  <video controls src={lsResult.video_url} className="w-full max-h-52 rounded-lg bg-black" />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
