/**
 * WebSocket client for Voice & Dub Forge Python ai-engine (`/ws/process`).
 * Base URL is configurable via VITE_WS_URL (or NEXT_PUBLIC_WS_URL when defined)
 * so local dev (`ws://127.0.0.1:8000`) and production (`wss://...`) switch cleanly.
 */

export type AiEngineStage =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'transcribing'
  | 'separating'
  | 'intent'
  | 'cloning'
  | 'lipsync'
  | 'exporting'
  | 'done'
  | 'error';

export type WsConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface AiEngineProgressEvent {
  job_id?: string;
  stage: AiEngineStage;
  progress: number;
  message: string;
  audio_url?: string;
  transcription?: string;
  intent?: string;
  voice_id?: string;
}

export interface WsJobRequest {
  job_id?: string;
  audio_path?: string;
  voice_id?: string;
  model?: string;
  language?: string;
  bgm_path?: string;
  bgm_volume?: number;
  api_key?: string;
}

function readEnvValue(viteValue: unknown, envName: string): string {
  if (typeof viteValue === 'string' && viteValue.trim()) {
    return viteValue.trim();
  }
  try {
    if (typeof process !== 'undefined' && process.env) {
      const val = process.env[envName];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  } catch {
    // Ignore in browser runtimes without process
  }
  return '';
}

function stripTrailingSlashes(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getRawConfiguredWsUrl(): string {
  const viteWs =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_WS_URL
      : undefined;
  const nextWs =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, unknown>).NEXT_PUBLIC_WS_URL
      : undefined;
  return stripTrailingSlashes(
    readEnvValue(viteWs, 'VITE_WS_URL') || readEnvValue(nextWs, 'NEXT_PUBLIC_WS_URL'),
  );
}

function getRawConfiguredApiUrl(): string {
  const viteApi =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_API_URL
      : undefined;
  const nextApi =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, unknown>).NEXT_PUBLIC_API_URL
      : undefined;
  return stripTrailingSlashes(
    readEnvValue(viteApi, 'VITE_API_URL') || readEnvValue(nextApi, 'NEXT_PUBLIC_API_URL'),
  );
}

export function hasConfiguredAiEngineUrl(): boolean {
  return Boolean(getRawConfiguredApiUrl() || getRawConfiguredWsUrl());
}

export function getAiEngineWsBaseUrl(): string {
  const rawWs = getRawConfiguredWsUrl();
  if (rawWs) {
    if (rawWs.startsWith('https://')) return rawWs.replace(/^https:\/\//, 'wss://');
    if (rawWs.startsWith('http://')) return rawWs.replace(/^http:\/\//, 'ws://');
    return rawWs;
  }
  const rawApi = getRawConfiguredApiUrl();
  if (rawApi) {
    if (rawApi.startsWith('https://')) return rawApi.replace(/^https:\/\//, 'wss://');
    if (rawApi.startsWith('http://')) return rawApi.replace(/^http:\/\//, 'ws://');
    return rawApi;
  }
  return 'ws://127.0.0.1:8000';
}

export function getAiEngineWsUrl(path = '/ws/process'): string {
  const base = getAiEngineWsBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (base.endsWith(normalizedPath)) {
    return base;
  }
  return `${base}${normalizedPath}`;
}

export function getAiEngineHttpBaseUrl(): string {
  const explicit = getRawConfiguredApiUrl();
  if (explicit) {
    if (explicit.startsWith('wss://')) return explicit.replace(/^wss:\/\//, 'https://');
    if (explicit.startsWith('ws://')) return explicit.replace(/^ws:\/\//, 'http://');
    return explicit;
  }
  const rawWs = getRawConfiguredWsUrl();
  if (rawWs) {
    if (rawWs.startsWith('wss://')) return rawWs.replace(/^wss:\/\//, 'https://');
    if (rawWs.startsWith('ws://')) return rawWs.replace(/^ws:\/\//, 'http://');
    return rawWs;
  }
  return 'http://127.0.0.1:8000';
}

export interface AiEngineHealthStatus {
  status: string;
  device?: string;
  compute_type?: string;
  target_sample_rate?: number;
  cached_models?: {
    whisper?: {cached?: boolean; model?: string};
    demucs?: {cached?: boolean; model?: string};
  };
  xtts_v2?: {
    installed?: boolean;
    loaded?: boolean;
    device?: string;
    active_backend?: string;
    fallback_active?: boolean;
  };
  rvc?: {
    rvc_python_installed?: boolean;
    cli_configured?: boolean;
    models_count?: number;
    active_backend?: string;
    fallback_active?: boolean;
  };
}

export async function fetchAiEngineHealth(timeoutMs = 5000): Promise<AiEngineHealthStatus | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${getAiEngineHttpBaseUrl()}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as AiEngineHealthStatus;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function processVoiceViaRest(params: {
  file: Blob;
  filename?: string;
  voiceId?: string;
  model?: string;
  jobId?: string;
  language?: string;
}): Promise<{
  audio_url: string;
  transcription: string;
  intent: string;
  voice_id: string;
  job_id?: string;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'sample.wav');
  if (params.voiceId) form.append('voice_id', params.voiceId);
  if (params.model) form.append('model', params.model);
  if (params.jobId) form.append('job_id', params.jobId);
  if (params.language) form.append('language', params.language);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/process-voice`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine REST error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function exportDubViaRest(params: {
  dubAudio: Blob;
  dubFilename?: string;
  video?: Blob;
  videoFilename?: string;
  bgmAudio?: Blob;
  bgmFilename?: string;
  bgmPath?: string;
  bgmVolume?: number;
  dubVolume?: number;
  targetDurationSec?: number;
  segments?: Array<{start: number; end: number; text: string}>;
  autoSubtitles?: boolean;
  language?: string;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  media_type: string;
  output_url: string;
  srt_url: string;
  srt_content: string;
  subtitle_count: number;
  storage_backend: string;
  sample_rate: number;
}> {
  const form = new FormData();
  form.append('dub_audio', params.dubAudio, params.dubFilename || 'dub.wav');
  if (params.video) form.append('video', params.video, params.videoFilename || 'source.mp4');
  if (params.bgmAudio) form.append('bgm_audio', params.bgmAudio, params.bgmFilename || 'bgm.wav');
  if (params.bgmPath) form.append('bgm_path', params.bgmPath);
  if (typeof params.bgmVolume === 'number') form.append('bgm_volume', String(params.bgmVolume));
  if (typeof params.dubVolume === 'number') form.append('dub_volume', String(params.dubVolume));
  if (typeof params.targetDurationSec === 'number' && params.targetDurationSec > 0) {
    form.append('target_duration_sec', String(params.targetDurationSec));
  }
  if (params.segments) form.append('segments_json', JSON.stringify(params.segments));
  if (typeof params.autoSubtitles === 'boolean') form.append('auto_subtitles', String(params.autoSubtitles));
  if (params.language) form.append('language', params.language);
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/export-dub`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine export error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function translateDubViaRest(params: {
  file: Blob;
  filename?: string;
  targetLanguage: string;
  sourceLanguage?: string;
  voiceId?: string;
  model?: string;
  provider?: string;
  apiKey?: string;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  transcription: string;
  source_language: string;
  target_language: string;
  translated_text: string;
  translator_backend: string;
  audio_url?: string;
  tts_backend?: string;
  duration_sec?: number;
  sample_rate?: number;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'chunk.webm');
  form.append('target_language', params.targetLanguage);
  if (params.sourceLanguage) form.append('source_language', params.sourceLanguage);
  if (params.voiceId) form.append('voice_id', params.voiceId);
  if (params.model) form.append('model', params.model);
  if (params.provider) form.append('provider', params.provider);
  if (params.apiKey) form.append('api_key', params.apiKey);
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/translate-dub`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine translate-dub error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function lipSyncViaRest(params: {
  video: Blob;
  videoFilename?: string;
  audio: Blob;
  audioFilename?: string;
  engine?: 'wav2lip' | 'liveportrait' | 'sadtalker';
  upscale?: 'auto' | 'realesrgan' | 'codeformer' | 'none';
  enhanceFace?: boolean;
  resizeFactor?: number;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  video_url: string;
  engine_used: string;
  postprocess_used: string;
  encoder_used?: string;
  device: string;
  storage_backend: string;
  sample_rate: number;
  note?: string;
}> {
  const form = new FormData();
  form.append('video', params.video, params.videoFilename || 'source.mp4');
  form.append('audio', params.audio, params.audioFilename || 'dub.wav');
  if (params.engine) form.append('engine', params.engine);
  if (params.upscale) form.append('upscale', params.upscale);
  if (typeof params.enhanceFace === 'boolean') form.append('enhance_face', String(params.enhanceFace));
  if (typeof params.resizeFactor === 'number') form.append('resize_factor', String(params.resizeFactor));
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/lip-sync`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine lip-sync error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function separateStemsViaRest(params: {
  file: Blob;
  filename?: string;
  denoise?: boolean;
  multiStem?: boolean;
  jobId?: string;
}): Promise<{
  status: string;
  stem_id: string;
  vocals_url: string;
  no_vocals_url: string;
  drums_url?: string;
  bass_url?: string;
  other_url?: string;
  denoised_url?: string;
  denoise_backend?: string;
  sample_rate: number;
  timings_ms?: Record<string, number>;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'audio.wav');
  form.append('denoise', String(params.denoise ?? true));
  form.append('multi_stem', String(params.multiStem ?? true));
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/separate`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine stem separation error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function denoiseAudioViaRest(params: {
  file: Blob;
  filename?: string;
  mode?: 'auto' | 'deepfilternet' | 'voicefixer' | 'ffmpeg';
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  audio_url: string;
  backend_used: string;
  denoise_ms: number;
  storage_backend: string;
  sample_rate: number;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'noisy.wav');
  form.append('mode', params.mode || 'auto');
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/denoise`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine denoise error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function generateMusicViaRest(params: {
  prompt: string;
  durationSec?: number;
  backend?: 'auto' | 'musicgen' | 'synth';
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  audio_url: string;
  prompt: string;
  backend_used: string;
  duration_sec: number;
  sample_rate: number;
  music_ms: number;
  note?: string;
}> {
  const form = new FormData();
  form.append('prompt', params.prompt);
  form.append('duration_sec', String(params.durationSec ?? 10));
  form.append('backend', params.backend || 'auto');
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/generate-music`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine music generation error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function replaceAudioViaRest(params: {
  file: Blob;
  filename?: string;
  musicPrompt?: string;
  replacementText?: string;
  voiceId?: string;
  denoiseVocals?: boolean;
  bgmVolume?: number;
  musicDurationSec?: number;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  output_url: string;
  media_type: string;
  stems: Record<string, string>;
  denoise_backend: string;
  music_backend?: string | null;
  tts_backend?: string | null;
  storage_backend: string;
  sample_rate: number;
  timings_ms?: Record<string, number>;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'media.wav');
  if (params.musicPrompt) form.append('music_prompt', params.musicPrompt);
  if (params.replacementText) form.append('replacement_text', params.replacementText);
  if (params.voiceId) form.append('voice_id', params.voiceId);
  form.append('denoise_vocals', String(params.denoiseVocals ?? true));
  if (typeof params.bgmVolume === 'number') form.append('bgm_volume', String(params.bgmVolume));
  if (typeof params.musicDurationSec === 'number') form.append('music_duration_sec', String(params.musicDurationSec));
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/replace-audio`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine replace-audio error (${res.status}): ${errText}`);
  }
  return res.json();
}

export interface WhisperWordTimestamp {
  word: string;
  start: number;
  end: number;
  probability?: number;
}

export async function transcribeWithWordsViaRest(params: {
  file: Blob;
  filename?: string;
  language?: string;
  jobId?: string;
}): Promise<{
  transcription: string;
  language: string;
  language_probability?: number;
  segments: Array<{start: number; end: number; text: string; words?: WhisperWordTimestamp[]}>;
  words: WhisperWordTimestamp[];
  whisper_ms?: number;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'media.wav');
  if (params.language) form.append('language', params.language);
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/transcribe`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine transcribe error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function detectScenesViaRest(params: {
  file: Blob;
  filename?: string;
  threshold?: number;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  scenes: Array<{start_sec: number; end_sec: number}>;
  cut_timestamps_sec: number[];
  duration_sec: number;
  backend_used: string;
  scene_ms: number;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'video.mp4');
  if (typeof params.threshold === 'number') form.append('threshold', String(params.threshold));
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/detect-scenes`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine scene detection error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function analyzeVideoViaRest(params: {
  file: Blob;
  filename?: string;
  task?: string;
  maxFrames?: number;
  jobId?: string;
}): Promise<{
  status: string;
  job_id: string;
  task: string;
  frames_analyzed: number;
  duration_sec: number;
  captions: Array<{frame_index: number; timestamp_sec: number; caption: string}>;
  backend_used: string;
  vision_ms: number;
  note?: string;
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'video.mp4');
  if (params.task) form.append('task', params.task);
  if (typeof params.maxFrames === 'number') form.append('max_frames', String(params.maxFrames));
  if (params.jobId) form.append('job_id', params.jobId);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/analyze-video`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine video analysis error (${res.status}): ${errText}`);
  }
  return res.json();
}

export interface RvcModelOption {
  model_id: string;
  name: string;
  pth_filename: string;
  has_index: boolean;
  size_mb: number;
}

export async function cloneVoiceProfileViaRest(params: {
  file: Blob;
  filename?: string;
  voiceName: string;
  referenceTranscript?: string;
}): Promise<{
  status: string;
  profile: {
    voice_id: string;
    name: string;
    duration_sec: number;
    sample_rate: number;
  };
}> {
  const form = new FormData();
  form.append('file', params.file, params.filename || 'reference.wav');
  form.append('voice_name', params.voiceName || 'Custom Voice');
  if (params.referenceTranscript) form.append('reference_transcript', params.referenceTranscript);

  const res = await fetch(`${getAiEngineHttpBaseUrl()}/clone-voice`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine clone-voice error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function synthesizeVoiceViaRest(params: {
  text: string;
  voiceId: string;
  model?: 'auto' | 'xtts_v2' | 'gemini' | 'qwen3' | 'local';
  language?: string;
  stylePrompt?: string;
}): Promise<{
  filename: string;
  wav_url: string;
  sample_rate: number;
  duration_sec: number;
  backend_used: string;
  fallback_reason?: string | null;
}> {
  const res = await fetch(`${getAiEngineHttpBaseUrl()}/synthesize`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      text: params.text,
      voice_id: params.voiceId,
      model: params.model || 'xtts_v2',
      language: params.language || 'en',
      style_prompt: params.stylePrompt || '',
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine synthesize error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function listRvcModelsViaRest(): Promise<{
  count: number;
  models: RvcModelOption[];
  status: {
    rvc_python_installed: boolean;
    cli_configured: boolean;
    active_backend: string;
    models_count: number;
  };
}> {
  const res = await fetch(`${getAiEngineHttpBaseUrl()}/rvc/models`);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine RVC list error (${res.status}): ${errText}`);
  }
  return res.json();
}

export const AI_ENGINE_TOKEN_STORAGE_KEY = 'vf_ai_engine_token';
const MAX_RVC_PTH_MB = 150;
const MAX_RVC_INDEX_MB = 100;
const MAX_RVC_AUDIO_MB = 25;

export function getAiEngineApiToken(override?: string): string {
  if (override && override.trim()) return override.trim();
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const stored = window.sessionStorage.getItem(AI_ENGINE_TOKEN_STORAGE_KEY);
      if (stored && stored.trim()) return stored.trim();
    } catch {
      // Ignore storage access restrictions
    }
  }
  const viteToken =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_AI_ENGINE_TOKEN
      : undefined;
  return readEnvValue(viteToken, 'VITE_AI_ENGINE_TOKEN');
}

export function saveAiEngineApiToken(token: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const clean = token.trim();
    if (clean) window.sessionStorage.setItem(AI_ENGINE_TOKEN_STORAGE_KEY, clean);
    else window.sessionStorage.removeItem(AI_ENGINE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage access restrictions
  }
}

export async function uploadRvcModelViaRest(params: {
  pthFile: Blob;
  pthFilename?: string;
  indexFile?: Blob | null;
  indexFilename?: string;
  modelName: string;
  apiToken?: string;
}): Promise<{
  status: string;
  model: RvcModelOption;
}> {
  if (params.pthFile.size > MAX_RVC_PTH_MB * 1024 * 1024) {
    throw new Error(`RVC .pth model exceeds the ${MAX_RVC_PTH_MB} MB upload limit.`);
  }
  if (params.indexFile && params.indexFile.size > MAX_RVC_INDEX_MB * 1024 * 1024) {
    throw new Error(`RVC .index file exceeds the ${MAX_RVC_INDEX_MB} MB upload limit.`);
  }
  const form = new FormData();
  form.append('pth_file', params.pthFile, params.pthFilename || 'voice.pth');
  if (params.indexFile) {
    form.append('index_file', params.indexFile, params.indexFilename || 'added.index');
  }
  form.append('model_name', params.modelName || 'Custom RVC Voice');

  const token = getAiEngineApiToken(params.apiToken);
  const headers: Record<string, string> = token ? {'X-API-Key': token} : {};
  const res = await fetch(`${getAiEngineHttpBaseUrl()}/rvc/upload-model`, {
    method: 'POST',
    headers,
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine RVC upload error (${res.status}): ${errText}`);
  }
  return res.json();
}

export async function convertVoiceRvcViaRest(params: {
  file: Blob;
  filename?: string;
  modelId?: string;
  pitchShift?: number;
  f0Method?: 'rmvpe' | 'crepe' | 'harvest' | 'pm';
  indexRate?: number;
  protect?: number;
  jobId?: string;
  apiToken?: string;
}): Promise<{
  status: string;
  job_id: string;
  audio_url: string;
  backend_used: string;
  model_id?: string | null;
  pitch_shift: number;
  f0_method: string;
  rvc_ms: number;
  storage_backend: string;
  sample_rate: number;
  note?: string | null;
}> {
  if (params.file.size > MAX_RVC_AUDIO_MB * 1024 * 1024) {
    throw new Error(`Audio/video file exceeds the ${MAX_RVC_AUDIO_MB} MB upload limit.`);
  }
  const form = new FormData();
  form.append('file', params.file, params.filename || 'source.wav');
  if (params.modelId) form.append('model_id', params.modelId);
  form.append('pitch_shift', String(params.pitchShift ?? 0));
  form.append('f0_method', params.f0Method || 'rmvpe');
  form.append('index_rate', String(params.indexRate ?? 0.65));
  form.append('protect', String(params.protect ?? 0.33));
  if (params.jobId) form.append('job_id', params.jobId);

  const token = getAiEngineApiToken(params.apiToken);
  const headers: Record<string, string> = token ? {'X-API-Key': token} : {};
  const res = await fetch(`${getAiEngineHttpBaseUrl()}/convert-voice`, {
    method: 'POST',
    headers,
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI Engine RVC convert error (${res.status}): ${errText}`);
  }
  return res.json();
}

export interface LiveDubChunkResult {
  type: 'configured' | 'chunk_result' | 'error';
  transcription?: string;
  translated_text?: string;
  source_language?: string;
  target_language?: string;
  translator_backend?: string;
  message?: string;
}

/**
 * Captures live mic audio in 2-5s MediaRecorder chunks (default 3000ms) and streams
 * them over WS /ws/live-dub for real-time Whisper transcription & LLM translation.
 */
export class LiveAudioChunkStreamer {
  private ws: WebSocket | null = null;
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;

  public async start(options: {
    targetLanguage: string;
    sourceLanguage?: string;
    apiKey?: string;
    chunkIntervalMs?: number;
    onResult: (result: LiveDubChunkResult) => void;
    onError?: (err: string) => void;
  }): Promise<void> {
    const intervalMs = Math.max(2000, Math.min(5000, options.chunkIntervalMs ?? 3000));
    this.stream = await navigator.mediaDevices.getUserMedia({audio: true});
    const ws = new WebSocket(getAiEngineWsUrl('/ws/live-dub'));
    this.ws = ws;

    ws.onmessage = (event) => {
      try {
        options.onResult(JSON.parse(String(event.data)) as LiveDubChunkResult);
      } catch {
        // Ignore non-JSON frames
      }
    };
    ws.onerror = () => options.onError?.('Live dubbing WebSocket connection error.');

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          target_language: options.targetLanguage,
          source_language: options.sourceLanguage || '',
          api_key: options.apiKey || '',
          suffix: '.webm',
        }),
      );
      if (!this.stream) return;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      const recorder = mimeType ? new MediaRecorder(this.stream, {mimeType}) : new MediaRecorder(this.stream);
      this.recorder = recorder;
      recorder.ondataavailable = async (ev) => {
        if (ev.data && ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          const buf = await ev.data.arrayBuffer();
          ws.send(buf);
        }
      };
      recorder.start(intervalMs);
    };
  }

  public stop(): void {
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.recorder = null;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Live dub stopped');
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
  }
}

export interface AiEngineWsCallbacks {
  onProgress: (event: AiEngineProgressEvent) => void;
  onConnectionChange?: (state: WsConnectionState) => void;
  maxReconnectAttempts?: number;
  reconnectBaseDelayMs?: number;
}

export class AiEngineWebSocketClient {
  private ws: WebSocket | null = null;
  private callbacks: AiEngineWsCallbacks;
  private pendingPayload: WsJobRequest | null = null;
  private activeJobId: string | null = null;
  private intentionallyClosed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxReconnectAttempts: number;
  private readonly reconnectBaseDelayMs: number;

  constructor(callbacks: AiEngineWsCallbacks) {
    this.callbacks = callbacks;
    this.maxReconnectAttempts = callbacks.maxReconnectAttempts ?? 5;
    this.reconnectBaseDelayMs = callbacks.reconnectBaseDelayMs ?? 800;
  }

  public connect(initialPayload?: WsJobRequest): void {
    this.intentionallyClosed = false;
    this.clearReconnectTimer();

    if (initialPayload) {
      this.pendingPayload = initialPayload;
      if (initialPayload.job_id) {
        this.activeJobId = initialPayload.job_id;
      }
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.ws.readyState === WebSocket.OPEN && this.pendingPayload) {
        this.sendPayload(this.pendingPayload);
        this.pendingPayload = null;
      }
      return;
    }

    this.callbacks.onConnectionChange?.(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(getAiEngineWsUrl('/ws/process'));
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.callbacks.onConnectionChange?.('connected');
        if (this.pendingPayload) {
          this.sendPayload(this.pendingPayload);
          this.pendingPayload = null;
        } else if (this.activeJobId) {
          this.sendPayload({job_id: this.activeJobId});
        }
      };

      ws.onmessage = (msgEvent) => {
        try {
          const parsed = JSON.parse(String(msgEvent.data)) as Partial<AiEngineProgressEvent>;
          const event: AiEngineProgressEvent = {
            job_id: parsed.job_id,
            stage: (parsed.stage as AiEngineStage) || 'idle',
            progress: typeof parsed.progress === 'number' ? Math.max(0, Math.min(100, parsed.progress)) : 0,
            message: parsed.message || '',
            audio_url: parsed.audio_url,
            transcription: parsed.transcription,
            intent: parsed.intent,
            voice_id: parsed.voice_id,
          };
          if (event.job_id) {
            this.activeJobId = event.job_id;
          }
          if (event.stage === 'done' || event.stage === 'error') {
            this.activeJobId = null;
          }
          this.callbacks.onProgress(event);
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect cleanly
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.intentionallyClosed) {
          this.callbacks.onConnectionChange?.('disconnected');
          return;
        }
        if (this.activeJobId && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.scheduleReconnect();
        } else {
          this.callbacks.onConnectionChange?.('disconnected');
        }
      };
    } catch {
      if (!this.intentionallyClosed && this.activeJobId && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      } else {
        this.callbacks.onConnectionChange?.('disconnected');
      }
    }
  }

  public sendPayload(payload: WsJobRequest): void {
    if (payload.job_id) {
      this.activeJobId = payload.job_id;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.pendingPayload = payload;
      this.connect(payload);
    }
  }

  public close(): void {
    this.intentionallyClosed = true;
    this.activeJobId = null;
    this.pendingPayload = null;
    this.clearReconnectTimer();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client closed');
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.callbacks.onConnectionChange?.('disconnected');
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const delay = Math.min(8000, this.reconnectBaseDelayMs * 2 ** this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.callbacks.onConnectionChange?.('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      if (!this.intentionallyClosed) {
        this.connect();
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
