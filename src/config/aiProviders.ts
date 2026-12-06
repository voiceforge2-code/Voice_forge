export type AiProviderId = 'gemini' | 'claude' | 'openai' | 'openrouter' | 'custom';

export interface AiProviderMetadata {
  id: AiProviderId;
  name: string;
  shortName: string;
  keyPortalUrl: string;
  keyPortalLabel: string;
  defaultBaseUrl: string;
  endpointDisplay: string;
  defaultModelId: string;
  presetModels: readonly string[];
  keyPlaceholder: string;
  supportsAudioInput: boolean;
  supportsNativeTts: boolean;
  supportsModelDiscovery: boolean;
  corsNote: string;
}

export const AI_PROVIDER_ORDER: readonly AiProviderId[] = [
  'gemini',
  'claude',
  'openai',
  'openrouter',
  'custom',
];

export const AI_PROVIDERS: Record<AiProviderId, AiProviderMetadata> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini (AI Studio)',
    shortName: 'Gemini',
    keyPortalUrl: 'https://aistudio.google.com/app/apikey',
    keyPortalLabel: 'Get Gemini API Key',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    endpointDisplay: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModelId: 'gemini-3.5-flash-lite',
    presetModels: [
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-3-flash-preview',
      'gemini-4-hydrogen',
      'gemini-2.5-pro',
    ],
    keyPlaceholder: 'AIzaSy...',
    supportsAudioInput: true,
    supportsNativeTts: true,
    supportsModelDiscovery: true,
    corsNote: 'Connects directly from browser to Google AI Studio (v1beta) over HTTPS.',
  },
  claude: {
    id: 'claude',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    keyPortalUrl: 'https://console.anthropic.com/settings/keys',
    keyPortalLabel: 'Get Claude API Key',
    defaultBaseUrl: 'https://api.anthropic.com/v1/messages',
    endpointDisplay: 'https://api.anthropic.com/v1/messages',
    defaultModelId: 'claude-sonnet-4-5',
    presetModels: [
      'claude-sonnet-4-5',
      'claude-haiku-4-5',
      'claude-3-7-sonnet-latest',
    ],
    keyPlaceholder: 'sk-ant-api03-...',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote:
      'Direct Anthropic browser header (or HTTPS proxy if blocked by CORS). Voice demos auto-fallback to browser Speech/DSP.',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    keyPortalUrl: 'https://platform.openai.com/api-keys',
    keyPortalLabel: 'Get OpenAI API Key',
    defaultBaseUrl: 'https://api.openai.com/v1',
    endpointDisplay: 'https://api.openai.com/v1',
    defaultModelId: 'gpt-4o-mini',
    presetModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
    keyPlaceholder: 'sk-proj-...',
    supportsAudioInput: false,
    supportsNativeTts: true,
    supportsModelDiscovery: false,
    corsNote: 'OpenAI /v1 Chat Completions & TTS (/audio/speech), or set an HTTPS proxy Base URL if CORS is restricted.',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    keyPortalUrl: 'https://openrouter.ai/keys',
    keyPortalLabel: 'Get OpenRouter Key',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    endpointDisplay: 'https://openrouter.ai/api/v1',
    defaultModelId: 'anthropic/claude-sonnet-4-5',
    presetModels: [
      'anthropic/claude-sonnet-4-5',
      'openai/gpt-4o-mini',
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    keyPlaceholder: 'sk-or-v1-...',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote: 'Supports 100+ models via OpenRouter CORS-enabled browser /api/v1 endpoints.',
  },
  custom: {
    id: 'custom',
    name: 'Custom / OpenAI-Compatible API',
    shortName: 'Custom API',
    keyPortalUrl: 'https://console.groq.com/keys',
    keyPortalLabel: 'Get Groq / Custom Key',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    endpointDisplay: 'Editable HTTPS /v1 Base URL (Groq, Proxy, Together, Local)',
    defaultModelId: 'llama-3.3-70b-versatile',
    presetModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
      'qwen/qwen-2.5-72b-instruct',
    ],
    keyPlaceholder: 'gsk_... or sk-...',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote:
      'Works with Groq, Together, custom HTTPS CORS proxies, or any OpenAI-compatible /v1 endpoint and custom Model ID.',
  },
};

export function getProviderMeta(provider: AiProviderId): AiProviderMetadata {
  return AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
}

export function normalizeBaseUrl(rawUrl: string | undefined | null, fallback = ''): string {
  const cleaned = (rawUrl || '').trim().replace(/\/+$/, '');
  return cleaned || fallback;
}

export function validateProviderBaseUrl(
  rawUrl: string,
  required = false,
): {valid: boolean; reason?: string; normalized: string} {
  const cleaned = normalizeBaseUrl(rawUrl);
  if (!cleaned) {
    if (required) {
      return {
        valid: false,
        reason: 'Please enter a valid HTTPS API Base URL (e.g. https://api.groq.com/openai/v1).',
        normalized: '',
      };
    }
    return {valid: true, normalized: ''};
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return {
      valid: false,
      reason: 'Base URL must be a valid URL starting with https://.',
      normalized: cleaned,
    };
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return {
      valid: false,
      reason: 'API Base URL must use https:// (or http://localhost for local endpoints).',
      normalized: cleaned,
    };
  }

  return {valid: true, normalized: cleaned};
}

export function validateProviderApiKey(
  provider: AiProviderId,
  apiKey: string,
  baseUrl?: string,
): {valid: boolean; reason?: string} {
  const trimmed = (apiKey || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      reason: `Please paste your personal ${getProviderMeta(provider).shortName} API key.`,
    };
  }
  if (/\s/.test(trimmed)) {
    return {valid: false, reason: 'API key cannot contain spaces or line breaks.'};
  }

  if (provider === 'gemini') {
    if (!trimmed.startsWith('AIza')) {
      return {
        valid: false,
        reason:
          'Gemini API keys must start with "AIza". Copy your full key from Google AI Studio.',
      };
    }
    if (trimmed.length < 24) {
      return {
        valid: false,
        reason:
          'API key appears too short. Gemini API keys are typically 39 characters starting with AIza.',
      };
    }
  } else if (provider === 'claude') {
    if (!trimmed.startsWith('sk-ant-') && trimmed.length < 20) {
      return {
        valid: false,
        reason: 'Anthropic Claude API keys usually start with "sk-ant-" and are longer.',
      };
    }
  } else if (provider === 'openai') {
    if (!trimmed.startsWith('sk-') && trimmed.length < 20) {
      return {
        valid: false,
        reason: 'OpenAI API keys must start with "sk-".',
      };
    }
  } else if (provider === 'openrouter') {
    if (!trimmed.startsWith('sk-or-') && trimmed.length < 16) {
      return {
        valid: false,
        reason: 'OpenRouter keys usually start with "sk-or-".',
      };
    }
  } else {
    if (trimmed.length < 8) {
      return {valid: false, reason: 'API key appears too short.'};
    }
  }

  if (provider === 'custom') {
    const urlCheck = validateProviderBaseUrl(baseUrl || '', true);
    if (!urlCheck.valid) {
      return {valid: false, reason: urlCheck.reason};
    }
  } else if (baseUrl && baseUrl.trim()) {
    const urlCheck = validateProviderBaseUrl(baseUrl, false);
    if (!urlCheck.valid) {
      return {valid: false, reason: urlCheck.reason};
    }
  }

  return {valid: true};
}

export function isAudioCapableModel(provider: AiProviderId, modelId?: string): boolean {
  const cleanModel = (modelId || '').trim().toLowerCase();
  if (provider === 'gemini') {
    return true;
  }
  if (provider === 'openai') {
    return cleanModel.includes('-audio') || cleanModel.includes('audio-preview');
  }
  if (provider === 'openrouter') {
    return cleanModel.startsWith('google/gemini-') || cleanModel.includes('-audio');
  }
  return false;
}

export function describeProviderAcousticCapability(
  provider: AiProviderId,
  modelId?: string,
): {
  supportsRawAudio: boolean;
  modeLabel: string;
  detail: string;
} {
  const meta = getProviderMeta(provider);
  const rawAudio = isAudioCapableModel(provider, modelId);
  if (rawAudio) {
    return {
      supportsRawAudio: true,
      modeLabel: 'Raw Audio Listening + DSP',
      detail: `${meta.shortName} (${modelId || meta.defaultModelId}) listens directly to raw PCM audio alongside frame-level DSP crack/breath/constancy telemetry.`,
    };
  }
  return {
    supportsRawAudio: false,
    modeLabel: 'Acoustic DSP-Guided',
    detail: `${meta.shortName} (${modelId || meta.defaultModelId}) coaches from frame-by-frame WebAudio crack, dropout, breath-tail, and constancy telemetry (add a Gemini or gpt-4o-audio key for direct audio listening).`,
  };
}

