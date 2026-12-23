import {tKey} from '../utils/i18n';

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
    name: 'Google Gemini',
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
    keyFormatHint: 'Starts with "AIza" (Google Gemini API key)',
    supportsAudioInput: true,
    supportsNativeTts: true,
    supportsModelDiscovery: true,
    corsNote: 'Connects directly from your browser to Google Gemini over HTTPS.',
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

export function getLocalizedProviderMeta(
  provider: AiProviderId,
  uiLanguage = 'English',
): AiProviderMetadata {
  const base = getProviderMeta(provider);
  const p = base.id;
  return {
    ...base,
    name: tKey(uiLanguage, `settings.providers.${p}.name`, undefined, base.name),
    shortName: tKey(uiLanguage, `settings.providers.${p}.shortName`, undefined, base.shortName),
    keyPortalLabel: tKey(uiLanguage, `settings.providers.${p}.keyPortalLabel`, undefined, base.keyPortalLabel),
    keyFormatHint: tKey(uiLanguage, `settings.providers.${p}.keyFormatHint`, undefined, base.keyFormatHint),
    corsNote: tKey(uiLanguage, `settings.providers.${p}.corsNote`, undefined, base.corsNote),
    endpointDisplay:
      p === 'custom'
        ? tKey(uiLanguage, 'settings.providers.custom.endpointDisplay', undefined, base.endpointDisplay)
        : base.endpointDisplay,
    keyPlaceholder:
      p === 'custom'
        ? tKey(uiLanguage, 'settings.providers.custom.keyPlaceholder', undefined, base.keyPlaceholder)
        : base.keyPlaceholder,
  };
}

export function normalizeBaseUrl(rawUrl: string | undefined | null, fallback = ''): string {
  const cleaned = (rawUrl || '').trim().replace(/\/+$/, '');
  return cleaned || fallback;
}

export function validateProviderBaseUrl(
  rawUrl: string,
  required = false,
  uiLanguage = 'English',
): {valid: boolean; reason?: string; normalized: string} {
  const cleaned = normalizeBaseUrl(rawUrl);
  if (!cleaned) {
    if (required) {
      return {
        valid: false,
        reason: tKey(uiLanguage, 'settings.providers.validation.urlRequired'),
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
      reason: tKey(uiLanguage, 'settings.providers.validation.urlInvalidWeb'),
      normalized: cleaned,
    };
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return {
      valid: false,
      reason: tKey(uiLanguage, 'settings.providers.validation.urlMustBeHttps'),
      normalized: cleaned,
    };
  }

  return {valid: true, normalized: cleaned};
}

export function validateProviderApiKey(
  provider: AiProviderId,
  apiKey: string,
  baseUrl?: string,
  uiLanguage = 'English',
): {valid: boolean; reason?: string} {
  const trimmed = (apiKey || '').trim();
  const meta = getLocalizedProviderMeta(provider, uiLanguage);
  if (!trimmed) {
    return {
      valid: false,
      reason: tKey(uiLanguage, 'settings.providers.validation.pastePersonalKey', {provider: meta.shortName}),
    };
  }
  if (/\s/.test(trimmed)) {
    return {valid: false, reason: tKey(uiLanguage, 'settings.providers.validation.noWhitespace')};
  }

  if (provider === 'gemini') {
    if (!trimmed.startsWith('AIza')) {
      return {
        valid: false,
        reason: tKey(uiLanguage, 'settings.providers.validation.geminiPrefix'),
      };
    }
    if (trimmed.length < 24) {
      return {
        valid: false,
        reason: tKey(uiLanguage, 'settings.providers.validation.geminiShort'),
      };
    }
  } else {
    if (trimmed.startsWith('AIza')) {
      return {
        valid: false,
        reason: tKey(uiLanguage, 'settings.providers.validation.geminiWrongTab', {
          provider: meta.shortName,
          hint: meta.keyFormatHint,
        }),
      };
    }
    if (provider === 'claude') {
      if (!trimmed.startsWith('sk-ant-') && trimmed.length < 20) {
        return {
          valid: false,
          reason: tKey(uiLanguage, 'settings.providers.validation.claudePrefix'),
        };
      }
    } else if (provider === 'openai') {
      if (!trimmed.startsWith('sk-') && trimmed.length < 20) {
        return {
          valid: false,
          reason: tKey(uiLanguage, 'settings.providers.validation.openaiPrefix'),
        };
      }
    } else if (provider === 'openrouter') {
      if (!trimmed.startsWith('sk-or-') && trimmed.length < 16) {
        return {
          valid: false,
          reason: tKey(uiLanguage, 'settings.providers.validation.openrouterPrefix'),
        };
      }
    } else if (provider === 'groq') {
      if (!trimmed.startsWith('gsk_') && trimmed.length < 20) {
        return {
          valid: false,
          reason: tKey(uiLanguage, 'settings.providers.validation.groqPrefix'),
        };
      }
    } else if (trimmed.length < 8) {
      return {valid: false, reason: tKey(uiLanguage, 'settings.providers.validation.keyTooShort')};
    }
  }

  if (provider === 'custom') {
    const urlCheck = validateProviderBaseUrl(baseUrl || '', true, uiLanguage);
    if (!urlCheck.valid) {
      return {valid: false, reason: urlCheck.reason};
    }
  } else if (baseUrl && baseUrl.trim()) {
    const urlCheck = validateProviderBaseUrl(baseUrl, false, uiLanguage);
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
  uiLanguage = 'English',
): {
  supportsRawAudio: boolean;
  modeLabel: string;
  detail: string;
} {
  const meta = getLocalizedProviderMeta(provider, uiLanguage);
  const rawAudio = isAudioCapableModel(provider, modelId);
  const resolvedModel = modelId || meta.defaultModelId;
  if (rawAudio) {
    return {
      supportsRawAudio: true,
      modeLabel: tKey(uiLanguage, 'settings.providers.capability.rawAudioTitle'),
      detail: tKey(uiLanguage, 'settings.providers.capability.rawAudioDetail', {
        provider: meta.shortName,
        model: resolvedModel,
      }),
    };
  }
  return {
    supportsRawAudio: false,
    modeLabel: tKey(uiLanguage, 'settings.providers.capability.dspGuidedTitle'),
    detail: tKey(uiLanguage, 'settings.providers.capability.dspGuidedDetail', {
      provider: meta.shortName,
      model: resolvedModel,
    }),
  };
}

