import React, {useRef, useState} from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AI_PROVIDER_ORDER,
  getLocalizedProviderMeta,
  getProviderMeta,
  normalizeBaseUrl,
  validateProviderBaseUrl,
  type AiProviderId,
} from '../config/aiProviders';
import {
  clearAiProviderSlot,
  getStoredAiStudioConfig,
  maskByokKey,
  saveAiProviderSlot,
  setActiveAiProvider,
  updateAiProviderPreferences,
  validateProviderConfigInput,
  type AiProviderVerificationStatus,
  type StoredAiStudioConfig,
} from '../utils/gateAndStorage';
import {formatCalmVerificationError} from '../services/aiProviderEngine';
import {testAiProviderConnection} from '../services/geminiClient';
import {
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  type UiMessage,
} from '../utils/i18n';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';
import {getCardTypography} from '../utils/cosmicTypography';

interface AiProviderVaultProps {
  uiLanguage?: string;
  onConfigUpdated: (geminiKey: string) => void;
  compact?: boolean;
}

interface ProviderDraft {
  apiKey: string;
  modelId: string;
  baseUrl: string;
}

interface VerificationBannerState {
  status: 'verifying' | 'verified' | 'unverified' | 'saved_locally' | 'cleared';
  providerId: AiProviderId;
  modelId: string;
  detail: UiMessage;
}

function buildInitialDrafts(store: StoredAiStudioConfig): Record<AiProviderId, ProviderDraft> {
  return Object.fromEntries(
    AI_PROVIDER_ORDER.map((id) => {
      const m = getProviderMeta(id);
      const slot = store.providers[id];
      return [
        id,
        {
          apiKey: slot?.apiKey || '',
          modelId: slot?.modelId || m.defaultModelId,
          baseUrl: slot?.baseUrl ?? m.defaultBaseUrl,
        },
      ];
    }),
  ) as Record<AiProviderId, ProviderDraft>;
}

function buildBannerFromSlot(
  provider: AiProviderId,
  store: StoredAiStudioConfig,
  uiLanguage = 'English',
): VerificationBannerState | null {
  const slot = store.providers[provider];
  const meta = getProviderMeta(provider);
  const locMeta = getLocalizedProviderMeta(provider, uiLanguage);
  const status: AiProviderVerificationStatus = slot?.verificationStatus || 'none';
  if (status === 'verified' && slot?.apiKey?.trim()) {
    const model = slot.modelId || meta.defaultModelId;
    return {
      status: 'verified',
      providerId: provider,
      modelId: model,
      detail: msg('settings.vault.bannerVerifiedDesc', {
        provider: locMeta.shortName,
        model,
      }),
    };
  }
  if (status === 'saved_locally' && slot?.apiKey?.trim()) {
    const model = slot.modelId || meta.defaultModelId;
    return {
      status: 'saved_locally',
      providerId: provider,
      modelId: model,
      detail: msg('settings.vault.bannerSavedLocalDesc', {
        provider: locMeta.shortName,
        model,
      }),
    };
  }
  if (status === 'unverified') {
    return {
      status: 'unverified',
      providerId: provider,
      modelId: slot?.modelId || meta.defaultModelId,
      detail:
        slot?.verificationMessage ||
        msg('settings.vault.bannerUnverifiedDesc', {provider: locMeta.shortName}),
    };
  }
  return null;
}

export const AiProviderVault: React.FC<AiProviderVaultProps> = ({
  uiLanguage = 'English',
  onConfigUpdated,
  compact = false,
}) => {
  const t = getUiStrings(uiLanguage);
  const statusTypo = getCardTypography('settings', 7);
  const formTypo = getCardTypography('settings', 8);

  const initialStore = getStoredAiStudioConfig();
  const [vault, setVault] = useState<StoredAiStudioConfig>(initialStore);
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(initialStore.activeProvider);
  const draftsRef = useRef<Record<AiProviderId, ProviderDraft>>(buildInitialDrafts(initialStore));

  const [draftKey, setDraftKey] = useState(
    () => draftsRef.current[initialStore.activeProvider]?.apiKey || '',
  );
  const [draftModel, setDraftModel] = useState(
    () =>
      draftsRef.current[initialStore.activeProvider]?.modelId ||
      getProviderMeta(initialStore.activeProvider).defaultModelId,
  );
  const [draftBaseUrl, setDraftBaseUrl] = useState(
    () =>
      draftsRef.current[initialStore.activeProvider]?.baseUrl ??
      getProviderMeta(initialStore.activeProvider).defaultBaseUrl,
  );
  const [showKey, setShowKey] = useState(false);
  const [validationError, setValidationError] = useState<UiMessage>(null);
  const [clipboardHint, setClipboardHint] = useState<UiMessage>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [customModelMode, setCustomModelMode] = useState<boolean>(() => {
    const p = initialStore.activeProvider;
    const m = draftsRef.current[p]?.modelId || getProviderMeta(p).defaultModelId;
    return !getProviderMeta(p).presetModels.includes(m.trim());
  });
  const [bannerState, setBannerState] = useState<VerificationBannerState | null>(() =>
    buildBannerFromSlot(initialStore.activeProvider, initialStore, uiLanguage),
  );

  const CUSTOM_MODEL_OPTION = '__custom__';
  const showCustomModelInput = customModelMode || selectedProvider === 'custom';

  const meta = getProviderMeta(selectedProvider);
  const locMeta = getLocalizedProviderMeta(selectedProvider, uiLanguage);
  const currentSlot = vault.providers[selectedProvider];
  const hasSavedKeyForTab = Boolean(currentSlot?.apiKey?.trim());
  const isTabActiveProvider = vault.activeProvider === selectedProvider;

  const commitDraftToRef = (
    provider: AiProviderId,
    next: Partial<ProviderDraft>,
  ) => {
    draftsRef.current[provider] = {
      ...draftsRef.current[provider],
      ...next,
    };
  };

  const handleSelectProviderTab = (provider: AiProviderId) => {
    commitDraftToRef(selectedProvider, {
      apiKey: draftKey,
      modelId: draftModel,
      baseUrl: draftBaseUrl,
    });

    const updatedStore = setActiveAiProvider(provider);
    setVault(updatedStore);
    setSelectedProvider(provider);

    const nextMeta = getProviderMeta(provider);
    const savedSlot = updatedStore.providers[provider];
    const rememberedDraft = draftsRef.current[provider];

    const resolvedKey = savedSlot?.apiKey || rememberedDraft?.apiKey || '';
    const resolvedModel =
      savedSlot?.modelId || rememberedDraft?.modelId || nextMeta.defaultModelId;
    const resolvedBaseUrl =
      savedSlot?.baseUrl !== undefined
        ? savedSlot.baseUrl
        : rememberedDraft?.baseUrl ?? nextMeta.defaultBaseUrl;

    draftsRef.current[provider] = {
      apiKey: resolvedKey,
      modelId: resolvedModel,
      baseUrl: resolvedBaseUrl,
    };

    setDraftKey(resolvedKey);
    setDraftModel(resolvedModel);
    setDraftBaseUrl(resolvedBaseUrl);
    setCustomModelMode(!nextMeta.presetModels.includes(resolvedModel.trim()));
    setValidationError(null);
    setClipboardHint(null);
    setBannerState(buildBannerFromSlot(provider, updatedStore, uiLanguage));
    onConfigUpdated(updatedStore.providers.gemini.apiKey);
  };

  const handleModelChange = (nextModel: string, persistPref = false) => {
    setDraftModel(nextModel);
    commitDraftToRef(selectedProvider, {modelId: nextModel});
    setValidationError(null);
    if (persistPref) {
      const updated = updateAiProviderPreferences(selectedProvider, {
        modelId: nextModel.trim() || meta.defaultModelId,
      });
      setVault(updated);
    }
  };

  const handleBaseUrlChange = (nextUrl: string) => {
    setDraftBaseUrl(nextUrl);
    commitDraftToRef(selectedProvider, {baseUrl: nextUrl});
    setValidationError(null);
  };

  const handlePasteFromClipboard = async () => {
    setValidationError(null);
    setClipboardHint(null);
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardHint(msg('ui.clipboardBlockedHint'));
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.trim();
      if (!cleaned) {
        setClipboardHint(msg('ui.clipboardBlockedHint'));
        return;
      }
      setDraftKey(cleaned);
      commitDraftToRef(selectedProvider, {apiKey: cleaned});
    } catch {
      setClipboardHint(msg('ui.clipboardBlockedHint'));
    }
  };

  const validateCurrentInputs = (keyCandidate: string): boolean => {
    const baseCheck = validateProviderBaseUrl(
      draftBaseUrl || meta.defaultBaseUrl,
      selectedProvider === 'custom',
      uiLanguage,
    );
    if (!baseCheck.valid) {
      setValidationError(baseCheck.reason || msg('settings.vault.enterValidUrl'));
      return false;
    }
    const keyCheck = validateProviderConfigInput(
      selectedProvider,
      keyCandidate,
      draftModel,
      baseCheck.normalized || meta.defaultBaseUrl,
      uiLanguage,
    );
    if (!keyCheck.valid) {
      setValidationError(
        keyCheck.reason || msg('settings.vault.checkKeyFormat', {provider: locMeta.shortName}),
      );
      return false;
    }
    return true;
  };

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setClipboardHint(null);

    const keyCandidate = draftKey.trim() || currentSlot?.apiKey?.trim() || '';
    if (!validateCurrentInputs(keyCandidate)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    setIsTesting(true);
    setBannerState({
      status: 'verifying',
      providerId: selectedProvider,
      modelId: cleanModel,
      detail: msg('settings.vault.checkingModel', {
        provider: locMeta.shortName,
        model: cleanModel,
      }),
    });

    try {
      const res = await testAiProviderConnection({
        provider: selectedProvider,
        apiKey: keyCandidate,
        modelId: cleanModel,
        baseUrl: cleanBase,
      });
      const verifiedModel = res.model || cleanModel;
      const updated = saveAiProviderSlot(selectedProvider, {
        apiKey: keyCandidate,
        modelId: verifiedModel,
        baseUrl: cleanBase,
        makeActive: true,
        verificationStatus: 'verified',
        verificationMessage: tKey(uiLanguage, 'settings.vault.statusVerifiedWith', {
          model: verifiedModel,
        }),
      });
      draftsRef.current[selectedProvider] = {
        apiKey: updated.providers[selectedProvider].apiKey,
        modelId: updated.providers[selectedProvider].modelId,
        baseUrl: updated.providers[selectedProvider].baseUrl,
      };
      setVault(updated);
      setDraftKey(updated.providers[selectedProvider].apiKey);
      setDraftModel(updated.providers[selectedProvider].modelId);
      setDraftBaseUrl(updated.providers[selectedProvider].baseUrl);
      onConfigUpdated(updated.providers.gemini.apiKey);
      setBannerState({
        status: 'verified',
        providerId: selectedProvider,
        modelId: verifiedModel,
        detail: msg('settings.vault.detailVerifiedActive', {
          provider: locMeta.shortName,
          model: verifiedModel,
        }),
      });
    } catch (err) {
      console.error(`[VoiceForge] Provider verification failed for ${selectedProvider}:`, err);
      const calmMessage = formatCalmVerificationError(selectedProvider, err, uiLanguage);
      const updated = updateAiProviderPreferences(selectedProvider, {
        modelId: cleanModel,
        baseUrl: cleanBase,
        verificationStatus: 'unverified',
        verificationMessage: calmMessage,
      });
      setVault(updated);
      setBannerState({
        status: 'unverified',
        providerId: selectedProvider,
        modelId: cleanModel,
        detail: calmMessage,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveWithoutVerify = () => {
    setValidationError(null);
    setClipboardHint(null);

    const keyCandidate = draftKey.trim();
    if (!validateCurrentInputs(keyCandidate)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    const updated = saveAiProviderSlot(selectedProvider, {
      apiKey: keyCandidate,
      modelId: cleanModel,
      baseUrl: cleanBase,
      makeActive: true,
      verificationStatus: 'saved_locally',
      verificationMessage: tKey(uiLanguage, 'settings.vault.statusSavedMasked', {
        masked: maskByokKey(keyCandidate),
      }),
    });
    draftsRef.current[selectedProvider] = {
      apiKey: updated.providers[selectedProvider].apiKey,
      modelId: updated.providers[selectedProvider].modelId,
      baseUrl: updated.providers[selectedProvider].baseUrl,
    };
    setVault(updated);
    setDraftKey(updated.providers[selectedProvider].apiKey);
    setDraftModel(updated.providers[selectedProvider].modelId);
    setDraftBaseUrl(updated.providers[selectedProvider].baseUrl);
    onConfigUpdated(updated.providers.gemini.apiKey);
    setBannerState({
      status: 'saved_locally',
      providerId: selectedProvider,
      modelId: cleanModel,
      detail: msg('settings.vault.detailSavedLocal', {
        provider: locMeta.shortName,
        model: cleanModel,
        masked: maskByokKey(keyCandidate),
      }),
    });
  };

  const handleActivateSavedSlot = () => {
    const updated = setActiveAiProvider(selectedProvider);
    setVault(updated);
    onConfigUpdated(updated.providers.gemini.apiKey);
    setBannerState(buildBannerFromSlot(selectedProvider, updated, uiLanguage));
  };

  const handleRemoveKey = () => {
    const updated = clearAiProviderSlot(selectedProvider);
    setVault(updated);
    setDraftKey('');
    draftsRef.current[selectedProvider] = {
      ...draftsRef.current[selectedProvider],
      apiKey: '',
    };
    setValidationError(null);
    setClipboardHint(null);
    onConfigUpdated(updated.providers.gemini.apiKey);
    setBannerState({
      status: 'cleared',
      providerId: selectedProvider,
      modelId: draftModel || meta.defaultModelId,
      detail: msg('settings.vault.detailRemoved', {provider: locMeta.shortName}),
    });
  };

  const activeEndpointPreview =
    normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl) || locMeta.endpointDisplay;

  return (
    <div className="space-y-4">
      {/* Provider Tabs */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-200">{t.aiProviderLabel}</span>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t.aiProviderLabel}>
          {AI_PROVIDER_ORDER.map((id) => {
            const pMeta = getLocalizedProviderMeta(id, uiLanguage);
            const hasKey = Boolean(vault.providers[id]?.apiKey?.trim());
            const isVerified =
              hasKey && vault.providers[id]?.verificationStatus === 'verified';
            const isSelected = selectedProvider === id;
            const isActive = vault.activeProvider === id && hasKey;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`provider-tab-${id}`}
                onClick={() => handleSelectProviderTab(id)}
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                  isSelected
                    ? 'border-amber-300 bg-amber-400 vf-font-montserrat text-slate-950 font-extrabold shadow-sm'
                    : 'border-slate-600/80 bg-[#0B101B] vf-font-poppins text-slate-100 hover:bg-[#141C2E] hover:text-white hover:border-slate-400 font-semibold'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isVerified
                      ? 'bg-emerald-500'
                      : hasKey
                        ? 'bg-amber-400'
                        : isSelected
                          ? 'bg-slate-950/40'
                          : 'bg-slate-500'
                  }`}
                />
                <span>{pMeta.shortName}</span>
                {isActive && (
                  <span className="text-[10px] font-mono opacity-90">★</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Provider Summary + Get Key CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-[#090E18] p-3.5">
        <div className="space-y-1 min-w-0">
          <div
            data-testid="byok-status-badge"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold w-fit ${statusTypo.titleClass} ${
              hasSavedKeyForTab
                ? currentSlot?.verificationStatus === 'verified'
                  ? 'border-emerald-400/60 bg-emerald-950/90 text-emerald-100'
                  : 'border-amber-400/60 bg-amber-950/90 text-amber-100'
                : 'border-slate-600 bg-[#0D1322] text-slate-100'
            }`}
          >
            {hasSavedKeyForTab ? (
              <>
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>
                  {locMeta.shortName}{' '}
                  {currentSlot?.verificationStatus === 'verified'
                    ? tKey(uiLanguage, 'settings.vault.statusVerifiedSaved')
                    : tKey(uiLanguage, 'settings.vault.statusSavedLocally')}{' '}
                  · {maskByokKey(currentSlot.apiKey)}
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300" />
                <span>
                  {locMeta.shortName}: {t.byokStatusMissing}
                </span>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-300 break-all">
            {tKey(uiLanguage, 'settings.vault.activeContext')}{' '}
            <strong className="text-white">{locMeta.name}</strong>{' '}
            {tKey(uiLanguage, 'settings.vault.endpointPrefix')}{' '}
            <span className="font-mono text-amber-200">{activeEndpointPreview}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasSavedKeyForTab && !isTabActiveProvider && (
            <button
              type="button"
              onClick={handleActivateSavedSlot}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-950/80 hover:bg-emerald-900 px-3 py-1.5 text-xs font-semibold vf-font-montserrat text-emerald-100"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {tKey(uiLanguage, 'settings.vault.setBadge')} {locMeta.shortName}{' '}
                {tKey(uiLanguage, 'settings.vault.activeBadge')}
              </span>
            </button>
          )}

          <a
            href={meta.keyPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="get-ai-api-key-link"
            className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-extrabold vf-font-montserrat text-slate-950 transition-colors whitespace-nowrap"
          >
            <span>{locMeta.keyPortalLabel}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>

      {/* Form: API Key + Model ID + Base URL */}
      <form
        onSubmit={(e) => void handleTestAndSave(e)}
        className="rounded-xl border border-slate-700/80 bg-[#090E18] p-4 space-y-4"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`byok-key-${selectedProvider}`}
              className={`text-xs sm:text-sm font-bold text-white ${formTypo.titleClass}`}
            >
              {locMeta.name} — {t.byokInputLabel}
            </label>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="min-h-[32px] inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-[#05080F] hover:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-amber-200 transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.pasteFromClipboardBtn}</span>
            </button>
          </div>

          <div className="relative">
            <input
              id={`byok-key-${selectedProvider}`}
              name="apiKey"
              type={showKey ? 'text' : 'password'}
              value={draftKey}
              onChange={(e) => {
                const nextVal = e.target.value;
                setDraftKey(nextVal);
                commitDraftToRef(selectedProvider, {apiKey: nextVal});
                setValidationError(null);
              }}
              placeholder={locMeta.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-lg border border-slate-600 bg-[#05080F] ps-3.5 pe-11 text-sm font-mono text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? t.hideKeyLbl : t.showKeyLbl}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div
            data-testid="provider-key-format-hint"
            className="inline-flex items-center gap-1.5 text-xs text-slate-200"
          >
            <Info className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              {tKey(uiLanguage, 'settings.vault.expectedFormat')}{' '}
              <strong className="text-amber-200">{locMeta.keyFormatHint}</strong>
            </span>
          </div>
        </div>

        {/* Model Selector + Endpoint URL */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor={`model-id-${selectedProvider}`}
              className="block text-xs font-semibold text-slate-100"
            >
              {tKey(uiLanguage, 'settings.vault.modelIdWithProvider', {
                label: t.modelIdLabel,
                provider: locMeta.shortName,
              })}
            </label>
            <select
              id={`model-id-${selectedProvider}`}
              name="modelId"
              aria-label={tKey(uiLanguage, 'settings.vault.modelIdWithProvider', {
                label: t.modelIdLabel,
                provider: locMeta.shortName,
              })}
              value={
                customModelMode
                  ? CUSTOM_MODEL_OPTION
                  : meta.presetModels.includes(draftModel.trim())
                    ? draftModel.trim()
                    : meta.defaultModelId
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === CUSTOM_MODEL_OPTION) {
                  setCustomModelMode(true);
                  return;
                }
                setCustomModelMode(false);
                handleModelChange(val, true);
              }}
              className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] px-3 text-xs font-mono text-white focus:border-amber-400 focus:outline-none"
            >
              {meta.presetModels.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
              <option value={CUSTOM_MODEL_OPTION}>
                {tKey(uiLanguage, 'settings.vault.customModelOption')}
              </option>
            </select>
            {showCustomModelInput && (
              <input
                id={`custom-model-id-${selectedProvider}`}
                name="customModelId"
                type="text"
                value={draftModel}
                onChange={(e) => handleModelChange(e.target.value, false)}
                onBlur={() => handleModelChange(draftModel, true)}
                placeholder={tKey(uiLanguage, 'settings.vault.enterCustomModelPlaceholder', {
                  provider: locMeta.shortName,
                })}
                aria-label={tKey(uiLanguage, 'settings.vault.customModelAria', {
                  provider: locMeta.shortName,
                  label: t.modelIdLabel,
                })}
                spellCheck={false}
                className="w-full min-h-[38px] rounded-lg border border-amber-400/60 bg-[#05080F] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none"
              />
            )}
            <div className="flex flex-wrap gap-1.5 pt-0.5" data-testid="provider-model-presets">
              {meta.presetModels.map((preset) => {
                const isSelectedPreset = !customModelMode && draftModel.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={isSelectedPreset}
                    onClick={() => {
                      setCustomModelMode(false);
                      handleModelChange(preset, true);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                      isSelectedPreset
                        ? 'border-amber-300 bg-amber-400 text-slate-950 font-bold shadow-sm'
                        : 'border-slate-600/80 bg-[#05080F] text-slate-200 hover:border-slate-400 hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`base-url-${selectedProvider}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100"
            >
              <Globe className="w-3.5 h-3.5 text-amber-300" />
              <span>{t.baseUrlLabel}</span>
            </label>
            <input
              id={`base-url-${selectedProvider}`}
              name="baseUrl"
              type="url"
              value={draftBaseUrl}
              onChange={(e) => handleBaseUrlChange(e.target.value)}
              onBlur={() => {
                const updated = updateAiProviderPreferences(selectedProvider, {
                  baseUrl: draftBaseUrl,
                });
                setVault(updated);
              }}
              placeholder={meta.defaultBaseUrl || 'https://your-endpoint.com/v1'}
              spellCheck={false}
              className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
            />
            <p className="text-xs text-slate-300 leading-snug">{locMeta.corsNote}</p>
          </div>
        </div>

        {clipboardHint && (
          <p className="text-xs font-medium text-amber-200">
            {resolveUiMessage(uiLanguage, clipboardHint)}
          </p>
        )}
        {validationError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-400/60 bg-rose-950/90 px-3.5 py-2.5 text-xs font-medium text-rose-100"
          >
            {resolveUiMessage(uiLanguage, validationError)}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={isTesting}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs sm:text-sm font-extrabold vf-font-montserrat text-slate-950 disabled:opacity-70 transition-colors"
          >
            {isTesting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.testingKeyBtn}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.testAndSaveKeyBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isTesting}
            onClick={handleSaveWithoutVerify}
            className="min-h-[42px] rounded-lg border border-slate-600 bg-[#05080F] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60 transition-colors"
          >
            {t.saveOfflineBtn}
          </button>

          {hasSavedKeyForTab && (
            <button
              type="button"
              disabled={isTesting}
              onClick={handleRemoveKey}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-rose-400/60 bg-rose-950/80 hover:bg-rose-900 px-3.5 py-2 text-xs font-semibold text-rose-100 disabled:opacity-60 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.removeKeyBtn}</span>
            </button>
          )}
        </div>

        {/* Unmistakable Verification Status Banner */}
        {bannerState && (
          <div
            role="status"
            data-testid="api-test-badge"
            className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${
              bannerState.status === 'verified'
                ? 'border-emerald-400/70 bg-emerald-950/95 text-emerald-50'
                : bannerState.status === 'unverified'
                  ? 'border-rose-400/70 bg-rose-950/95 text-rose-50'
                  : bannerState.status === 'saved_locally' || bannerState.status === 'verifying'
                    ? 'border-amber-400/70 bg-amber-950/95 text-amber-50'
                    : 'border-slate-600 bg-[#0D1322] text-slate-100'
            }`}
          >
            {bannerState.status === 'verifying' ? (
              <Loader2 className="w-4 h-4 mt-0.5 shrink-0 animate-spin text-amber-300" />
            ) : bannerState.status === 'verified' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />
            ) : bannerState.status === 'unverified' ? (
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-rose-300" />
            ) : (
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" />
            )}

            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide">
                  {bannerState.status === 'verifying'
                    ? tKey(uiLanguage, 'settings.vault.verifyingKey')
                    : bannerState.status === 'verified'
                      ? tKey(uiLanguage, 'settings.vault.statusVerifiedSaved')
                      : bannerState.status === 'unverified'
                        ? tKey(uiLanguage, 'settings.vault.statusNotVerified')
                        : bannerState.status === 'saved_locally'
                          ? tKey(uiLanguage, 'settings.vault.statusSavedLocally')
                          : tKey(uiLanguage, 'settings.vault.statusKeyRemoved')}
                </span>
                <span className="rounded border border-white/20 bg-black/30 px-2 py-0.5 text-[11px] font-mono">
                  {getLocalizedProviderMeta(bannerState.providerId, uiLanguage).shortName}{' '}
                  {tKey(uiLanguage, 'meta.separatorDot')} {bannerState.modelId}
                </span>
              </div>
              <p className="text-xs leading-relaxed opacity-95">
                {resolveUiMessage(uiLanguage, bannerState.detail)}
              </p>
            </div>
          </div>
        )}
      </form>

      {/* Localized AI API Key Guide & Setup (Portals, Endpoints, 4 Steps, Privacy & CORS) */}
      <AiApiKeyGuideSection
        uiLanguage={uiLanguage}
        activeProvider={selectedProvider}
        onSelectProvider={handleSelectProviderTab}
        compact={compact}
      />
    </div>
  );
};
