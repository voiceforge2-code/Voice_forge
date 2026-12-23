import {GoogleGenAI, Type} from '@google/genai';
import type {
  AcousticDiagnosticSummary,
  ScriptCueLine,
  VoiceAnalysisReport,
  VocalBreakFinding,
} from '../data/voiceCatalog';
import {
  bytesToBase64,
  clampAnalysisReport,
  compareVocalTakesDiagnostics,
  encodeWavFromChannels,
  ensureWavAudioBase64,
  getLanguageWpmRange,
  type FxChainSettings,
  type LipActivityWindow,
  type VocalAcousticDiagnostics,
} from '../utils/audioAnalysis';
import {
  getStoredAiStudioConfig,
  getStoredByokKey,
  loadUiLanguagePreference,
  resolveByokApiKey,
} from '../utils/gateAndStorage';
import {LocalizedError, tKey} from '../utils/i18n';
import {validateAndNormalizeDrillLines} from '../utils/scriptBuilder';
import {isAudioCapableModel, type AiProviderId} from '../config/aiProviders';
import {
  callNonGeminiProviderText,
  callOpenAiTtsSpeech,
  formatProviderError,
  getActiveAiDescriptor,
  getSecondaryGeminiSlot,
  testNonGeminiConnection,
  type ProviderTestResult,
} from './aiProviderEngine';
import {
  DEFAULT_FALLBACK_TEXT_MODEL,
  clearModelDiscoveryCache,
  discoverModelsForKey,
  getMultimodalModelCandidates,
  getTextModelCandidates,
  getTtsModelCandidates,
  isGemini4SeriesModel,
  isModelFallbackError,
  resolveModelsFromDiscovered,
  resolveTextModel,
  resolveTtsCandidatesFromDiscovered,
  type DiscoveredGeminiModel,
  type GeminiModelTask,
  type TtsModelCandidate,
} from '../config/geminiModels';

export const PRIMARY_TEXT_MODEL = resolveTextModel();
export const FALLBACK_TEXT_MODEL = DEFAULT_FALLBACK_TEXT_MODEL;
const ALLOWED_TTS_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

export type TtsCandidate = TtsModelCandidate;
export const TTS_MODEL_CANDIDATES: TtsCandidate[] = getTtsModelCandidates();

export const shouldFallbackToHydrogen = isModelFallbackError;
export {clearModelDiscoveryCache};

const SCRIPT_LINES_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: {type: Type.STRING},
      speaker: {type: Type.STRING},
      text: {type: Type.STRING},
      emotionCue: {type: Type.STRING},
      startSec: {type: Type.NUMBER},
      endSec: {type: Type.NUMBER},
    },
    required: ['id', 'speaker', 'text', 'emotionCue', 'startSec', 'endSec'],
  },
};

const METRICS_OBJECT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    wpm: {type: Type.NUMBER},
    pitchStability: {type: Type.NUMBER},
    vocalDynamics: {type: Type.NUMBER},
    clarity: {type: Type.NUMBER},
    emotionMatch: {type: Type.NUMBER},
  },
  required: ['wpm', 'pitchStability', 'vocalDynamics', 'clarity', 'emotionMatch'],
};

export class MissingByokKeyError extends Error {
  constructor(
    message = tKey(loadUiLanguagePreference(), 'settings.aiErrors.missingByok'),
  ) {
    super(message);
    this.name = 'MissingByokKeyError';
  }
}

export function isMissingByokKeyError(err: unknown): boolean {
  if (err instanceof MissingByokKeyError) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('byok required') || msg.includes('no byok gemini api key');
}

export function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    msg.includes('invalid api key') ||
    msg.includes('byok required') ||
    msg.includes('no byok gemini api key')
  ) {
    return false;
  }
  return (
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('econnreset')
  );
}

export function formatReadableError(
  err: unknown,
  fallbackMsg: string,
  uiLanguage: string = loadUiLanguagePreference(),
): string {
  if (err instanceof LocalizedError) {
    return tKey(uiLanguage, err.key, err.vars, err.message);
  }
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw.trim();
  if (!extracted) return fallbackMsg;
  if (extracted.startsWith('{') || extracted.startsWith('[')) {
    try {
      const parsed = JSON.parse(extracted) as {error?: {message?: string}; message?: string};
      if (parsed?.error?.message) extracted = String(parsed.error.message);
      else if (parsed?.message) extracted = String(parsed.message);
    } catch {
      // fall through
    }
  }
  const lower = extracted.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiRejected');
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiPermission');
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiQuota');
  }
  if (
    lower.includes('unknown name') ||
    lower.includes('cannot find field') ||
    lower.includes('speechconfig') ||
    lower.includes('speechmetadata') ||
    lower.includes('response modalities') ||
    lower.includes('multi-modal output')
  ) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiNoAudioOut');
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiNetwork');
  }
  if (
    lower.includes('no longer available') ||
    lower.includes('not_found') ||
    lower.includes('is not found for api version')
  ) {
    return tKey(uiLanguage, 'settings.aiErrors.geminiModelUnavailable');
  }
  return extracted;
}

export function parseModelJson<T>(rawText: string | undefined, contextLabel: string): T {
  const uiLanguage = loadUiLanguagePreference();
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    throw new LocalizedError('settings.aiErrors.geminiEmptyPayload', {context: contextLabel});
  }

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const startIdx = unfenced.indexOf('{');
    const endIdx = unfenced.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      try {
        return JSON.parse(unfenced.slice(startIdx, endIdx + 1)) as T;
      } catch {
        // fall through to readable error
      }
    }
    throw new LocalizedError('settings.aiErrors.geminiUnreadablePayload', {context: contextLabel});
  }
}

let cachedSharedProxyAvailable: boolean | null = null;

export function resetSharedProxyCache(): void {
  cachedSharedProxyAvailable = null;
}

export function buildStrictSingleLanguageDirective(language: string, fieldList: string): string {
  const target = (language || 'English').trim() || 'English';
  const lower = target.toLowerCase();
  if (lower.includes('hinglish')) {
    return `STRICT OUTPUT LANGUAGE RULE (Hinglish): Write EVERY value of ${fieldList} in natural conversational Indian Hinglish (Latin script Romanized Hindi-English code-mixing). Do NOT use Devanagari or stiff machine phrasing.`;
  }
  if (lower === 'english') {
    return `STRICT OUTPUT LANGUAGE RULE (English): Write EVERY value of ${fieldList} cleanly in natural idiomatic English.`;
  }
  return `STRICT OUTPUT LANGUAGE RULE (${target}): Write EVERY value of ${fieldList} 100% exclusively in ${target}. Do NOT mix English words, English titles, parenthetical English translations, or words from any other language anywhere in these fields (except numeric units like Hz, dB, ms, s, WPM).`;
}

export function buildLanguageVoiceGuidance(language: string): string {
  const lower = (language || 'English').trim().toLowerCase();
  if (lower.includes('hinglish')) {
    return 'Hinglish Style Rule: Write natural conversational Indian Romanized Hindi-English code-mixed dialogue as real voice actors speak in Mumbai/Delhi studios (e.g., "Arey yaar, scene abhi khatam nahi hua — hold your breath and deliver the punch!"), using Roman script ONLY (do NOT use Devanagari or stiff textbook translation).';
  }
  if (lower.includes('hindi')) {
    return 'Hindi Style Rule: Write natural, dramatic spoken Hindi in Devanagari script with authentic emotional cadence and theatrical rhythm (avoid stiff literal translation or English mixing).';
  }
  return `Language Rule: Write natural idiomatic spoken ${language || 'English'} suitable for voice-acting performance with crisp breath pauses, using ${language || 'English'} exclusively.`;
}

async function isSharedProxyAvailable(): Promise<boolean> {
  // Strict BYOK-only mode: never fall back to any shared developer/server API key.
  cachedSharedProxyAvailable = false;
  return false;
}

type GenerateParams = Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'> & {
  preferredModel?: string;
  task?: Exclude<GeminiModelTask, 'tts'>;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withAutoRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 650,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastErr = err;
      if (attempt === maxRetries || !isTransientError(err)) {
        throw err;
      }
      await sleep(baseDelayMs * Math.pow(2, attempt));
    }
  }
  throw lastErr;
}

async function callViaSharedProxy(model: string, params: GenerateParams): Promise<{
  text?: string;
  candidates?: Array<{content?: {parts?: Array<{inlineData?: {data?: string; mimeType?: string}}>}}>;
}> {
  const res = await fetch('/api/gemini/generate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      model,
      contents: params.contents,
      config: params.config,
    }),
  });
  const payload = (await res.json()) as {
    error?: string;
    text?: string;
    candidates?: Array<{content?: {parts?: Array<{inlineData?: {data?: string; mimeType?: string}}>}}>;
  };
  if (!res.ok) {
    throw new Error(payload?.error || `Shared Gemini proxy failed (${res.status})`);
  }
  return payload;
}

async function fetchAvailableModelsFromAi(ai: GoogleGenAI): Promise<DiscoveredGeminiModel[]> {
  const discovered: DiscoveredGeminiModel[] = [];
  const pager = await withTimeout(
    ai.models.list({config: {pageSize: 100}}),
    7000,
    'Model discovery timed out.',
  );
  const firstPage = pager.page || [];
  for (const item of firstPage) {
    if (!item?.name) continue;
    const raw = item as {
      name: string;
      supportedActions?: string[];
      supportedGenerationMethods?: string[];
      displayName?: string;
    };
    discovered.push({
      id: raw.name,
      supportedActions: raw.supportedActions || raw.supportedGenerationMethods || [],
      displayName: raw.displayName,
    });
  }
  return discovered;
}

async function resolveDiscoveredModelsSafely(
  target: {mode: 'byok'; ai: GoogleGenAI; apiKey: string} | {mode: 'proxy'},
  forceRefresh = false,
): Promise<DiscoveredGeminiModel[]> {
  if (target.mode !== 'byok') return [];
  try {
    return await discoverModelsForKey(
      target.apiKey,
      () => fetchAvailableModelsFromAi(target.ai),
      {forceRefresh},
    );
  } catch {
    // Restricted key or transient list failure: gracefully fall back to ordered candidate list
    return [];
  }
}

function buildGoogleGenAiClient(apiKey: string, explicitBaseUrl?: string): GoogleGenAI {
  const storedGemBase = getStoredAiStudioConfig().providers.gemini?.baseUrl || '';
  const rawBase = (explicitBaseUrl ?? storedGemBase).trim().replace(/\/+$/, '');
  const normalizedRoot = rawBase.replace(/\/v1beta$/i, '').replace(/\/v1$/i, '');
  const isDefaultGoogle =
    !normalizedRoot || normalizedRoot === 'https://generativelanguage.googleapis.com';

  if (isDefaultGoogle) {
    return new GoogleGenAI({apiKey, apiVersion: 'v1beta'});
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {baseUrl: normalizedRoot},
  });
}

async function resolveClientOrProxy(
  explicitApiKey?: string,
  explicitBaseUrl?: string,
): Promise<
  | {mode: 'byok'; ai: GoogleGenAI; apiKey: string}
  | {mode: 'proxy'}
> {
  const apiKey = resolveByokApiKey(explicitApiKey, getStoredByokKey());
  if (apiKey) {
    return {
      mode: 'byok',
      ai: buildGoogleGenAiClient(apiKey, explicitBaseUrl),
      apiKey,
    };
  }
  if (await isSharedProxyAvailable()) {
    return {mode: 'proxy'};
  }
  throw new MissingByokKeyError();
}

function sanitizeConfigForModel(
  model: string,
  config: GenerateParams['config'],
): GenerateParams['config'] {
  if (!config || !isGemini4SeriesModel(model)) {
    return config;
  }
  const cloned = {...config} as Record<string, unknown>;
  delete cloned.temperature;
  delete cloned.topP;
  delete cloned.topK;
  delete cloned.candidateCount;
  return cloned as GenerateParams['config'];
}

async function generateWithFallback(
  params: GenerateParams,
  explicitApiKey?: string,
) {
  const target = await resolveClientOrProxy(explicitApiKey);
  const task: Exclude<GeminiModelTask, 'tts'> = params.task || 'text';
  const discovered = await resolveDiscoveredModelsSafely(target);
  const candidates =
    discovered.length > 0
      ? resolveModelsFromDiscovered(discovered, task, params.preferredModel)
      : task === 'multimodal'
        ? getMultimodalModelCandidates(params.preferredModel)
        : getTextModelCandidates(params.preferredModel);
  const {preferredModel: _ignoredModel, task: _ignoredTask, ...rest} = params;

  return withAutoRetry(async () => {
    let lastError: unknown;
    for (let i = 0; i < candidates.length; i++) {
      const candidateModel = candidates[i];
      const payload = {
        ...rest,
        config: sanitizeConfigForModel(candidateModel, rest.config),
      };
      try {
        if (target.mode === 'proxy') {
          const response = await callViaSharedProxy(candidateModel, payload);
          return {response, modelUsed: candidateModel};
        }
        const response = await target.ai.models.generateContent({
          model: candidateModel,
          ...payload,
        });
        return {response, modelUsed: candidateModel};
      } catch (err) {
        lastError = err;
        const hasMore = i < candidates.length - 1;
        if (!hasMore || !isModelFallbackError(err)) {
          throw err;
        }
      }
    }
    throw lastError;
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Downsamples an AudioBuffer cleanly to 16 kHz Mono 16-bit WAV Base64 (capped at maxSec)
 * so video/audio cue detection stays compact and WebView-safe.
 */
export function extractMonoWavBase64FromVideo(
  sourceBuffer: AudioBuffer,
  maxSec = 45,
): {audioBase64: string; mimeType: string; analyzedDurationSec: number} {
  const targetRate = 16000;
  const srcRate = sourceBuffer.sampleRate || 44100;
  const srcChannels = sourceBuffer.numberOfChannels;
  const maxSrcSamples = Math.min(sourceBuffer.length, Math.floor(srcRate * maxSec));
  const analyzedDurationSec = Number((maxSrcSamples / srcRate).toFixed(1));
  const outLen = Math.max(1, Math.floor((maxSrcSamples / srcRate) * targetRate));
  const monoOut = new Float32Array(outLen);

  const chData: Float32Array[] = [];
  for (let ch = 0; ch < srcChannels; ch++) {
    chData.push(sourceBuffer.getChannelData(ch));
  }

  const ratio = srcRate / targetRate;
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(maxSrcSamples - 1, Math.floor(i * ratio));
    let sum = 0;
    for (let ch = 0; ch < srcChannels; ch++) {
      sum += chData[ch][idx] || 0;
    }
    monoOut[i] = sum / Math.max(1, srcChannels);
  }

  const wavBytes = encodeWavFromChannels([monoOut], targetRate);
  return {
    audioBase64: bytesToBase64(wavBytes),
    mimeType: 'audio/wav',
    analyzedDurationSec,
  };
}

export interface TestConnectionResult {
  ok: true;
  provider?: AiProviderId;
  model: string;
  latencyMs: number;
  reply: string;
  supportsAudioInput?: boolean;
  supportsNativeTts?: boolean;
}

export async function testGeminiConnection(
  explicitApiKey?: string,
  preferredModel?: string,
  explicitBaseUrl?: string,
): Promise<TestConnectionResult> {
  const startedAt = Date.now();
  try {
    const target = await resolveClientOrProxy(explicitApiKey, explicitBaseUrl);
    if (target.mode === 'byok') {
      clearModelDiscoveryCache(target.apiKey);
      const discovered = await discoverModelsForKey(
        target.apiKey,
        () => fetchAvailableModelsFromAi(target.ai),
        {forceRefresh: true},
      );
      if (discovered.length > 0) {
        const resolvedBest = resolveModelsFromDiscovered(discovered, 'text', preferredModel)[0];
        return {
          ok: true,
          provider: 'gemini',
          model: resolvedBest,
          latencyMs: Date.now() - startedAt,
          reply: 'READY',
          supportsAudioInput: true,
          supportsNativeTts: true,
        };
      }
    }

    const {response, modelUsed} = await withTimeout(
      generateWithFallback(
        {
          task: 'text',
          preferredModel,
          contents: 'Respond with the single word: READY',
          config: {
            temperature: 0.1,
          },
        },
        explicitApiKey,
      ),
      15000,
      'Gemini API request timed out after 15 seconds.',
    );

    return {
      ok: true,
      provider: 'gemini',
      model: modelUsed,
      latencyMs: Date.now() - startedAt,
      reply: (response.text || 'READY').trim(),
      supportsAudioInput: true,
      supportsNativeTts: true,
    };
  } catch (err) {
    throw new Error(formatReadableError(err, 'API connection failed'));
  }
}

export async function testAiProviderConnection(params: {
  provider: AiProviderId;
  apiKey: string;
  modelId?: string;
  baseUrl?: string;
}): Promise<ProviderTestResult> {
  if (params.provider === 'gemini') {
    const gem = await testGeminiConnection(params.apiKey, params.modelId, params.baseUrl);
    return {
      ok: true,
      provider: 'gemini',
      model: gem.model,
      latencyMs: gem.latencyMs,
      reply: gem.reply,
      supportsAudioInput: true,
      supportsNativeTts: true,
    };
  }
  try {
    return await testNonGeminiConnection({
      provider: params.provider,
      apiKey: params.apiKey,
      modelId: params.modelId,
      baseUrl: params.baseUrl,
    });
  } catch (err) {
    throw new Error(formatProviderError(params.provider, err, 'API connection failed'));
  }
}

function getActiveModelPreferenceForGemini(): string | undefined {
  const full = getStoredAiStudioConfig();
  return full.providers.gemini?.modelId?.trim() || undefined;
}

export interface GenerateDrillParams {
  language: string;
  genre: string;
  durationSec: 15 | 30;
  customPrompt?: string;
  mimicTarget?: string;
}

export interface GeneratedDrillResponse {
  title: string;
  sceneSummary: string;
  directorBrief: string;
  targetPitchHz: number;
  targetWpm: number;
  lines: ScriptCueLine[];
  modelUsed: string;
  language: string;
  genre: string;
  durationSec: number;
}

export async function generateAiDrill(
  params: GenerateDrillParams,
): Promise<GeneratedDrillResponse> {
  const targetLanguage = params.language || 'English';
  const targetGenre = params.genre || 'Deep Bass / Movie Trailer Voice';
  const targetDuration = params.durationSec === 15 ? 15 : 30;
  const wpmCal = getLanguageWpmRange(targetLanguage);
  const active = getActiveAiDescriptor();

  const promptBody = `Create a studio voice-acting & dubbing practice script in ${targetLanguage}.
Genre / Vocal Style: ${targetGenre}
${params.mimicTarget ? `Character / Archetype Reference: ${params.mimicTarget}` : ''}
${params.customPrompt ? `Custom User Scene Prompt: ${params.customPrompt}` : 'Mode: Surprise random cinematic or character drill.'}
Total target duration: ${targetDuration} seconds.
Language WPM baseline: ${wpmCal.min}–${wpmCal.max} WPM.
${buildLanguageVoiceGuidance(targetLanguage)}
${buildStrictSingleLanguageDirective(targetLanguage, 'title, sceneSummary, directorBrief, lines[].speaker, lines[].text, and lines[].emotionCue')}

Produce 3 to 5 timed dialogue/narration lines that fit within ${targetDuration} seconds total, written naturally in ${targetLanguage} with clear acting emotion cues. Provide specific targetPitchHz (between 75 and 360) and targetWpm (between ${wpmCal.min} and ${wpmCal.max}).
Return strictly valid JSON with keys: title, sceneSummary, directorBrief, targetPitchHz, targetWpm, lines (array of {id, speaker, text, emotionCue, startSec, endSec}).`;

  const finalizeDrill = (rawText: string | undefined, modelUsed: string, emptyErr: string): GeneratedDrillResponse => {
    const parsed = parseModelJson<Omit<GeneratedDrillResponse, 'modelUsed' | 'language' | 'genre' | 'durationSec'>>(
      rawText,
      'AI drill script',
    );
    const clampedPitch = Math.max(75, Math.min(360, Math.round(Number(parsed.targetPitchHz) || 135)));
    const clampedWpm = Math.max(70, Math.min(210, Math.round(Number(parsed.targetWpm) || wpmCal.ideal)));
    const lines = validateAndNormalizeDrillLines(parsed.lines, targetDuration, clampedWpm);
    if (lines.length === 0) throw new Error(emptyErr);
    return {
      title: parsed.title || `${targetGenre} Practice`,
      sceneSummary: parsed.sceneSummary || `Timed ${targetLanguage} voice-over practice scene.`,
      directorBrief: parsed.directorBrief || 'Focus on breath support and emotional clarity.',
      targetPitchHz: clampedPitch,
      targetWpm: clampedWpm,
      lines,
      modelUsed,
      language: targetLanguage,
      genre: targetGenre,
      durationSec: targetDuration,
    };
  };

  if (active.provider !== 'gemini' && active.hasKey) {
    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        systemInstruction:
          'You are an Emmy-winning voice acting & ADR dubbing director. Output ONLY valid JSON with no markdown commentary.',
        prompt: promptBody,
        temperature: 0.4,
        expectJson: true,
      });
      return finalizeDrill(
        res.text,
        `${active.meta.shortName} · ${res.modelUsed}`,
        `${active.meta.shortName} generated an empty script. Please retry.`,
      );
    } catch (err) {
      throw new Error(formatProviderError(active.provider, err, 'Failed to generate AI drill'));
    }
  }

  try {
    const {response, modelUsed} = await generateWithFallback({
      task: 'text',
      preferredModel: getActiveModelPreferenceForGemini(),
      contents: promptBody,
      config: {
        temperature: 0.4,
        systemInstruction:
          'You are an Emmy-winning voice acting & ADR dubbing director. Output strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {type: Type.STRING},
            sceneSummary: {type: Type.STRING},
            directorBrief: {type: Type.STRING},
            targetPitchHz: {type: Type.NUMBER},
            targetWpm: {type: Type.NUMBER},
            lines: SCRIPT_LINES_SCHEMA,
          },
          required: ['title', 'sceneSummary', 'directorBrief', 'targetPitchHz', 'targetWpm', 'lines'],
        },
      },
    });
    return finalizeDrill(response.text, modelUsed, 'Gemini generated an empty script. Please tap Retry.');
  } catch (err) {
    throw new Error(formatReadableError(err, 'Failed to generate AI drill'));
  }
}

export interface TranslateScriptParams {
  lines: ScriptCueLine[];
  fromLanguage: string;
  toLanguage: string;
  genreName: string;
  directorBrief?: string;
}

export interface TranslateScriptResult {
  lines: ScriptCueLine[];
  directorBrief: string;
  modelUsed: string;
}

export function buildTranslationPrompt(params: TranslateScriptParams): string {
  const serialized = JSON.stringify(
    params.lines.map((l) => ({
      id: l.id,
      speaker: l.speaker,
      text: l.text,
      emotionCue: l.emotionCue,
      startSec: l.startSec,
      endSec: l.endSec,
    })),
  );
  return `Adapt and translate this voice-over dubbing practice script from ${params.fromLanguage} into natural spoken ${params.toLanguage}.
Genre / Style: ${params.genreName}
Current Director Brief: ${params.directorBrief || 'Maintain natural vocal pacing.'}
${buildLanguageVoiceGuidance(params.toLanguage)}
${buildStrictSingleLanguageDirective(params.toLanguage, 'directorBrief, lines[].speaker, lines[].text, and lines[].emotionCue')}

Rules:
- Keep EVERY line's id, startSec, and endSec timing intact so it still fits the practice cue bar.
- Translate/adapt "text", "speaker" (if a generic role), and "emotionCue" naturally into ${params.toLanguage}, matching conversational cadence and similar syllable timing.
- Also translate/adapt "directorBrief" into concise guidance tailored for ${params.toLanguage}.

Lines JSON:
${serialized}`;
}

export function applyTranslatedLines(
  originalLines: ScriptCueLine[],
  translatedRaw: unknown,
  targetWpm = 135,
): ScriptCueLine[] {
  const validated = validateAndNormalizeDrillLines(translatedRaw, 180, targetWpm);
  if (validated.length === 0) {
    return [];
  }
  return originalLines.map((orig, idx) => {
    const match = validated.find((v) => v.id === orig.id) || validated[idx];
    if (!match) return orig;
    return {
      id: orig.id,
      speaker: match.speaker || orig.speaker,
      text: match.text,
      emotionCue: match.emotionCue || orig.emotionCue,
      startSec: orig.startSec,
      endSec: orig.endSec,
    };
  });
}

export async function translateScriptLines(
  params: TranslateScriptParams,
): Promise<TranslateScriptResult> {
  if (!params.lines || params.lines.length === 0) {
    throw new Error('No script lines available to translate.');
  }
  if (params.fromLanguage.trim().toLowerCase() === params.toLanguage.trim().toLowerCase()) {
    return {
      lines: params.lines,
      directorBrief: params.directorBrief || '',
      modelUsed: resolveTextModel(),
    };
  }

  const active = getActiveAiDescriptor();
  const translationPrompt = `${buildTranslationPrompt(params)}

Return strictly valid JSON with shape:
{"directorBrief": string, "lines": [{"id": string, "speaker": string, "text": string, "emotionCue": string, "startSec": number, "endSec": number}]}`;

  const finalizeTranslation = (rawText: string | undefined, modelUsed: string): TranslateScriptResult => {
    const parsed = parseModelJson<{directorBrief?: string; lines?: unknown}>(rawText, 'script translation');
    const lines = applyTranslatedLines(params.lines, parsed.lines);
    if (lines.length === 0) {
      throw new Error(`Translation to ${params.toLanguage} returned empty lines. Please retry.`);
    }
    return {
      lines,
      directorBrief: parsed.directorBrief?.trim() || params.directorBrief || '',
      modelUsed,
    };
  };

  if (active.provider !== 'gemini' && active.hasKey) {
    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        systemInstruction:
          'You are a localization & dubbing script adapter. Output ONLY valid JSON translating all script lines naturally.',
        prompt: translationPrompt,
        temperature: 0.1,
        expectJson: true,
      });
      return finalizeTranslation(res.text, `${active.meta.shortName} · ${res.modelUsed}`);
    } catch (err) {
      throw new Error(
        formatProviderError(active.provider, err, `Failed to translate script to ${params.toLanguage}`),
      );
    }
  }

  try {
    const {response, modelUsed} = await generateWithFallback({
      task: 'text',
      preferredModel: getActiveModelPreferenceForGemini(),
      contents: buildTranslationPrompt(params),
      config: {
        temperature: 0.1,
        systemInstruction:
          'You are a localization & dubbing script adapter. Output strictly valid JSON translating all script lines naturally.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            directorBrief: {type: Type.STRING},
            lines: SCRIPT_LINES_SCHEMA,
          },
          required: ['directorBrief', 'lines'],
        },
      },
    });
    return finalizeTranslation(response.text, modelUsed);
  } catch (err) {
    throw new Error(formatReadableError(err, `Failed to translate script to ${params.toLanguage}`));
  }
}

export interface DetectCuesParams {
  fileName: string;
  durationSec: number;
  language: string;
  genre: string;
  videoNotes?: string;
  audioBase64?: string;
  audioMimeType?: string;
  detectedLipWindows?: LipActivityWindow[];
  uiLanguage?: string;
}

export interface DetectCuesResponse {
  sceneSummary: string;
  detectedOriginalTranscript?: string;
  lines: ScriptCueLine[];
  modelUsed: string;
}

export async function detectVideoCues(
  params: DetectCuesParams,
): Promise<DetectCuesResponse> {
  const safeDur = Math.max(4, Math.min(1800, Math.round(Number(params.durationSec) || 20)));
  const targetLanguage = params.language || 'English';
  const wpmCal = getLanguageWpmRange(targetLanguage);
  const hasRealAudio = Boolean(params.audioBase64);
  const active = getActiveAiDescriptor();
  const secondaryGemini = getSecondaryGeminiSlot();
  const activeSupportsAudio =
    active.hasKey && isAudioCapableModel(active.provider, active.slot.modelId);

  const lipWindowsSummary =
    params.detectedLipWindows && params.detectedLipWindows.length > 0
      ? `Measured Acoustic Speech/Motion Windows (${params.detectedLipWindows.length}): ${params.detectedLipWindows
          .slice(0, 14)
          .map((w) => `${w.startSec.toFixed(2)}s-${w.endSec.toFixed(2)}s`)
          .join(', ')}`
      : 'No distinct speech/motion burst windows measured automatically.';

  const finalizeCues = (
    rawText: string | undefined,
    modelUsed: string,
    defaultSummary: string,
    summarySuffix = '',
  ): DetectCuesResponse => {
    const parsed = parseModelJson<Omit<DetectCuesResponse, 'modelUsed'>>(rawText, 'ADR cue markers');
    const lines = validateAndNormalizeDrillLines(parsed.lines, safeDur, wpmCal.ideal);
    if (lines.length === 0) {
      throw new Error('Could not build cue markers from this clip. Please retry.');
    }
    return {
      sceneSummary: `${parsed.sceneSummary || defaultSummary}${summarySuffix}`,
      detectedOriginalTranscript: parsed.detectedOriginalTranscript,
      lines,
      modelUsed,
    };
  };

  // Non-Gemini provider without audio capability and without a secondary Gemini key:
  // anchor timing cues cleanly to measured acoustic speech/motion windows without inventing transcripts.
  if (
    active.provider !== 'gemini' &&
    active.hasKey &&
    !activeSupportsAudio &&
    (!hasRealAudio || !secondaryGemini)
  ) {
    const metadataPrompt = `Generate timed dubbing/acting beat markers aligned to an uploaded video clip without fabricating unheard transcripts.
Clip filename: ${params.fileName || 'uploaded_clip.mp4'}
Clip duration: ${safeDur} seconds
Target dubbing practice language: ${targetLanguage}
Target genre/style: ${params.genre || 'Anime & Character Dubbing'}
${lipWindowsSummary}
${params.videoNotes ? `User scene notes: ${params.videoNotes}` : ''}

Rules:
- Anchor startSec and endSec strictly to the measured speech/motion windows above when provided (all within 0 to ${safeDur} seconds).
- Write clear, playable voice-acting cue lines and emotion beats in ${targetLanguage} tailored to ${params.genre || 'Anime & Character Dubbing'}. Do NOT claim you heard spoken words that are not provided.
${buildStrictSingleLanguageDirective(targetLanguage, 'lines[].speaker, lines[].text, and lines[].emotionCue')}
${buildStrictSingleLanguageDirective(params.uiLanguage || targetLanguage, 'sceneSummary')}
Return strictly valid JSON: {"sceneSummary": string, "lines": [{"id": string, "speaker": string, "text": string, "emotionCue": string, "startSec": number, "endSec": number}]}`;

    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        systemInstruction:
          'You are an ADR dubbing supervisor. Output ONLY valid JSON with timed dubbing beat cues grounded in the supplied window timestamps.',
        prompt: metadataPrompt,
        temperature: 0.1,
        expectJson: true,
      });
      return finalizeCues(
        res.text,
        `${active.meta.shortName} · ${res.modelUsed}`,
        `Acoustic window cues for ${params.fileName}`,
        ` (${active.meta.shortName} timing mode — connect Gemini or an audio-capable model for raw video audio listening).`,
      );
    } catch (err) {
      throw new Error(formatProviderError(active.provider, err, 'Failed to detect AI script cues'));
    }
  }

  const promptText = hasRealAudio
    ? `Listen directly to the attached raw audio track extracted from "${params.fileName || 'uploaded_clip'}".
Clip duration: ${safeDur} seconds.
Target dubbing practice language: ${targetLanguage}.
Target genre/style: ${params.genre || 'Anime & Character Dubbing'}.
${lipWindowsSummary}
${params.videoNotes ? `User scene notes: ${params.videoNotes}` : ''}

Task:
1. Analyze the actual acoustic scene, vocal energy, breathing/pauses, emotion, and any speech or non-speech SFX directly from the raw audio (do NOT hallucinate spoken dialogue if the clip is music, ambient, or silent; describe what is actually heard in "detectedOriginalTranscript").
2. Create playable dubbing/narration cue markers in ${targetLanguage} aligned tightly to the real speech/action timestamps in "lines", with startSec and endSec strictly within 0 to ${safeDur} seconds and acting emotion cues matching the scene's energy.
${buildStrictSingleLanguageDirective(targetLanguage, 'lines[].speaker, lines[].text, and lines[].emotionCue')}
${buildStrictSingleLanguageDirective(params.uiLanguage || targetLanguage, 'sceneSummary')}`
    : `Generate timed voice-over practice beat markers for an uploaded media clip.
Clip filename: ${params.fileName || 'uploaded_clip.mp4'}
Clip duration: ${safeDur} seconds
Target dubbing practice language: ${targetLanguage}
Target genre/style: ${params.genre || 'Anime & Character Dubbing'}
${lipWindowsSummary}
${params.videoNotes ? `User scene notes: ${params.videoNotes}` : ''}

Anchor lines to the measured activity windows when available, with startSec and endSec strictly within 0 to ${safeDur} seconds.
${buildStrictSingleLanguageDirective(targetLanguage, 'lines[].speaker, lines[].text, and lines[].emotionCue')}
${buildStrictSingleLanguageDirective(params.uiLanguage || targetLanguage, 'sceneSummary')}`;

  // Non-Gemini audio-capable model (e.g. openai gpt-4o-audio-preview / openrouter google/gemini-*)
  if (active.provider !== 'gemini' && activeSupportsAudio && hasRealAudio) {
    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        audioWavBase64: params.audioBase64,
        systemInstruction:
          'You are an ADR dubbing supervisor. Listen directly to the raw audio track without fabricating transcripts and output strictly valid JSON timed dubbing cues.',
        prompt: `${promptText}\n\nReturn strictly valid JSON: {"sceneSummary": string, "detectedOriginalTranscript": string, "lines": [{"id": string, "speaker": string, "text": string, "emotionCue": string, "startSec": number, "endSec": number}]}`,
        temperature: 0.1,
        expectJson: true,
      });
      return finalizeCues(
        res.text,
        `${active.meta.shortName} · ${res.modelUsed}`,
        `Raw audio scene cues for ${params.fileName}`,
      );
    } catch (err) {
      if (!secondaryGemini) {
        throw new Error(formatProviderError(active.provider, err, 'Failed to detect AI script cues'));
      }
    }
  }

  const contents = hasRealAudio
    ? {
        parts: [
          {inlineData: {mimeType: params.audioMimeType || 'audio/wav', data: params.audioBase64!}},
          {text: promptText},
        ],
      }
    : promptText;

  try {
    const geminiKeyOverride = active.provider !== 'gemini' ? secondaryGemini?.apiKey : undefined;
    const {response, modelUsed} = await generateWithFallback(
      {
        task: hasRealAudio ? 'multimodal' : 'text',
        preferredModel: getActiveModelPreferenceForGemini(),
        contents,
        config: {
          temperature: 0.1,
          systemInstruction:
            'You are an ADR dubbing supervisor. Listen directly to raw audio when provided without inventing unheard words, and output strictly valid JSON timed dubbing cues.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneSummary: {type: Type.STRING},
              detectedOriginalTranscript: {type: Type.STRING},
              lines: SCRIPT_LINES_SCHEMA,
            },
            required: ['sceneSummary', 'lines'],
          },
        },
      },
      geminiKeyOverride,
    );
    return finalizeCues(response.text, modelUsed, `Raw audio scene & lip cues for ${params.fileName}`);
  } catch (err) {
    throw new Error(formatReadableError(err, 'Failed to detect AI script cues'));
  }
}

export interface AnalyzeVoiceParams {
  audioBase64: string;
  mimeType: string;
  audioWavBase64?: string;
  script?: string;
  language: string;
  uiLanguage?: string;
  genre: string;
  mimicTarget?: string;
  telemetrySummary: {
    avgPitchHz: number;
    pitchStability: number;
    peakDb: number;
    durationSec: number;
  };
  acousticDiagnostics?: VocalAcousticDiagnostics;
  previousDiagnostics?: VocalAcousticDiagnostics;
}

function buildAcousticSummaryObject(
  diag?: VocalAcousticDiagnostics,
): AcousticDiagnosticSummary | undefined {
  if (!diag) return undefined;
  return {
    durationSec: diag.durationSec,
    avgPitchHz: diag.avgPitchHz,
    minPitchHz: diag.minPitchHz,
    maxPitchHz: diag.maxPitchHz,
    pitchRangeSemitones: diag.pitchRangeSemitones,
    pitchStability: diag.pitchStability,
    constancyScore: diag.constancyScore,
    avgDb: diag.avgDb,
    peakDb: diag.peakDb,
    dynamicRangeDb: diag.dynamicRangeDb,
    breathSupportScore: diag.breathSupportScore,
    strainIndex: diag.strainIndex,
    chestWarmthRatio: diag.chestWarmthRatio,
    activeSpeechRatio: diag.activeSpeechRatio,
    phraseCount: diag.phraseCount,
    pauseCount: diag.pauseCount,
    endingDropCount: diag.endingDropCount,
    clippingCount: diag.clippingCount,
    micDistanceStatus: diag.micDistanceStatus,
  };
}

function buildAcousticDiagnosticPromptBlock(
  params: AnalyzeVoiceParams,
): string {
  const d = params.acousticDiagnostics;
  const prev = params.previousDiagnostics;
  if (!d) {
    return `Measured Client WebAudio DSP Telemetry:
- Average Pitch: ${params.telemetrySummary?.avgPitchHz ?? 'N/A'} Hz
- Pitch Stability: ${params.telemetrySummary?.pitchStability ?? 'N/A'}%
- Peak Volume: ${params.telemetrySummary?.peakDb ?? 'N/A'} dB
- Clip Duration: ${params.telemetrySummary?.durationSec ?? 'N/A'} sec`;
  }

  const breakLines =
    d.breakEvents.length > 0
      ? d.breakEvents
          .map(
            (b, i) =>
              `  ${i + 1}. [${b.startSec.toFixed(2)}s-${b.endSec.toFixed(2)}s] (${b.type}, severity=${b.severity}${
                b.pitchJumpSt ? `, jump=${b.pitchJumpSt}st` : ''
              }${b.dbDrop ? `, drop=-${b.dbDrop}dB` : ''}): ${b.summary}`,
          )
          .join('\n')
      : '  None detected — clean vocal continuity across the take.';

  let compareBlock = '';
  if (prev) {
    const delta = compareVocalTakesDiagnostics(d, prev, 0);
    compareBlock = `\nTake-to-Take Constancy Comparison vs Previous Take:
- Constancy Delta: ${delta.constancyDelta >= 0 ? `+${delta.constancyDelta}` : delta.constancyDelta}%
- Pitch Stability Delta: ${delta.stabilityDelta >= 0 ? `+${delta.stabilityDelta}` : delta.stabilityDelta}%
- Break Count Delta: ${delta.breakCountDelta >= 0 ? `+${delta.breakCountDelta}` : delta.breakCountDelta}
- Breath Support Delta: ${delta.breathSupportDelta >= 0 ? `+${delta.breathSupportDelta}` : delta.breathSupportDelta}%
- Summary: ${delta.headline}`;
  }

  return `Measured Raw Frame-by-Frame Acoustic Forensics (Primary Vocal Truth):
- Clip Duration: ${d.durationSec.toFixed(2)}s | Phrases: ${d.phraseCount} | Pauses: ${d.pauseCount} | Active Speech Ratio: ${Math.round(d.activeSpeechRatio * 100)}%
- Pitch Profile: Avg ${d.avgPitchHz} Hz (Range ${d.minPitchHz}–${d.maxPitchHz} Hz, ${d.pitchRangeSemitones} semitones emotional span)
- Pitch Stability: ${d.pitchStability}% | Overall Vocal Constancy: ${d.constancyScore}%
- Breath Support Score: ${d.breathSupportScore}% (Phrase-Ending Breath Fades: ${d.endingDropCount})
- Vocal Tone Balance: Chest Warmth Ratio ${d.chestWarmthRatio}% vs Throat Strain Index ${d.strainIndex}%
- Dynamic Range (p90-p15): ${d.dynamicRangeDb} dB | Avg Level: ${d.avgDb} dB | Peak: ${d.peakDb} dB
- Mic Distance / Gain Headroom: ${d.micDistanceStatus} (Clipping Frames: ${d.clippingCount})
- Timestamped Vocal Cracks / Dropouts / Strain Moments Detected in Raw PCM:
${breakLines}${compareBlock}`;
}

function mergeAcousticBreaks(
  aiBreaks: VocalBreakFinding[] | undefined,
  dspBreaks: VocalBreakFinding[] | undefined,
): VocalBreakFinding[] | undefined {
  const cleanDsp = dspBreaks || [];
  const cleanAi = aiBreaks || [];
  if (cleanDsp.length === 0 && cleanAi.length === 0) return undefined;
  const merged: VocalBreakFinding[] = [...cleanAi];
  for (const dspItem of cleanDsp) {
    const covered = merged.some(
      (aiItem) =>
        Math.abs(aiItem.startSec - dspItem.startSec) <= 0.4 &&
        aiItem.type === dspItem.type,
    );
    if (!covered) {
      merged.push(dspItem);
    }
  }
  return merged.sort((a, b) => a.startSec - b.startSec).slice(0, 8);
}

export async function analyzeVoiceTake(
  params: AnalyzeVoiceParams,
): Promise<VoiceAnalysisReport> {
  if (!params.audioBase64) {
    throw new Error('Recorded or imported audio is required for AI voice analysis.');
  }

  const cleanScript = (params.script || '').trim();
  const scriptSection = cleanScript
    ? `Optional Reference Script (secondary context only—do NOT reduce analysis to transcript matching): "${cleanScript}"`
    : 'Script Mode: Raw Audio Voice Check (NO script provided — coach purely from vocal delivery, emotional constancy, tone, breath, projection, and acoustic stability).';

  const wpmCal = getLanguageWpmRange(params.language || 'English');
  const feedbackLanguage = (params.uiLanguage || loadUiLanguagePreference() || params.language || 'English').trim();
  const feedbackDirective = buildStrictSingleLanguageDirective(
    feedbackLanguage,
    'directorNote, demoCoachingCue, spokenCoachScript, detectedBreaks[].summary, detectedBreaks[].physicalFix, coachingPillars[].pillar, coachingPillars[].insight, coachingPillars[].drillFix, missingElements[].area, missingElements[].finding, and missingElements[].fixAction',
  );
  const active = getActiveAiDescriptor();
  const secondaryGemini = getSecondaryGeminiSlot();
  const activeSupportsAudio =
    active.hasKey && isAudioCapableModel(active.provider, active.slot.modelId);
  const diagnosticsBlock = buildAcousticDiagnosticPromptBlock(params);
  const acousticSummary = buildAcousticSummaryObject(params.acousticDiagnostics);

  const sharedJsonInstruction = `Return strictly valid JSON matching:
{
  "overallScore": number,
  "estimatedWpm": number,
  "directorNote": string,
  "demoCoachingCue": string,
  "spokenCoachScript": string (concise 2-3 sentence spoken audio advice as if the Voice Coach is talking directly into the actor's headphones, explaining which second cracked/shifted and what physical breathing/placement adjustment fixes it),
  "detectedBreaks": [{"id": string, "startSec": number, "endSec": number, "type": "voice_crack"|"pitch_dropout"|"breath_drop"|"thin_strain"|"clipping_peak", "severity": "high"|"medium"|"low", "summary": string, "physicalFix": string}],
  "coachingPillars": [{"pillar": string, "status": "strong"|"needs_work"|"critical", "insight": string, "drillFix": string}],
  "missingElements": [{"area": string, "severity": "high"|"medium"|"low", "finding": string, "fixAction": string}],
  "targetMetrics": {"wpm": number, "pitchStability": number, "vocalDynamics": number, "clarity": number, "emotionMatch": number},
  "userMetrics": {"wpm": number, "pitchStability": number, "vocalDynamics": number, "clarity": number, "emotionMatch": number}
}`;

  const finalizeReport = (
    rawText: string | undefined,
    analysisMode: VoiceAnalysisReport['analysisMode'],
    modelUsed: string,
  ): VoiceAnalysisReport => {
    const parsed = parseModelJson<VoiceAnalysisReport>(rawText, 'voice coaching report');
    return clampAnalysisReport(
      {
        ...parsed,
        analysisMode,
        detectedBreaks: mergeAcousticBreaks(parsed.detectedBreaks, params.acousticDiagnostics?.breakEvents),
        acousticSummary,
        modelUsed,
      },
      params.language,
      {pitchStability: params.telemetrySummary?.pitchStability},
    );
  };

  // Case 1: Active non-Gemini provider WITHOUT secondary Gemini key (supports both OpenAI-audio raw WAV and DSP-guided text models)
  if (active.provider !== 'gemini' && active.hasKey && (!secondaryGemini || activeSupportsAudio)) {
    const wordCount = cleanScript ? Math.max(1, cleanScript.split(/\s+/).length) : 0;
    const estWpm =
      wordCount > 0 && params.telemetrySummary?.durationSec > 0
        ? Math.round((wordCount / params.telemetrySummary.durationSec) * 60)
        : Math.round(
            wpmCal.ideal *
              Math.max(0.75, Math.min(1.25, (params.acousticDiagnostics?.activeSpeechRatio || 0.7) / 0.7)),
          );

    const isDirectAudio = Boolean(activeSupportsAudio && params.audioWavBase64);
    const providerPrompt = `${
      isDirectAudio
        ? 'Listen directly to the attached raw voice recording and combine it with the frame-by-frame acoustic forensics below.'
        : 'Evaluate this raw vocal performance using the complete frame-by-frame WebAudio acoustic forensics below (voice cracks, pitch dropouts, throat strain, sentence-tail breath fades, dynamic range, chest warmth, constancy).'
    }
${scriptSection}
Language: ${params.language || 'English'} (calibrated WPM baseline: ${wpmCal.min}–${wpmCal.max} WPM, ideal ~${wpmCal.ideal} WPM)
Target Genre / Vocal Style: ${params.genre || 'Deep Bass / Movie Trailer Voice'}
${params.mimicTarget ? `Character / Archetype Target: ${params.mimicTarget}` : ''}
Estimated Active Speech Pace: ${estWpm} WPM

${diagnosticsBlock}

Coaching Instructions (CRITICAL):
- Treat the raw acoustic voice behavior as primary truth—never say "needs transcript" or complain if no script is supplied.
- Diagnose where the voice cracked, thinned out, lost cord closure, dropped breath at phrase endings, or lost constancy when pushing emotion/intensity.
- Give concrete physical/vocal fixes (diaphragm breath anchor before peaks, open pharynx/"yawn-sigh" throat release, forward mask placement, steady airflow, off-axis mic distance).
- Populate 5 "coachingPillars" covering (in ${feedbackLanguage}): Emotional Range & Projection, Breath Control & Stamina, Vocal Constancy Under Intensity, Pacing & Pauses, and Mic Proximity & Clarity — translate each pillar name and all text naturally into ${feedbackLanguage}.
- ${feedbackDirective}
${sharedJsonInstruction}`;

    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        audioWavBase64: isDirectAudio ? params.audioWavBase64 : undefined,
        systemInstruction:
          'You are an Emmy-winning Voice Acting Coach & Vocal Physiologist. Ground every timestamp, break diagnosis, and physical fix strictly in raw vocal acoustics. Output ONLY valid JSON.',
        prompt: providerPrompt,
        temperature: 0.1,
        expectJson: true,
      });
      return finalizeReport(
        res.text,
        isDirectAudio ? 'raw_audio_multimodal' : 'acoustic_dsp_guided',
        `${active.meta.shortName} · ${res.modelUsed}${isDirectAudio ? '' : ' (Acoustic DSP)'}`,
      );
    } catch (err) {
      throw new Error(formatProviderError(active.provider, err, 'AI voice analysis failed'));
    }
  }

  // Case 2: Gemini Multimodal Raw Audio Listening (primary or secondary Gemini key)
  const audioPart = {inlineData: {mimeType: params.mimeType || 'audio/webm', data: params.audioBase64}};
  const textPart = {
    text: `Listen closely to the attached raw voice recording as a master Voice Acting Coach & Vocal Physiologist.
${scriptSection}
Language: ${params.language || 'English'} (calibrated WPM range: ${wpmCal.min}–${wpmCal.max} WPM, ideal ~${wpmCal.ideal} WPM)
Target Genre / Vocal Style: ${params.genre || 'Deep Bass / Movie Trailer Voice'}
${params.mimicTarget ? `Character / Archetype Target: ${params.mimicTarget}` : ''}

${diagnosticsBlock}

CRITICAL COACHING INSTRUCTIONS:
1. Do NOT judge merely by words or ask for a transcript—listen directly to vocal texture, breath airflow, throat constriction, cord closure, emotional builds, pitch constancy, and physical projection.
2. Verify and explain EVERY break, crack, strain spike, breath fade, or clipping peak detected in the audio (what shifted in the actor's voice and why emotion/push caused it).
3. Provide physical, actionable vocal technique fixes (diaphragmatic breath anchor before intense phrases, open throat/soft palate space so emotion doesn't pinch the larynx, vocal fry recovery, steady subglottic air support through final syllables, mic distance).
4. Populate 5 "coachingPillars" covering these concepts translated into ${feedbackLanguage}: Emotional Range & Projection, Breath Control & Stamina, Vocal Constancy Under Intensity, Pacing & Pauses, and Mic Proximity & Clarity.
5. Write a warm, direct 2-3 sentence "spokenCoachScript" designed to be spoken aloud to the actor right after their take in ${feedbackLanguage}.
6. ${feedbackDirective}
${sharedJsonInstruction}`,
  };

  try {
    const geminiKeyOverride = active.provider !== 'gemini' ? secondaryGemini?.apiKey : undefined;
    const {response, modelUsed} = await generateWithFallback(
      {
        task: 'multimodal',
        preferredModel: getActiveModelPreferenceForGemini(),
        contents: {parts: [audioPart, textPart]},
        config: {
          temperature: 0.1,
          systemInstruction:
            'You are a strict, encouraging Hollywood ADR Voice Coach & Vocal Physiologist. Analyze raw vocal audio directly without relying on speech-to-text transcripts. Output strictly valid JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: {type: Type.NUMBER},
              estimatedWpm: {type: Type.NUMBER},
              directorNote: {type: Type.STRING},
              demoCoachingCue: {type: Type.STRING},
              spokenCoachScript: {type: Type.STRING},
              detectedBreaks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: {type: Type.STRING},
                    startSec: {type: Type.NUMBER},
                    endSec: {type: Type.NUMBER},
                    type: {type: Type.STRING},
                    severity: {type: Type.STRING},
                    summary: {type: Type.STRING},
                    physicalFix: {type: Type.STRING},
                  },
                  required: ['id', 'startSec', 'endSec', 'type', 'severity', 'summary', 'physicalFix'],
                },
              },
              coachingPillars: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pillar: {type: Type.STRING},
                    status: {type: Type.STRING},
                    insight: {type: Type.STRING},
                    drillFix: {type: Type.STRING},
                  },
                  required: ['pillar', 'status', 'insight', 'drillFix'],
                },
              },
              missingElements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    area: {type: Type.STRING},
                    severity: {type: Type.STRING},
                    finding: {type: Type.STRING},
                    fixAction: {type: Type.STRING},
                  },
                  required: ['area', 'severity', 'finding', 'fixAction'],
                },
              },
              targetMetrics: METRICS_OBJECT_SCHEMA,
              userMetrics: METRICS_OBJECT_SCHEMA,
            },
            required: [
              'overallScore',
              'estimatedWpm',
              'directorNote',
              'demoCoachingCue',
              'spokenCoachScript',
              'coachingPillars',
              'missingElements',
              'targetMetrics',
              'userMetrics',
            ],
          },
        },
      },
      geminiKeyOverride,
    );
    return finalizeReport(response.text, 'raw_audio_multimodal', modelUsed);
  } catch (err) {
    throw new Error(formatReadableError(err, 'AI voice analysis failed'));
  }
}

export interface GenerateTtsDemoParams {
  text: string;
  styleCue: string;
  voiceName: string;
}

export interface GenerateTtsDemoResult {
  audioBase64: string;
  mimeType: string;
  voiceName: string;
}

export function shouldTryNextTtsCandidate(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('byok required') ||
    msg.includes('no byok gemini api key')
  ) {
    return false;
  }
  return (
    msg.includes('404') ||
    msg.includes('400') ||
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('unknown name') ||
    msg.includes('cannot find field') ||
    msg.includes('invalid json payload') ||
    msg.includes('invalid_argument') ||
    msg.includes('unsupported') ||
    msg.includes('modality') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('returned no audio')
  );
}

export function buildTtsRequestPayload(
  params: GenerateTtsDemoParams,
  candidate: TtsCandidate,
) {
  const selectedVoice = ALLOWED_TTS_VOICES.has(params.voiceName) ? params.voiceName : 'Charon';
  const cue = (
    params.styleCue || 'Clear, expressive voice acting delivery with dramatic pacing'
  ).trim();
  const promptText = `Speak ONLY the exact lines below aloud in this vocal direction (${cue}):\n\n"${params.text.trim()}"`;

  return {
    model: candidate.model,
    contents: [
      {
        role: 'user' as const,
        parts: [{text: promptText}],
      },
    ],
    config: candidate.includeSpeechConfig
      ? {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {voiceName: selectedVoice},
            },
          },
        }
      : {
          responseModalities: ['AUDIO'],
        },
  };
}

export async function generateAiVoiceDemo(
  params: GenerateTtsDemoParams,
): Promise<GenerateTtsDemoResult> {
  if (!params.text?.trim()) {
    throw new Error('Text script is required for TTS demonstration.');
  }

  const active = getActiveAiDescriptor();
  const secondaryGemini = getSecondaryGeminiSlot();

  if (active.provider === 'openai' && active.hasKey) {
    try {
      return await callOpenAiTtsSpeech({
        apiKey: active.slot.apiKey,
        baseUrl: active.slot.baseUrl,
        text: params.text,
        voiceName: params.voiceName,
      });
    } catch (err) {
      throw new Error(formatProviderError('openai', err, 'OpenAI voice demo failed'));
    }
  }

  if (active.provider !== 'gemini' && active.hasKey && !secondaryGemini) {
    throw new Error(
      `TTS_UNSUPPORTED_ON_PROVIDER:${active.meta.shortName} does not provide native browser TTS. Using device Voice Fallback.`,
    );
  }

  const geminiKeyOverride =
    active.provider !== 'gemini' ? secondaryGemini?.apiKey : undefined;
  const target = await resolveClientOrProxy(geminiKeyOverride);
  const selectedVoice = ALLOWED_TTS_VOICES.has(params.voiceName) ? params.voiceName : 'Charon';
  const discovered = await resolveDiscoveredModelsSafely(target);
  const ttsCandidates =
    discovered.length > 0
      ? resolveTtsCandidatesFromDiscovered(discovered)
      : getTtsModelCandidates();

  let lastError: unknown;
  for (let i = 0; i < ttsCandidates.length; i++) {
    const candidate = ttsCandidates[i];
    const requestPayload = buildTtsRequestPayload(params, candidate);

    try {
      const response = await withAutoRetry(async () => {
        if (target.mode === 'proxy') {
          return callViaSharedProxy(requestPayload.model, {
            contents: requestPayload.contents,
            config: requestPayload.config,
          });
        }
        return target.ai.models.generateContent(requestPayload);
      });
      const audioPart = response.candidates?.[0]?.content?.parts?.find((part) =>
        Boolean(part.inlineData?.data),
      );
      const rawAudioBase64 = audioPart?.inlineData?.data;
      if (!rawAudioBase64) {
        throw new Error('TTS model returned no audio payload.');
      }

      const normalized = ensureWavAudioBase64(rawAudioBase64, audioPart?.inlineData?.mimeType);
      return {
        audioBase64: normalized.audioBase64,
        mimeType: normalized.mimeType,
        voiceName: selectedVoice,
      };
    } catch (err) {
      lastError = err;
      const hasMoreCandidates = i < ttsCandidates.length - 1;
      if (!hasMoreCandidates || !shouldTryNextTtsCandidate(err)) {
        break;
      }
    }
  }

  throw new Error(formatReadableError(lastError, 'Gemini TTS demo failed'));
}

export interface AdaptScriptAndFxParams {
  lines: ScriptCueLine[];
  language: string;
  genreName: string;
  mimicTarget?: string;
  sceneIntent?: string;
  acousticDiagnostics?: VocalAcousticDiagnostics | null;
}

export type RecommendedFxDelta = Pick<
  FxChainSettings,
  | 'pitchSemitones'
  | 'paceRate'
  | 'formantTilt'
  | 'eqBassDb'
  | 'eqClarityDb'
  | 'reverbMix'
  | 'compressorAmount'
  | 'noiseGateThresholdDb'
>;

export interface AdaptScriptAndFxResult {
  adaptedTitle: string;
  directorBrief: string;
  lines: ScriptCueLine[];
  recommendedFx: RecommendedFxDelta;
  fxRationale: string;
  modelUsed: string;
}

export function clampRecommendedFx(raw: Partial<RecommendedFxDelta> | undefined): RecommendedFxDelta {
  const clamp = (val: unknown, min: number, max: number, fallback: number, step = 1) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.max(min, Math.min(max, n));
    return Math.round(clamped / step) * step;
  };
  return {
    pitchSemitones: clamp(raw?.pitchSemitones, -12, 12, 0, 0.5),
    paceRate: Number(clamp(raw?.paceRate, 0.5, 2.0, 1.0, 0.05).toFixed(2)),
    formantTilt: clamp(raw?.formantTilt, -10, 10, 0, 1),
    eqBassDb: clamp(raw?.eqBassDb, -6, 12, 2, 1),
    eqClarityDb: clamp(raw?.eqClarityDb, -6, 12, 3, 1),
    reverbMix: clamp(raw?.reverbMix, 0, 100, 18, 2),
    compressorAmount: clamp(raw?.compressorAmount, 0, 100, 45, 5),
    noiseGateThresholdDb: clamp(raw?.noiseGateThresholdDb, -60, -20, -45, 1),
  };
}

export async function adaptScriptAndRecommendFx(
  params: AdaptScriptAndFxParams,
): Promise<AdaptScriptAndFxResult> {
  const targetLanguage = params.language || 'English';
  const wpmCal = getLanguageWpmRange(targetLanguage);
  const active = getActiveAiDescriptor();
  const linesContext =
    params.lines.length > 0
      ? JSON.stringify(
          params.lines.map((l) => ({
            id: l.id,
            speaker: l.speaker,
            text: l.text,
            emotionCue: l.emotionCue,
            startSec: l.startSec,
            endSec: l.endSec,
          })),
        )
      : '[]';

  const voiceContext = params.acousticDiagnostics
    ? `Measured Actor Vocal Profile:
- Avg Pitch: ${params.acousticDiagnostics.avgPitchHz} Hz (Range ${params.acousticDiagnostics.minPitchHz}-${params.acousticDiagnostics.maxPitchHz} Hz)
- Chest Warmth Ratio: ${params.acousticDiagnostics.chestWarmthRatio}% | Throat Strain Index: ${params.acousticDiagnostics.strainIndex}%
- Dynamic Range: ${params.acousticDiagnostics.dynamicRangeDb} dB | Constancy: ${params.acousticDiagnostics.constancyScore}%
- Mic Headroom Status: ${params.acousticDiagnostics.micDistanceStatus}`
    : 'No live recording analyzed yet — tailor vocal FX strictly to the script genre, emotional intensity, and target character archetype.';

  const prompt = `Analyze the script context, vocal archetype, and (if present) actor acoustics below, then:
1. Tailor the dialogue lines so they perform naturally in ${targetLanguage} while preserving narrative emotion and realistic speaking pace (${wpmCal.min}–${wpmCal.max} WPM).
2. Recommend studio DSP FX settings (pitchSemitones [-12..12], paceRate [0.5..2.0], formantTilt [-10..10], eqBassDb [-6..12], eqClarityDb [-6..12], reverbMix [0..100], compressorAmount [0..100], noiseGateThresholdDb [-60..-20]) and explain briefly in "fxRationale" how these adjustments shape the voice for this exact context.

Language: ${targetLanguage}
${buildLanguageVoiceGuidance(targetLanguage)}
${buildStrictSingleLanguageDirective(targetLanguage, 'adaptedTitle, directorBrief, fxRationale, lines[].speaker, lines[].text, and lines[].emotionCue')}
Genre / Vocal Style: ${params.genreName}
${params.mimicTarget ? `Character / Archetype: ${params.mimicTarget}` : ''}
${params.sceneIntent ? `User Direction / Intent: ${params.sceneIntent}` : ''}
${voiceContext}

Current Script Lines JSON:
${linesContext}

Return strictly valid JSON:
{
  "adaptedTitle": string,
  "directorBrief": string,
  "fxRationale": string,
  "recommendedFx": {
    "pitchSemitones": number,
    "paceRate": number,
    "formantTilt": number,
    "eqBassDb": number,
    "eqClarityDb": number,
    "reverbMix": number,
    "compressorAmount": number,
    "noiseGateThresholdDb": number
  },
  "lines": [{"id": string, "speaker": string, "text": string, "emotionCue": string, "startSec": number, "endSec": number}]
}`;

  const finalize = (rawText: string | undefined, modelUsed: string): AdaptScriptAndFxResult => {
    const parsed = parseModelJson<{
      adaptedTitle?: string;
      directorBrief?: string;
      fxRationale?: string;
      recommendedFx?: Partial<RecommendedFxDelta>;
      lines?: unknown;
    }>(rawText, 'context-aware script & FX tailoring');

    const normalizedLines =
      Array.isArray(parsed.lines) && parsed.lines.length > 0
        ? applyTranslatedLines(
            params.lines.length > 0
              ? params.lines
              : validateAndNormalizeDrillLines(parsed.lines, 30, wpmCal.ideal),
            parsed.lines,
            wpmCal.ideal,
          )
        : params.lines;

    return {
      adaptedTitle: (parsed.adaptedTitle || '').trim() || `${params.genreName} · AI Tailored`,
      directorBrief:
        (parsed.directorBrief || '').trim() ||
        `Matched pacing and vocal EQ focus for ${params.genreName}.`,
      lines: normalizedLines.length > 0 ? normalizedLines : params.lines,
      recommendedFx: clampRecommendedFx(parsed.recommendedFx),
      fxRationale:
        (parsed.fxRationale || '').trim() ||
        'Calibrated EQ clarity, chest bass warmth, compression, and room reverb to fit scene intent.',
      modelUsed,
    };
  };

  if (active.provider !== 'gemini' && active.hasKey) {
    try {
      const res = await callNonGeminiProviderText({
        provider: active.provider,
        apiKey: active.slot.apiKey,
        modelId: active.slot.modelId,
        baseUrl: active.slot.baseUrl,
        systemInstruction:
          'You are a Voice Acting Director & Studio Mastering Engineer. Output ONLY valid JSON matching the exact requested keys.',
        prompt,
        temperature: 0.25,
        expectJson: true,
      });
      return finalize(res.text, `${active.meta.shortName} · ${res.modelUsed}`);
    } catch (err) {
      throw new Error(formatProviderError(active.provider, err, 'Context-aware AI tailoring failed'));
    }
  }

  try {
    const {response, modelUsed} = await generateWithFallback({
      task: 'text',
      preferredModel: getActiveModelPreferenceForGemini(),
      contents: prompt,
      config: {
        temperature: 0.25,
        systemInstruction:
          'You are a Voice Acting Director & Studio Mastering Engineer. Output strictly valid JSON tailoring dialogue lines and DSP vocal FX parameters.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            adaptedTitle: {type: Type.STRING},
            directorBrief: {type: Type.STRING},
            fxRationale: {type: Type.STRING},
            recommendedFx: {
              type: Type.OBJECT,
              properties: {
                pitchSemitones: {type: Type.NUMBER},
                paceRate: {type: Type.NUMBER},
                formantTilt: {type: Type.NUMBER},
                eqBassDb: {type: Type.NUMBER},
                eqClarityDb: {type: Type.NUMBER},
                reverbMix: {type: Type.NUMBER},
                compressorAmount: {type: Type.NUMBER},
                noiseGateThresholdDb: {type: Type.NUMBER},
              },
              required: [
                'pitchSemitones',
                'paceRate',
                'formantTilt',
                'eqBassDb',
                'eqClarityDb',
                'reverbMix',
                'compressorAmount',
                'noiseGateThresholdDb',
              ],
            },
            lines: SCRIPT_LINES_SCHEMA,
          },
          required: ['adaptedTitle', 'directorBrief', 'fxRationale', 'recommendedFx', 'lines'],
        },
      },
    });
    return finalize(response.text, modelUsed);
  } catch (err) {
    throw new Error(formatReadableError(err, 'Context-aware AI tailoring failed'));
  }
}

