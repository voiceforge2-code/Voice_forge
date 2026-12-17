export type GeminiModelTask = 'text' | 'multimodal' | 'tts';

export interface TtsModelCandidate {
  model: string;
  includeSpeechConfig: boolean;
}

export interface DiscoveredGeminiModel {
  id: string;
  supportedActions: string[];
  displayName?: string;
}

export const GEMINI_MODEL_ENV_KEYS = {
  text: 'VITE_GEMINI_TEXT_MODEL',
  pro: 'VITE_GEMINI_PRO_MODEL',
  tts: 'VITE_GEMINI_TTS_MODEL',
} as const;

export const DEFAULT_PRIMARY_TEXT_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_FALLBACK_TEXT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_PRO_MODEL = 'gemini-4-neon';
export const DEFAULT_PRIMARY_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

export const ORDERED_TEXT_FALLBACKS: readonly string[] = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-4-hydrogen',
  'gemini-2.5-pro',
];

export const ORDERED_MULTIMODAL_FALLBACKS: readonly string[] = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-2.5-pro',
];

export const ORDERED_PRO_FALLBACKS: readonly string[] = [
  'gemini-4-neon',
  'gemini-2.5-pro',
  ...ORDERED_TEXT_FALLBACKS,
];

export const ORDERED_TTS_FALLBACKS: readonly TtsModelCandidate[] = [
  {model: 'gemini-3.8-flash-lite-tts', includeSpeechConfig: true},
  {model: 'gemini-3.8-flash-tts', includeSpeechConfig: true},
  {model: 'gemini-2.5-flash-preview-tts', includeSpeechConfig: true},
  {model: 'gemini-2.5-flash', includeSpeechConfig: true},
  {model: 'gemini-2.5-flash', includeSpeechConfig: false},
];

const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedDiscoveryEntry {
  models: DiscoveredGeminiModel[];
  expiresAt: number;
}

const discoveryCache = new Map<string, CachedDiscoveryEntry>();
const inFlightDiscovery = new Map<string, Promise<DiscoveredGeminiModel[]>>();

export function sanitizeModelId(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.trim().replace(/^models\//i, '');
}

export function readModelEnvOverride(
  envKey: string,
  envOverride?: Record<string, string | undefined>,
): string {
  if (envOverride && typeof envOverride[envKey] === 'string') {
    return sanitizeModelId(envOverride[envKey]);
  }
  try {
    if (envKey === GEMINI_MODEL_ENV_KEYS.text) {
      const val = sanitizeModelId(import.meta.env.VITE_GEMINI_TEXT_MODEL);
      if (val) return val;
    } else if (envKey === GEMINI_MODEL_ENV_KEYS.pro) {
      const val = sanitizeModelId(import.meta.env.VITE_GEMINI_PRO_MODEL);
      if (val) return val;
    } else if (envKey === GEMINI_MODEL_ENV_KEYS.tts) {
      const val = sanitizeModelId(import.meta.env.VITE_GEMINI_TTS_MODEL);
      if (val) return val;
    }
  } catch {
    // ignore in non-Vite runtimes where import.meta.env is undefined
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[envKey] === 'string') {
    return sanitizeModelId(process.env[envKey]);
  }
  return '';
}

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const cleaned = sanitizeModelId(item);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

function dedupeTtsCandidates(items: TtsModelCandidate[]): TtsModelCandidate[] {
  const seen = new Set<string>();
  const out: TtsModelCandidate[] = [];
  for (const item of items) {
    const cleanModel = sanitizeModelId(item.model);
    if (!cleanModel) continue;
    const key = `${cleanModel}:${item.includeSpeechConfig ? 'speech' : 'raw'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({model: cleanModel, includeSpeechConfig: item.includeSpeechConfig});
  }
  return out;
}

export function resolveTextModel(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string {
  const explicit = sanitizeModelId(preferredModel);
  if (explicit) return explicit;
  const fromEnv = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.text, envOverride);
  return fromEnv || DEFAULT_PRIMARY_TEXT_MODEL;
}

export function resolveProModel(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string {
  const explicit = sanitizeModelId(preferredModel);
  if (explicit) return explicit;
  const fromEnv = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.pro, envOverride);
  return fromEnv || DEFAULT_PRO_MODEL;
}

export function resolveTtsModel(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string {
  const explicit = sanitizeModelId(preferredModel);
  if (explicit) return explicit;
  const fromEnv = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.tts, envOverride);
  return fromEnv || DEFAULT_PRIMARY_TTS_MODEL;
}

export function getTextModelCandidates(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string[] {
  const primary = resolveTextModel(preferredModel, envOverride);
  const envText = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.text, envOverride);
  return dedupeStrings([primary, envText, ...ORDERED_TEXT_FALLBACKS]);
}

export function getMultimodalModelCandidates(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string[] {
  const explicit = sanitizeModelId(preferredModel);
  const envText = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.text, envOverride);
  return dedupeStrings([explicit, envText, ...ORDERED_MULTIMODAL_FALLBACKS]);
}

export function getProModelCandidates(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string[] {
  const primary = resolveProModel(preferredModel, envOverride);
  const envPro = readModelEnvOverride(GEMINI_MODEL_ENV_KEYS.pro, envOverride);
  return dedupeStrings([primary, envPro, ...ORDERED_PRO_FALLBACKS]);
}

export function getTtsModelCandidates(
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): TtsModelCandidate[] {
  const primaryTts = resolveTtsModel(preferredModel, envOverride);
  return dedupeTtsCandidates([
    {model: primaryTts, includeSpeechConfig: true},
    ...ORDERED_TTS_FALLBACKS,
  ]);
}

export function isGemini4SeriesModel(model: string): boolean {
  return /^gemini-4-(hydrogen|neon|argon|carbon)\b/i.test(sanitizeModelId(model));
}

function isLegacyDeprecatedModelId(modelId: string): boolean {
  const lower = sanitizeModelId(modelId).toLowerCase();
  return (
    lower.startsWith('gemini-1.') ||
    lower.startsWith('gemini-2.0') ||
    lower === 'gemini-pro' ||
    lower === 'gemini-pro-vision'
  );
}

function supportsGenerateContent(model: DiscoveredGeminiModel): boolean {
  if (!model.supportedActions || model.supportedActions.length === 0) {
    return true;
  }
  return model.supportedActions.some((action) => action.toLowerCase().includes('generatecontent'));
}

function isEligibleTextOrMultimodalModel(model: DiscoveredGeminiModel): boolean {
  const id = sanitizeModelId(model.id).toLowerCase();
  if (!id.startsWith('gemini-') || isLegacyDeprecatedModelId(id)) return false;
  if (!supportsGenerateContent(model)) return false;
  if (
    id.includes('embedding') ||
    id.includes('imagen') ||
    id.includes('veo') ||
    id.includes('lyria') ||
    id.includes('aqa') ||
    id.includes('-tts') ||
    id.includes('-image') ||
    id.includes('nano-banana') ||
    id.includes('native-audio') ||
    id.includes('live') ||
    id.includes('transcribe') ||
    id.includes('robotics') ||
    id.includes('computer-use') ||
    id.includes('customtools')
  ) {
    return false;
  }
  return true;
}

function isEligibleTtsModel(model: DiscoveredGeminiModel): boolean {
  const id = sanitizeModelId(model.id).toLowerCase();
  if (!id.startsWith('gemini-') || isLegacyDeprecatedModelId(id)) return false;
  if (!supportsGenerateContent(model)) return false;
  return id.includes('-tts') || id === 'gemini-2.5-flash';
}

function scoreDiscoveredTextModel(id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes('flash-lite')) return 0;
  if (lower.includes('flash')) return 1;
  if (lower.includes('hydrogen')) return 2;
  if (lower.includes('pro') || lower.includes('neon')) return 3;
  return 4;
}

export function resolveModelsFromDiscovered(
  discovered: DiscoveredGeminiModel[],
  task: 'text' | 'multimodal',
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): string[] {
  const staticFallback =
    task === 'multimodal'
      ? getMultimodalModelCandidates(preferredModel, envOverride)
      : getTextModelCandidates(preferredModel, envOverride);

  const eligible = discovered
    .filter(isEligibleTextOrMultimodalModel)
    .map((m) => sanitizeModelId(m.id));
  if (eligible.length === 0) {
    return staticFallback;
  }

  const eligibleSet = new Set(eligible);
  const prioritizedFromKey = staticFallback.filter((m) => eligibleSet.has(m));
  const extraFromKey = eligible
    .filter((m) => !prioritizedFromKey.includes(m))
    .sort((a, b) => scoreDiscoveredTextModel(a) - scoreDiscoveredTextModel(b));

  // Discovered models supported by this key first, followed by static safety fallbacks
  return dedupeStrings([...prioritizedFromKey, ...extraFromKey, ...staticFallback]);
}

export function resolveTtsCandidatesFromDiscovered(
  discovered: DiscoveredGeminiModel[],
  preferredModel?: string,
  envOverride?: Record<string, string | undefined>,
): TtsModelCandidate[] {
  const staticFallback = getTtsModelCandidates(preferredModel, envOverride);
  const eligible = discovered.filter(isEligibleTtsModel).map((m) => sanitizeModelId(m.id));
  if (eligible.length === 0) {
    return staticFallback;
  }

  const eligibleSet = new Set(eligible);
  const prioritized = staticFallback.filter((c) => eligibleSet.has(c.model));
  const extraTts = eligible
    .filter((id) => id.toLowerCase().includes('-tts') && !prioritized.some((c) => c.model === id))
    .map((model) => ({model, includeSpeechConfig: true}));

  return dedupeTtsCandidates([...prioritized, ...extraTts, ...staticFallback]);
}

export function computeKeyCacheId(apiKey: string): string {
  const trimmed = apiKey.trim();
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i++) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `k_${(hash >>> 0).toString(16)}_${trimmed.length}`;
}

export function clearModelDiscoveryCache(apiKey?: string): void {
  if (apiKey) {
    const cacheKey = computeKeyCacheId(apiKey);
    discoveryCache.delete(cacheKey);
    inFlightDiscovery.delete(cacheKey);
    return;
  }
  discoveryCache.clear();
  inFlightDiscovery.clear();
}

export async function discoverModelsForKey(
  apiKey: string,
  fetcher: () => Promise<DiscoveredGeminiModel[]>,
  options?: {forceRefresh?: boolean; nowMs?: number},
): Promise<DiscoveredGeminiModel[]> {
  const cacheKey = computeKeyCacheId(apiKey);
  const nowMs = options?.nowMs ?? Date.now();
  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    const cached = discoveryCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      return cached.models;
    }
    const pending = inFlightDiscovery.get(cacheKey);
    if (pending) {
      return pending;
    }
  }

  const promise = fetcher()
    .then((models) => {
      const normalized = models
        .map((m) => ({
          id: sanitizeModelId(m.id),
          supportedActions: Array.isArray(m.supportedActions) ? m.supportedActions : [],
          displayName: m.displayName,
        }))
        .filter((m) => Boolean(m.id));
      if (normalized.length > 0) {
        discoveryCache.set(cacheKey, {
          models: normalized,
          expiresAt: Date.now() + MODEL_CACHE_TTL_MS,
        });
      }
      return normalized;
    })
    .finally(() => {
      inFlightDiscovery.delete(cacheKey);
    });

  inFlightDiscovery.set(cacheKey, promise);
  return promise;
}

export function isModelFallbackError(err: unknown): boolean {
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    message.includes('api_key_invalid') ||
    message.includes('api key not valid') ||
    message.includes('permission_denied') ||
    message.includes('byok required') ||
    message.includes('no byok gemini api key')
  ) {
    return false;
  }
  return (
    message.includes('404') ||
    message.includes('503') ||
    message.includes('429') ||
    message.includes('not_found') ||
    message.includes('not found') ||
    message.includes('no longer available') ||
    message.includes('deprecated') ||
    message.includes('retired') ||
    message.includes('unavailable') ||
    message.includes('high demand') ||
    message.includes('unsupported') ||
    message.includes('not supported for generatecontent') ||
    message.includes('is not supported')
  );
}
