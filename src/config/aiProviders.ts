export type AiProviderId = 'gemini' | 'claude' | 'openai' | 'openrouter' | 'groq' | 'custom';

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
  keyFormatHint: string;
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
  'groq',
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
    keyFormatHint: 'Starts with "AIza" (Google AI Studio key)',
    supportsAudioInput: true,
    supportsNativeTts: true,
    supportsModelDiscovery: true,
    corsNote: 'Connects directly from your browser to Google AI Studio over HTTPS.',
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
    keyFormatHint: 'Starts with "sk-ant-" (Anthropic Console key)',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote:
      'Connects to Anthropic Messages over HTTPS (or enter an HTTPS proxy address if blocked by your network).',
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
    keyFormatHint: 'Starts with "sk-" or "sk-proj-" (OpenAI Platform key)',
    supportsAudioInput: false,
    supportsNativeTts: true,
    supportsModelDiscovery: false,
    corsNote: 'Connects to OpenAI Chat & Speech endpoints, or set a custom HTTPS proxy URL.',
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
    keyFormatHint: 'Starts with "sk-or-" (OpenRouter API key)',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote: 'Supports 100+ hosted models directly from the browser via OpenRouter.',
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    keyPortalUrl: 'https://console.groq.com/keys',
    keyPortalLabel: 'Get Groq API Key',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    endpointDisplay: 'https://api.groq.com/openai/v1',
    defaultModelId: 'llama-3.3-70b-versatile',
    presetModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
      'qwen/qwen-2.5-72b-instruct',
    ],
    keyPlaceholder: 'gsk_...',
    keyFormatHint: 'Starts with "gsk_" (Groq Console key)',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote: 'Connects directly to Groq ultra-fast inference over HTTPS.',
  },
  custom: {
    id: 'custom',
    name: 'Custom API (OpenAI-Compatible)',
    shortName: 'Custom API',
    keyPortalUrl: 'https://platform.openai.com/api-keys',
    keyPortalLabel: 'Provider Docs / Keys',
    defaultBaseUrl: '',
    endpointDisplay: 'Your custom HTTPS /v1 endpoint URL',
    defaultModelId: 'gpt-4o-mini',
    presetModels: [
      'gpt-4o-mini',
      'llama-3.3-70b-versatile',
      'mistral-large-latest',
      'qwen-2.5-72b-instruct',
    ],
    keyPlaceholder: 'sk-... or provider token',
    keyFormatHint: 'Bearer token or API key issued by your custom endpoint',
    supportsAudioInput: false,
    supportsNativeTts: false,
    supportsModelDiscovery: false,
    corsNote:
      'Works with Together, Fireworks, local Ollama/LM Studio, or any OpenAI-compatible HTTPS /v1 endpoint.',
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
        reason: 'Please enter a valid HTTPS API endpoint URL (for example, https://your-host.com/v1).',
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
      reason: 'Endpoint URL must be a valid web address starting with https://.',
      normalized: cleaned,
    };
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return {
      valid: false,
      reason: 'API endpoint URL must use https:// (or http://localhost for local tools).',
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
  const meta = getProviderMeta(provider);
  if (!trimmed) {
    return {
      valid: false,
      reason: `Please paste your personal ${meta.shortName} API key.`,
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
          'Gemini API keys start with "AIza". Copy your full key from Google AI Studio.',
      };
    }
    if (trimmed.length < 24) {
      return {
        valid: false,
        reason:
          'This Gemini key looks too short. Gemini keys usually start with "AIza" and are around 39 characters.',
      };
    }
  } else {
    if (trimmed.startsWith('AIza')) {
      return {
        valid: false,
        reason: `That looks like a Google Gemini key ("AIza..."). Switch to the Gemini tab or enter your ${meta.shortName} key (${meta.keyFormatHint}).`,
      };
    }
    if (provider === 'claude') {
      if (!trimmed.startsWith('sk-ant-') && trimmed.length < 20) {
        return {
          valid: false,
          reason: 'Anthropic Claude API keys start with "sk-ant-".',
        };
      }
    } else if (provider === 'openai') {
      if (!trimmed.startsWith('sk-') && trimmed.length < 20) {
        return {
          valid: false,
          reason: 'OpenAI API keys start with "sk-" or "sk-proj-".',
        };
      }
    } else if (provider === 'openrouter') {
      if (!trimmed.startsWith('sk-or-') && trimmed.length < 16) {
        return {
          valid: false,
          reason: 'OpenRouter API keys start with "sk-or-".',
        };
      }
    } else if (provider === 'groq') {
      if (!trimmed.startsWith('gsk_') && trimmed.length < 20) {
        return {
          valid: false,
          reason: 'Groq API keys start with "gsk_".',
        };
      }
    } else if (trimmed.length < 8) {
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

