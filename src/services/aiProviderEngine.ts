import {
  getProviderMeta,
  isAudioCapableModel,
  normalizeBaseUrl,
  validateProviderBaseUrl,
  type AiProviderId,
} from '../config/aiProviders';
import {
  getActiveAiProviderSlot,
  getStoredAiStudioConfig,
  type AiProviderSlotConfig,
} from '../utils/gateAndStorage';
import {bytesToBase64} from '../utils/audioAnalysis';

export interface ProviderTextRequest {
  provider: Exclude<AiProviderId, 'gemini'>;
  apiKey: string;
  modelId: string;
  baseUrl?: string;
  systemInstruction?: string;
  prompt: string;
  audioWavBase64?: string;
  temperature?: number;
  expectJson?: boolean;
  timeoutMs?: number;
}

export interface ProviderTextResponse {
  text: string;
  modelUsed: string;
  provider: AiProviderId;
}

export interface ProviderTestResult {
  ok: true;
  provider: AiProviderId;
  model: string;
  latencyMs: number;
  reply: string;
  supportsAudioInput: boolean;
  supportsNativeTts: boolean;
}

const OPENAI_VOICE_MAP: Record<string, string> = {
  Charon: 'onyx',
  Fenrir: 'echo',
  Puck: 'fable',
  Kore: 'nova',
  Zephyr: 'alloy',
};

function resolveEndpoint(provider: AiProviderId, baseUrl: string | undefined, suffix: string) {
  const meta = getProviderMeta(provider);
  const urlCheck = validateProviderBaseUrl(normalizeBaseUrl(baseUrl, meta.defaultBaseUrl), true);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.reason || `Invalid ${meta.shortName} Base URL`);
  }
  const endpoint = urlCheck.normalized.endsWith(suffix)
    ? urlCheck.normalized
    : `${urlCheck.normalized}${suffix}`;
  return {meta, endpoint};
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 25000,
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`AI request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function formatProviderError(
  provider: AiProviderId,
  err: unknown,
  fallbackMsg: string,
): string {
  const meta = getProviderMeta(provider);
  const raw = err instanceof Error ? err.message : String(err);
  let extracted = raw.trim();
  if (!extracted) return fallbackMsg;

  if (extracted.startsWith('{') || extracted.startsWith('[')) {
    try {
      const parsed = JSON.parse(extracted) as {
        error?: {message?: string; type?: string};
        message?: string;
      };
      if (parsed?.error?.message) extracted = String(parsed.error.message);
      else if (parsed?.message) extracted = String(parsed.message);
    } catch {
      // keep raw
    }
  }

  const lower = extracted.toLowerCase();
  if (
    lower.includes('invalid x-api-key') ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('authentication_error') ||
    lower.includes('unauthorized') ||
    lower.includes('401')
  ) {
    return `Your ${meta.shortName} API key was rejected (401). Double-check your key or model permissions in AI Provider Settings.`;
  }
  if (lower.includes('permission_denied') || lower.includes('403') || lower.includes('forbidden')) {
    return `${meta.shortName} returned permission denied (403). Check your key scope, credit balance, or CORS policy.`;
  }
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('quota') || lower.includes('insufficient_quota')) {
    return `${meta.shortName} rate limit or quota reached (429). Wait briefly or verify billing on your ${meta.shortName} account.`;
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('cors')) {
    return `Could not reach ${meta.shortName} directly from the browser. Verify your internet connection, Base URL, and endpoint CORS support.`;
  }
  if (lower.includes('model') && (lower.includes('not found') || lower.includes('does not exist') || lower.includes('404'))) {
    return `Model not found on ${meta.shortName}. Check the custom Model ID spelling in AI Provider Settings.`;
  }
  return extracted;
}

export function formatCalmVerificationError(provider: AiProviderId, err: unknown): string {
  const meta = getProviderMeta(provider);
  const raw = err instanceof Error ? err.message : String(err || '');
  let extracted = raw.trim();

  if (extracted.startsWith('{') || extracted.startsWith('[')) {
    try {
      const parsed = JSON.parse(extracted) as {
        error?: {message?: string};
        message?: string;
      };
      if (parsed?.error?.message) extracted = String(parsed.error.message);
      else if (parsed?.message) extracted = String(parsed.message);
    } catch {
      // ignore malformed JSON
    }
  }

  const lower = extracted.toLowerCase();
  if (
    lower.includes('invalid x-api-key') ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid_api_key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('authentication_error') ||
    lower.includes('unauthorized') ||
    lower.includes('was rejected') ||
    lower.includes('401')
  ) {
    return `Your ${meta.shortName} key wasn't accepted. Double-check that you copied the full key for ${meta.shortName} and try again.`;
  }
  if (
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('forbidden') ||
    lower.includes('credit') ||
    lower.includes('billing') ||
    lower.includes('403')
  ) {
    return `${meta.shortName} declined access for this key. Check your account permissions or active balance, then try again.`;
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('insufficient_quota') ||
    lower.includes('429')
  ) {
    return `${meta.shortName} is busy or out of usage quota right now. Wait a moment or check your plan limits.`;
  }
  if (
    (lower.includes('model') &&
      (lower.includes('not found') ||
        lower.includes('does not exist') ||
        lower.includes('unavailable') ||
        lower.includes('404'))) ||
    lower.includes('is not found for api version')
  ) {
    return `The selected model isn't available for this ${meta.shortName} key. Choose another model option and try again.`;
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('cors') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('load failed') ||
    lower.includes('could not reach')
  ) {
    return `Couldn't reach ${meta.shortName} from your browser. Check your internet connection or endpoint URL, or choose Save Without Test.`;
  }
  if (
    lower.includes('must use https') ||
    lower.includes('valid https') ||
    lower.includes('valid web address')
  ) {
    return extracted;
  }

  return `We couldn't verify this ${meta.shortName} key right now. Check the key and selected model, or use Save Without Test.`;
}

export async function callClaudeText(req: ProviderTextRequest): Promise<ProviderTextResponse> {
  const {meta, endpoint} = resolveEndpoint('claude', req.baseUrl, '/messages');
  const modelId = req.modelId.trim() || meta.defaultModelId;

  const response = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': req.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 2048,
        temperature: typeof req.temperature === 'number' ? req.temperature : 0.2,
        ...(req.systemInstruction ? {system: req.systemInstruction} : {}),
        messages: [{role: 'user', content: req.prompt}],
      }),
    },
    req.timeoutMs ?? 25000,
  );

  const payload = (await response.json().catch(() => ({}))) as {
    content?: Array<{type?: string; text?: string}>;
    error?: {message?: string};
    model?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload?.error?.message || `Anthropic Claude request failed (${response.status}).`,
    );
  }

  const text = (payload.content || [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text || '')
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('Claude returned an empty response.');
  }

  return {
    text,
    modelUsed: payload.model || modelId,
    provider: 'claude',
  };
}

export async function callOpenAiCompatibleText(
  req: ProviderTextRequest,
): Promise<ProviderTextResponse> {
  const {meta, endpoint} = resolveEndpoint(req.provider, req.baseUrl, '/chat/completions');
  const modelId = req.modelId.trim() || meta.defaultModelId;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${req.apiKey.trim()}`,
  };
  if (req.provider === 'openrouter') {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://voice-forge.in';
    headers['X-Title'] = 'VoiceForge';
  }

  const execute = async (useResponseFormat: boolean, includeAudioPart: boolean) => {
    const userContent:
      | string
      | Array<
          | {type: 'text'; text: string}
          | {type: 'input_audio'; input_audio: {data: string; format: 'wav'}}
        > =
      includeAudioPart && req.audioWavBase64
        ? [
            {type: 'text', text: req.prompt},
            {
              type: 'input_audio',
              input_audio: {data: req.audioWavBase64, format: 'wav'},
            },
          ]
        : req.prompt;

    const messages: Array<{role: 'system' | 'user'; content: typeof userContent | string}> = [];
    if (req.systemInstruction?.trim()) {
      messages.push({role: 'system', content: req.systemInstruction.trim()});
    }
    messages.push({role: 'user', content: userContent});

    const body: Record<string, unknown> = {
      model: modelId,
      messages,
      temperature: typeof req.temperature === 'number' ? req.temperature : 0.2,
    };
    if (useResponseFormat) {
      body.response_format = {type: 'json_object'};
    }
    const response = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      },
      req.timeoutMs ?? 25000,
    );
    const payload = (await response.json().catch(() => ({}))) as {
      choices?: Array<{message?: {content?: string}}>;
      error?: {message?: string};
      message?: string;
      model?: string;
    };
    return {response, payload};
  };

  const canTryAudioPart =
    Boolean(req.audioWavBase64) && isAudioCapableModel(req.provider, modelId);
  let useAudioPart = canTryAudioPart;
  let useResponseFormat = Boolean(req.expectJson);
  let attempt = await execute(useResponseFormat, useAudioPart);

  if (!attempt.response.ok && attempt.response.status === 400) {
    const errText = (
      attempt.payload?.error?.message ||
      attempt.payload?.message ||
      ''
    ).toLowerCase();
    if (
      useAudioPart &&
      (errText.includes('input_audio') || errText.includes('audio') || errText.includes('content'))
    ) {
      useAudioPart = false;
      attempt = await execute(useResponseFormat, false);
    }
    if (
      !attempt.response.ok &&
      attempt.response.status === 400 &&
      useResponseFormat &&
      (errText.includes('response_format') || errText.includes('json_object'))
    ) {
      useResponseFormat = false;
      attempt = await execute(false, useAudioPart);
    }
  }

  if (!attempt.response.ok) {
    throw new Error(
      attempt.payload?.error?.message ||
        attempt.payload?.message ||
        `${meta.shortName} request failed (${attempt.response.status}).`,
    );
  }

  const content = attempt.payload?.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error(`${meta.shortName} returned an empty response.`);
  }

  return {
    text: content,
    modelUsed: attempt.payload?.model || modelId,
    provider: req.provider,
  };
}

export async function callNonGeminiProviderText(
  req: ProviderTextRequest,
): Promise<ProviderTextResponse> {
  if (req.provider === 'claude') {
    return callClaudeText(req);
  }
  return callOpenAiCompatibleText(req);
}

export async function callOpenAiTtsSpeech(params: {
  apiKey: string;
  baseUrl?: string;
  text: string;
  voiceName: string;
}): Promise<{audioBase64: string; mimeType: string; voiceName: string}> {
  const {endpoint} = resolveEndpoint('openai', params.baseUrl, '/audio/speech');
  const openAiVoice = OPENAI_VOICE_MAP[params.voiceName] || 'onyx';

  const response = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: params.text.trim(),
        voice: openAiVoice,
        response_format: 'mp3',
      }),
    },
    25000,
  );

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: {message?: string};
    };
    throw new Error(
      errPayload?.error?.message || `OpenAI TTS failed (${response.status}).`,
    );
  }

  const buf = new Uint8Array(await response.arrayBuffer());
  if (buf.length === 0) {
    throw new Error('OpenAI TTS returned empty audio.');
  }

  return {
    audioBase64: bytesToBase64(buf),
    mimeType: 'audio/mpeg',
    voiceName: params.voiceName,
  };
}

export function getSecondaryGeminiSlot(): AiProviderSlotConfig | null {
  const full = getStoredAiStudioConfig();
  const gem = full.providers.gemini;
  if (gem && gem.apiKey && gem.apiKey.trim()) {
    return gem;
  }
  return null;
}

export function getActiveAiDescriptor(): {
  provider: AiProviderId;
  meta: ReturnType<typeof getProviderMeta>;
  slot: AiProviderSlotConfig;
  hasKey: boolean;
} {
  const active = getActiveAiProviderSlot();
  return {
    provider: active.provider,
    meta: getProviderMeta(active.provider),
    slot: active.config,
    hasKey: Boolean(active.config?.apiKey?.trim()),
  };
}

export async function testNonGeminiConnection(params: {
  provider: Exclude<AiProviderId, 'gemini'>;
  apiKey: string;
  modelId?: string;
  baseUrl?: string;
}): Promise<ProviderTestResult> {
  const startedAt = Date.now();
  const meta = getProviderMeta(params.provider);
  const res = await callNonGeminiProviderText({
    provider: params.provider,
    apiKey: params.apiKey,
    modelId: (params.modelId || '').trim() || meta.defaultModelId,
    baseUrl: params.baseUrl || meta.defaultBaseUrl,
    prompt: 'Respond with the single word: READY',
    temperature: 0.1,
    expectJson: false,
    timeoutMs: 15000,
  });

  return {
    ok: true,
    provider: params.provider,
    model: res.modelUsed,
    latencyMs: Date.now() - startedAt,
    reply: res.text.slice(0, 32) || 'READY',
    supportsAudioInput: isAudioCapableModel(params.provider, res.modelUsed),
    supportsNativeTts: meta.supportsNativeTts,
  };
}
