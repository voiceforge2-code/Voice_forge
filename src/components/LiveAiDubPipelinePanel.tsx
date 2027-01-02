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
  Music2,
  Radio,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  LiveAudioChunkStreamer,
  cloneVoiceProfileViaRest,
  convertVoiceRvcViaRest,
  denoiseAudioViaRest,
  exportDubViaRest,
  fetchAiEngineHealth,
  generateMusicViaRest,
  getAiEngineApiToken,
  getAiEngineHttpBaseUrl,
  lipSyncViaRest,
  listRvcModelsViaRest,
  replaceAudioViaRest,
  saveAiEngineApiToken,
  separateStemsViaRest,
  synthesizeVoiceViaRest,
  translateDubViaRest,
  uploadRvcModelViaRest,
  type AiEngineHealthStatus,
  type LiveDubChunkResult,
  type RvcModelOption,
} from '../services/aiEngineWs';

function formatVoiceEngineLabel(backend?: string | null): string {
  const raw = (backend || '').trim().toLowerCase();
  if (!raw) return 'Standard Preview';
  if (raw === 'xtts_v2') return 'GPU Voice Clone';
  if (raw === 'rvc-python' || raw === 'rvc-cli') return 'Real Voice Conversion';
  if (raw === 'gemini') return 'Cloud Neural Voice';
  if (raw === 'qwen3') return 'Studio Neural Voice';
  if (raw.includes('pitch-formant') || raw.includes('ffmpeg')) return 'Studio Pitch Preview (Fallback)';
  if (raw.includes('fallback') || raw === 'local') return 'Standard Preview (Fallback)';
  return 'Studio Voice Engine';
}

interface LiveAiDubPipelinePanelProps {
  defaultLanguage?: string;
  defaultDurationSec?: number;
  defaultExpanded?: boolean;
  onTrackJob?: (jobId: string) => void;
}

type PipelineTab = 'live-stream' | 'translate-dub' | 'master-export' | 'lip-sync' | 'stems-music' | 'xtts-rvc';

interface SavedVoiceOption {
  voice_id: string;
  name: string;
}

export const LiveAiDubPipelinePanel: React.FC<LiveAiDubPipelinePanelProps> = ({
  defaultLanguage = 'Hindi',
  defaultDurationSec = 0,
  defaultExpanded = false,
  onTrackJob,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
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
  const [selectedTtsModel, setSelectedTtsModel] = useState<'auto' | 'xtts_v2' | 'gemini' | 'qwen3' | 'local'>('auto');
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

  // AI Lip-Sync (Wav2Lip / LivePortrait / SadTalker + Real-ESRGAN / CodeFormer / High-Bitrate MP4) state
  const [lsVideoFile, setLsVideoFile] = useState<File | null>(null);
  const [lsAudioFile, setLsAudioFile] = useState<File | null>(null);
  const [lsEngine, setLsEngine] = useState<'wav2lip' | 'liveportrait' | 'sadtalker'>('wav2lip');
  const [lsUpscale, setLsUpscale] = useState<'auto' | 'realesrgan' | 'codeformer' | 'none'>('auto');
  const [lsResizeFactor, setLsResizeFactor] = useState<number>(2);
  const [isLipSyncing, setIsLipSyncing] = useState(false);
  const [lsResult, setLsResult] = useState<{
    video_url: string;
    engine_used: string;
    postprocess_used: string;
    encoder_used?: string;
    note?: string;
  } | null>(null);
  const [lsError, setLsError] = useState('');

  // Stems, Denoise & Prompt-based AI Music state
  const [smMediaFile, setSmMediaFile] = useState<File | null>(null);
  const [smMusicPrompt, setSmMusicPrompt] = useState('Sad piano music for 10 seconds');
  const [smMusicDuration, setSmMusicDuration] = useState(10);
  const [smBgmVolume, setSmBgmVolume] = useState(0.28);
  const [isSmBusy, setIsSmBusy] = useState(false);
  const [smError, setSmError] = useState('');
  const [smResult, setSmResult] = useState<{
    mode: 'stems' | 'denoise' | 'music' | 'replace';
    outputUrl?: string;
    mediaType?: string;
    backendNote?: string;
    stems?: Record<string, string>;
  } | null>(null);

  // XTTS v2 Voice Cloning & RVC Voice Conversion state
  const [cloneRefFile, setCloneRefFile] = useState<File | null>(null);
  const [cloneVoiceName, setCloneVoiceName] = useState('My Custom Voice');
  const [isCloningVoice, setIsCloningVoice] = useState(false);
  const [xttsText, setXttsText] = useState('Namaste! VoiceForge XTTS v2 aapki aawaz me bol sakta hai.');
  const [xttsLanguage, setXttsLanguage] = useState(defaultLanguage || 'Hindi');
  const [isSynthesizingXtts, setIsSynthesizingXtts] = useState(false);
  const [xttsError, setXttsError] = useState('');
  const [xttsResult, setXttsResult] = useState<{
    wav_url: string;
    backend_used: string;
    duration_sec: number;
    fallback_reason?: string | null;
  } | null>(null);

  const [rvcModels, setRvcModels] = useState<RvcModelOption[]>([]);
  const [rvcModelId, setRvcModelId] = useState('');
  const [engineHealth, setEngineHealth] = useState<AiEngineHealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [rvcApiToken, setRvcApiToken] = useState(() => getAiEngineApiToken());
  const [showRvcUpload, setShowRvcUpload] = useState(false);
  const [rvcPthFile, setRvcPthFile] = useState<File | null>(null);
  const [rvcIndexFile, setRvcIndexFile] = useState<File | null>(null);
  const [rvcUploadName, setRvcUploadName] = useState('Character Voice');
  const [isUploadingRvc, setIsUploadingRvc] = useState(false);
  const [rvcSourceFile, setRvcSourceFile] = useState<File | null>(null);
  const [rvcPitchShift, setRvcPitchShift] = useState(0);
  const [rvcF0Method, setRvcF0Method] = useState<'rmvpe' | 'crepe' | 'harvest' | 'pm'>('rmvpe');
  const [rvcIndexRate, setRvcIndexRate] = useState(0.65);
  const [isConvertingRvc, setIsConvertingRvc] = useState(false);
  const [rvcError, setRvcError] = useState('');
  const [rvcResult, setRvcResult] = useState<{
    audio_url: string;
    backend_used: string;
    rvc_ms: number;
    note?: string | null;
  } | null>(null);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);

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

  const loadRvcModels = async () => {
    try {
      const data = await listRvcModelsViaRest();
      setRvcModels(data.models || []);
      if (!rvcModelId && data.models?.length > 0) {
        setRvcModelId(data.models[0].model_id);
      }
    } catch {
      // Backend may be offline in pure-local browser mode
    }
  };

  const refreshEngineHealth = async () => {
    setHealthLoading(true);
    try {
      const status = await fetchAiEngineHealth();
      setEngineHealth(status);
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    if (expanded && (activeTab === 'translate-dub' || activeTab === 'xtts-rvc') && savedVoices.length === 0) {
      void loadSavedVoices();
    }
    if (expanded && activeTab === 'xtts-rvc') {
      void loadRvcModels();
      void refreshEngineHealth();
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
                backend: evt.translator_backend || 'studio',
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
        model: selectedTtsModel,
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
        upscale: lsUpscale,
        enhanceFace: lsUpscale !== 'none',
        resizeFactor: lsResizeFactor,
        jobId,
      });
      setLsResult({
        video_url: res.video_url,
        engine_used: res.engine_used,
        postprocess_used: res.postprocess_used,
        encoder_used: res.encoder_used,
        note: res.note,
      });
    } catch (err) {
      setLsError(err instanceof Error ? err.message : 'AI Lip-Sync failed.');
    } finally {
      setIsLipSyncing(false);
    }
  };

  const handleRunStemsSplit = async () => {
    if (!smMediaFile) return;
    setIsSmBusy(true);
    setSmError('');
    setSmResult(null);
    const jobId = `sep_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await separateStemsViaRest({
        file: smMediaFile,
        filename: smMediaFile.name,
        denoise: true,
        multiStem: true,
        jobId,
      });
      const stems: Record<string, string> = {
        vocals: res.vocals_url,
        no_vocals: res.no_vocals_url,
      };
      if (res.denoised_url) stems.vocals_clean = res.denoised_url;
      if (res.drums_url) stems.drums = res.drums_url;
      if (res.bass_url) stems.bass = res.bass_url;
      if (res.other_url) stems.other = res.other_url;
      setSmResult({
        mode: 'stems',
        backendNote: res.denoise_backend ? `Denoise: ${res.denoise_backend}` : undefined,
        stems,
      });
    } catch (err) {
      setSmError(err instanceof Error ? err.message : '4-Stem separation failed.');
    } finally {
      setIsSmBusy(false);
    }
  };

  const handleRunDenoiseOnly = async () => {
    if (!smMediaFile) return;
    setIsSmBusy(true);
    setSmError('');
    setSmResult(null);
    const jobId = `dn_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await denoiseAudioViaRest({
        file: smMediaFile,
        filename: smMediaFile.name,
        mode: 'auto',
        jobId,
      });
      setSmResult({
        mode: 'denoise',
        outputUrl: res.audio_url,
        mediaType: 'audio/wav',
        backendNote: `Backend: ${res.backend_used} (${res.denoise_ms}ms)`,
      });
    } catch (err) {
      setSmError(err instanceof Error ? err.message : 'Noise cancellation failed.');
    } finally {
      setIsSmBusy(false);
    }
  };

  const handleRunGenerateMusic = async () => {
    if (!smMusicPrompt.trim()) return;
    setIsSmBusy(true);
    setSmError('');
    setSmResult(null);
    const jobId = `mg_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await generateMusicViaRest({
        prompt: smMusicPrompt.trim(),
        durationSec: smMusicDuration,
        backend: 'auto',
        jobId,
      });
      setSmResult({
        mode: 'music',
        outputUrl: res.audio_url,
        mediaType: 'audio/wav',
        backendNote: `Backend: ${res.backend_used}${res.note ? ` • ${res.note}` : ''}`,
      });
    } catch (err) {
      setSmError(err instanceof Error ? err.message : 'AI Music generation failed.');
    } finally {
      setIsSmBusy(false);
    }
  };

  const handleRunReplaceAudio = async () => {
    if (!smMediaFile) return;
    setIsSmBusy(true);
    setSmError('');
    setSmResult(null);
    const jobId = `ra_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await replaceAudioViaRest({
        file: smMediaFile,
        filename: smMediaFile.name,
        musicPrompt: smMusicPrompt.trim() || undefined,
        denoiseVocals: true,
        bgmVolume: smBgmVolume,
        musicDurationSec: smMusicDuration,
        jobId,
      });
      setSmResult({
        mode: 'replace',
        outputUrl: res.output_url,
        mediaType: res.media_type,
        backendNote: `Denoise: ${res.denoise_backend}${res.music_backend ? ` • Music: ${res.music_backend}` : ''}`,
        stems: res.stems,
      });
    } catch (err) {
      setSmError(err instanceof Error ? err.message : 'Replace BGM & Enhance failed.');
    } finally {
      setIsSmBusy(false);
    }
  };

  const handleCloneReferenceVoice = async () => {
    if (!cloneRefFile) return;
    setIsCloningVoice(true);
    setXttsError('');
    try {
      const res = await cloneVoiceProfileViaRest({
        file: cloneRefFile,
        filename: cloneRefFile.name,
        voiceName: cloneVoiceName.trim() || 'Custom Voice',
      });
      await loadSavedVoices();
      setSelectedVoiceId(res.profile.voice_id);
      setCloneRefFile(null);
    } catch (err) {
      setXttsError(err instanceof Error ? err.message : 'Reference voice cloning failed.');
    } finally {
      setIsCloningVoice(false);
    }
  };

  const handleSynthesizeXtts = async () => {
    if (!selectedVoiceId || !xttsText.trim()) return;
    setIsSynthesizingXtts(true);
    setXttsError('');
    setXttsResult(null);
    try {
      const res = await synthesizeVoiceViaRest({
        text: xttsText.trim(),
        voiceId: selectedVoiceId,
        model: 'xtts_v2',
        language: xttsLanguage,
      });
      setXttsResult({
        wav_url: res.wav_url,
        backend_used: res.backend_used,
        duration_sec: res.duration_sec,
        fallback_reason: res.fallback_reason,
      });
    } catch (err) {
      setXttsError(err instanceof Error ? err.message : 'XTTS v2 synthesis failed.');
    } finally {
      setIsSynthesizingXtts(false);
    }
  };

  const handleUploadRvcModel = async () => {
    if (!rvcPthFile) return;
    setIsUploadingRvc(true);
    setRvcError('');
    try {
      const res = await uploadRvcModelViaRest({
        pthFile: rvcPthFile,
        pthFilename: rvcPthFile.name,
        indexFile: rvcIndexFile,
        indexFilename: rvcIndexFile?.name,
        modelName: rvcUploadName.trim() || 'Custom RVC Voice',
        apiToken: rvcApiToken,
      });
      await loadRvcModels();
      setRvcModelId(res.model.model_id);
      setRvcPthFile(null);
      setRvcIndexFile(null);
      setShowRvcUpload(false);
    } catch (err) {
      setRvcError(err instanceof Error ? err.message : 'Failed to upload RVC model.');
    } finally {
      setIsUploadingRvc(false);
    }
  };

  const handleConvertRvc = async () => {
    if (!rvcSourceFile) return;
    setIsConvertingRvc(true);
    setRvcError('');
    setRvcResult(null);
    const jobId = `rvc_${Date.now().toString(36)}`;
    onTrackJob?.(jobId);
    try {
      const res = await convertVoiceRvcViaRest({
        file: rvcSourceFile,
        filename: rvcSourceFile.name,
        modelId: rvcModelId || undefined,
        pitchShift: rvcPitchShift,
        f0Method: rvcF0Method,
        indexRate: rvcIndexRate,
        jobId,
        apiToken: rvcApiToken,
      });
      setRvcResult({
        audio_url: res.audio_url,
        backend_used: res.backend_used,
        rvc_ms: res.rvc_ms,
        note: res.note,
      });
    } catch (err) {
      setRvcError(err instanceof Error ? err.message : 'RVC voice conversion failed.');
    } finally {
      setIsConvertingRvc(false);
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
              2–5s Mic Chunks • Live Speech Translation • Studio Audio Merge + Timing Sync + SRT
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
            <button
              type="button"
              onClick={() => setActiveTab('stems-music')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'stems-music'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>5. Stems, Denoise &amp; AI Music</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('xtts-rvc')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'xtts-rvc'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>6. XTTS v2 &amp; RVC Voice</span>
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
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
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
                <label className="text-xs text-slate-300 space-y-1">
                  <span>TTS Model</span>
                  <select
                    value={selectedTtsModel}
                    onChange={(e) => setSelectedTtsModel(e.target.value as 'auto' | 'xtts_v2' | 'gemini' | 'qwen3' | 'local')}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="auto">Auto (Best Available)</option>
                    <option value="xtts_v2">XTTS v2 (Zero-Shot Clone)</option>
                    <option value="gemini">Gemini 3.8 TTS (Cloud)</option>
                    <option value="qwen3">Qwen3-TTS 1.7B (Cloud)</option>
                    <option value="local">Local CPU Fallback</option>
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Lip-Sync AI Model</span>
                  <select
                    value={lsEngine}
                    onChange={(e) => setLsEngine(e.target.value as 'wav2lip' | 'liveportrait' | 'sadtalker')}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="wav2lip">Wav2Lip (Fast &amp; Reliable — Colab T4)</option>
                    <option value="liveportrait">LivePortrait (Natural Expressions)</option>
                    <option value="sadtalker">SadTalker (Expressive Portrait)</option>
                  </select>
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Quality Post-Processing</span>
                  <select
                    value={lsUpscale}
                    onChange={(e) => setLsUpscale(e.target.value as 'auto' | 'realesrgan' | 'codeformer' | 'none')}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="auto">Auto (Real-ESRGAN / CodeFormer / Sharp MP4)</option>
                    <option value="realesrgan">Real-ESRGAN Upscaler</option>
                    <option value="codeformer">CodeFormer Face Restoration</option>
                    <option value="none">Fast Mode (No Sharpen)</option>
                  </select>
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Render Speed</span>
                  <select
                    value={lsResizeFactor}
                    onChange={(e) => setLsResizeFactor(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value={2}>Fast GPU Render (2x resize — 3x faster)</option>
                    <option value={1}>Full Resolution (1x — highest detail)</option>
                  </select>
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
                      {lsResult.encoder_used ? ` • Encoder: ${lsResult.encoder_used}` : ''}
                    </span>
                  </div>
                  {lsResult.note && <p className="text-[11px] text-amber-300">{lsResult.note}</p>}
                  <video controls src={lsResult.video_url} className="w-full max-h-52 rounded-lg bg-black" />
                </div>
              )}
            </div>
          )}

          {/* Tab 5: 4-Stem Separation, Noise Cancellation & Prompt-Based AI Music */}
          {activeTab === 'stems-music' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Audio / Video File (Vocal Isolation + Noise Cleanup)</span>
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    onChange={(e) => setSmMediaFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>AI Music Prompt (MusicGen / Mood Synth)</span>
                  <input
                    type="text"
                    value={smMusicPrompt}
                    onChange={(e) => setSmMusicPrompt(e.target.value)}
                    placeholder="Sad piano music for 10 seconds..."
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Music Duration: {smMusicDuration}s</span>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    step={1}
                    value={smMusicDuration}
                    onChange={(e) => setSmMusicDuration(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </label>
                <label className="text-xs text-slate-300 space-y-1">
                  <span>Final BGM Mix Level: {Math.round(smBgmVolume * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.04}
                    value={smBgmVolume}
                    onChange={(e) => setSmBgmVolume(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-guide="ai-separate-btn"
                  disabled={!smMediaFile || isSmBusy}
                  onClick={() => void handleRunStemsSplit()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {isSmBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Music2 className="w-3.5 h-3.5" />}
                  <span>4-Stem Split + Denoise</span>
                </button>
                <button
                  type="button"
                  disabled={!smMediaFile || isSmBusy}
                  onClick={() => void handleRunDenoiseOnly()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Denoise Only</span>
                </button>
                <button
                  type="button"
                  disabled={!smMusicPrompt.trim() || isSmBusy}
                  onClick={() => void handleRunGenerateMusic()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate AI Music</span>
                </button>
                <button
                  type="button"
                  disabled={!smMediaFile || isSmBusy}
                  onClick={() => void handleRunReplaceAudio()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Replace BGM &amp; Enhance Vocals</span>
                </button>
              </div>

              {smError && <p className="text-xs text-rose-400">{smError}</p>}

              {smResult && (
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2.5 text-xs">
                  {smResult.backendNote && <p className="text-[11px] text-slate-400">{smResult.backendNote}</p>}
                  {smResult.outputUrl && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <a
                          href={smResult.outputUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Output ({smResult.mediaType || 'audio/wav'})</span>
                        </a>
                      </div>
                      {smResult.mediaType === 'video/mp4' ? (
                        <video controls src={smResult.outputUrl} className="w-full max-h-52 rounded-lg bg-black" />
                      ) : (
                        <audio controls src={smResult.outputUrl} className="w-full h-8" />
                      )}
                    </div>
                  )}
                  {smResult.stems && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(smResult.stems).map(([label, url]) => (
                        <div key={label} className="rounded-lg bg-slate-900 border border-slate-800 p-2 space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-indigo-200 capitalize">{label.replace(/_/g, ' ')}</span>
                            <a href={url} target="_blank" rel="noreferrer" className="text-emerald-300 hover:underline">
                              Download
                            </a>
                          </div>
                          <audio controls src={url} className="w-full h-7" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 6: Zero-Shot Voice Cloning & Voice-to-Voice Conversion */}
          {activeTab === 'xtts-rvc' && (() => {
            const xttsInstalled = Boolean(engineHealth?.xtts_v2?.installed);
            const isCuda = engineHealth?.device === 'cuda';
            const rvcRealReady = Boolean(engineHealth?.rvc?.rvc_python_installed || engineHealth?.rvc?.cli_configured);
            const rvcModelsCount = engineHealth?.rvc?.models_count ?? rvcModels.length;

            const cloneBadge = !engineHealth
              ? {text: 'Offline Preview', cls: 'border-slate-700 bg-slate-800/80 text-slate-300'}
              : xttsInstalled && isCuda
                ? {text: 'Real GPU Synthesis Ready', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'}
                : xttsInstalled
                  ? {text: 'Voice Synthesis Ready', cls: 'border-sky-500/40 bg-sky-500/15 text-sky-300'}
                  : {text: 'Fallback Voice Mode', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300'};

            const convertBadge = !engineHealth
              ? {text: 'Offline Preview', cls: 'border-slate-700 bg-slate-800/80 text-slate-300'}
              : rvcRealReady && rvcModelsCount > 0
                ? {text: 'Real GPU Conversion Ready', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'}
                : rvcRealReady
                  ? {text: 'GPU Ready • Add Voice Model', cls: 'border-teal-500/40 bg-teal-500/15 text-teal-300'}
                  : {text: 'Fallback Pitch Mode', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300'};

            return (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  {engineHealth
                    ? `Live server connected (${isCuda ? 'GPU accelerated' : 'CPU mode'})`
                    : 'Server unreachable — connect your Studio backend URL to enable GPU voice synthesis.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void refreshEngineHealth();
                    void loadRvcModels();
                  }}
                  disabled={healthLoading}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  {healthLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{healthLoading ? 'Checking...' : 'Refresh Status'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Card A: Zero-Shot Multilingual Voice Cloning */}
              <div className="rounded-lg border border-indigo-500/30 bg-slate-950/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-indigo-200">
                    Zero-Shot Voice Clone (17 Languages)
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${cloneBadge.cls}`}>
                    {cloneBadge.text}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
                  <div className="text-[11px] font-medium text-slate-300">1. Add 5–15s Reference Voice</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={cloneVoiceName}
                      onChange={(e) => setCloneVoiceName(e.target.value)}
                      placeholder="Voice name..."
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    <input
                      type="file"
                      accept="audio/*,video/*"
                      onChange={(e) => setCloneRefFile(e.target.files?.[0] || null)}
                      className="text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!cloneRefFile || isCloningVoice}
                    onClick={() => void handleCloneReferenceVoice()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-[11px] font-semibold text-white"
                  >
                    {isCloningVoice ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mic className="w-3 h-3" />}
                    <span>{isCloningVoice ? 'Saving Profile...' : 'Save Reference Voice'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="text-[11px] text-slate-300 space-y-1">
                    <span>Voice Profile</span>
                    <select
                      value={selectedVoiceId}
                      onChange={(e) => setSelectedVoiceId(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="">Select saved voice...</option>
                      {savedVoices.map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>
                          {v.name} ({v.voice_id})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-slate-300 space-y-1">
                    <span>Target Language</span>
                    <input
                      type="text"
                      value={xttsLanguage}
                      onChange={(e) => setXttsLanguage(e.target.value)}
                      placeholder="Hindi, English, Japanese..."
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    />
                  </label>
                </div>

                <textarea
                  rows={2}
                  value={xttsText}
                  onChange={(e) => setXttsText(e.target.value)}
                  placeholder="Enter dialogue to clone and speak..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 p-2 text-xs text-slate-100"
                />

                <button
                  type="button"
                  disabled={!selectedVoiceId || !xttsText.trim() || isSynthesizingXtts}
                  onClick={() => void handleSynthesizeXtts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {isSynthesizingXtts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{isSynthesizingXtts ? 'Synthesizing Voice...' : 'Synthesize Cloned Voice'}</span>
                </button>

                {xttsError && <p className="text-xs text-rose-400">{xttsError}</p>}

                {xttsResult && (
                  <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-emerald-300 font-medium">
                        Engine: {formatVoiceEngineLabel(xttsResult.backend_used)} • {xttsResult.duration_sec}s
                      </span>
                      <a href={xttsResult.wav_url} target="_blank" rel="noreferrer" className="text-indigo-300 hover:underline">
                        Download WAV
                      </a>
                    </div>
                    {xttsResult.fallback_reason && (
                      <p className="text-[11px] text-amber-300">
                        Running in fallback preview mode — enable the GPU Voice Clone model on your Studio server for full neural voice cloning.
                      </p>
                    )}
                    <audio controls src={xttsResult.wav_url} className="w-full h-8" />
                  </div>
                )}
              </div>

              {/* Card B: Voice-to-Voice Conversion (.pth + .index) */}
              <div className="rounded-lg border border-emerald-500/30 bg-slate-950/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-200">
                    Voice-to-Voice Conversion (.pth / .index)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${convertBadge.cls}`}>
                      {convertBadge.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRvcUpload((v) => !v)}
                      className="text-[11px] px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                    >
                      {showRvcUpload ? 'Close Upload' : '+ Upload .pth'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-[11px]">
                  <label className="flex-1 space-y-1 text-slate-400">
                    <span>Studio Server API Token (required when server auth is enabled)</span>
                    <input
                      type="password"
                      value={rvcApiToken}
                      onChange={(e) => {
                        setRvcApiToken(e.target.value);
                        saveAiEngineApiToken(e.target.value);
                      }}
                      placeholder="Paste Studio Server API Token (session only)..."
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    />
                  </label>
                  <div className="text-[10px] text-slate-400 sm:pt-4 whitespace-nowrap">
                    Max: .pth 150 MB · .index 100 MB · audio 25 MB
                  </div>
                </div>

                {showRvcUpload && (
                  <div className="rounded-lg border border-emerald-500/25 bg-slate-900/70 p-2.5 space-y-2 text-[11px]">
                    <input
                      type="text"
                      value={rvcUploadName}
                      onChange={(e) => setRvcUploadName(e.target.value)}
                      placeholder="Model display name..."
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1 text-slate-300">
                        <span>Model (.pth required)</span>
                        <input
                          type="file"
                          accept=".pth"
                          onChange={(e) => setRvcPthFile(e.target.files?.[0] || null)}
                          className="w-full text-[10px] file:mr-1 file:py-0.5 file:px-1.5 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                        />
                      </label>
                      <label className="space-y-1 text-slate-300">
                        <span>Index (.index optional)</span>
                        <input
                          type="file"
                          accept=".index"
                          onChange={(e) => setRvcIndexFile(e.target.files?.[0] || null)}
                          className="w-full text-[10px] file:mr-1 file:py-0.5 file:px-1.5 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={!rvcPthFile || isUploadingRvc}
                      onClick={() => void handleUploadRvcModel()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold"
                    >
                      {isUploadingRvc ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>{isUploadingRvc ? 'Uploading...' : 'Save Voice Model'}</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="text-[11px] text-slate-300 space-y-1">
                    <span>Source Vocal Audio / Video</span>
                    <input
                      type="file"
                      accept="audio/*,video/*"
                      onChange={(e) => setRvcSourceFile(e.target.files?.[0] || null)}
                      className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
                    />
                  </label>
                  <label className="text-[11px] text-slate-300 space-y-1">
                    <span>Voice Model</span>
                    <select
                      value={rvcModelId}
                      onChange={(e) => setRvcModelId(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                    >
                      {rvcModels.length === 0 ? (
                        <option value="">No voice model uploaded (Standard pitch preview)</option>
                      ) : (
                        rvcModels.map((m) => (
                          <option key={m.model_id} value={m.model_id}>
                            {m.name} ({m.size_mb} MB{m.has_index ? ' + index' : ''})
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center text-[11px] text-slate-300">
                  <label className="space-y-1">
                    <span>Pitch: {rvcPitchShift > 0 ? `+${rvcPitchShift}` : rvcPitchShift} st</span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={rvcPitchShift}
                      onChange={(e) => setRvcPitchShift(Number(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Pitch Tracker</span>
                    <select
                      value={rvcF0Method}
                      onChange={(e) => setRvcF0Method(e.target.value as 'rmvpe' | 'crepe' | 'harvest' | 'pm')}
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="rmvpe">Studio High (Default)</option>
                      <option value="crepe">Balanced</option>
                      <option value="harvest">Smooth</option>
                      <option value="pm">Fast Preview</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Voice Blend: {rvcIndexRate.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={rvcIndexRate}
                      onChange={(e) => setRvcIndexRate(Number(e.target.value))}
                      className="w-full accent-indigo-500"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={!rvcSourceFile || isConvertingRvc}
                  onClick={() => void handleConvertRvc()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                >
                  {isConvertingRvc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{isConvertingRvc ? 'Converting Voice...' : 'Convert Voice'}</span>
                </button>

                {rvcError && <p className="text-xs text-rose-400">{rvcError}</p>}

                {rvcResult && (
                  <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-emerald-300 font-medium">
                        Engine: {formatVoiceEngineLabel(rvcResult.backend_used)} ({rvcResult.rvc_ms}ms)
                      </span>
                      <a href={rvcResult.audio_url} target="_blank" rel="noreferrer" className="text-emerald-300 hover:underline">
                        Download WAV
                      </a>
                    </div>
                    {rvcResult.note && (
                      <p className="text-[11px] text-amber-300">
                        Running in pitch preview fallback — install the GPU voice conversion package and upload a .pth voice model for full conversion.
                      </p>
                    )}
                    <audio controls src={rvcResult.audio_url} className="w-full h-8" />
                  </div>
                )}
              </div>
              </div>
            </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
