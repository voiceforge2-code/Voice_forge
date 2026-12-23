import React, {useRef, useState} from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  Settings,
  ShieldAlert,
  ShieldCheck,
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
  getStoredAiStudioConfig,
  maskByokKey,
  saveAiProviderSlot,
  setActiveAiProvider,
  updateAiProviderPreferences,
  validateProviderConfigInput,
  type StoredAiStudioConfig,
} from '../utils/gateAndStorage';
import {formatCalmVerificationError} from '../services/aiProviderEngine';
import {testAiProviderConnection} from '../services/geminiClient';
import {getUiStrings, msg, resolveUiMessage, tKey, type UiMessage} from '../utils/i18n';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';
import {getCardTypography} from '../utils/cosmicTypography';

interface ByokBannerProps {
  uiLanguage?: string;
  onSaveKey: (apiKey: string) => void;
  onOpenSettings: () => void;
  contextLabel?: string;
}

interface BannerDraft {
  apiKey: string;
  modelId: string;
  baseUrl: string;
}

interface BannerVerificationStatus {
  status: 'verifying' | 'verified' | 'unverified' | 'saved_locally';
  providerName: string;
  modelId: string;
  detail: UiMessage;
}

function buildInitialDrafts(store: StoredAiStudioConfig): Record<AiProviderId, BannerDraft> {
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
  ) as Record<AiProviderId, BannerDraft>;
}

export const ByokBanner: React.FC<ByokBannerProps> = ({
  uiLanguage = 'English',
  onSaveKey,
  onOpenSettings,
  contextLabel,
}) => {
  const t = getUiStrings(uiLanguage);
  const resolvedContextLabel = contextLabel || tKey(uiLanguage, 'settings.vault.contextAiFeatures');
  const bannerTypo = getCardTypography('settings', 5);
  const initialStore = getStoredAiStudioConfig();
  const draftsRef = useRef<Record<AiProviderId, BannerDraft>>(buildInitialDrafts(initialStore));

  const [expanded, setExpanded] = useState(false);
  const [showTutorial, setShowTutorial] = useState(true);
  const [provider, setProvider] = useState<AiProviderId>(initialStore.activeProvider);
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
  const [isTesting, setIsTesting] = useState(false);
  const [customModelMode, setCustomModelMode] = useState<boolean>(() => {
    const p = initialStore.activeProvider;
    const m = draftsRef.current[p]?.modelId || getProviderMeta(p).defaultModelId;
    return !getProviderMeta(p).presetModels.includes(m.trim());
  });
  const [errorMsg, setErrorMsg] = useState<UiMessage>(null);
  const [clipboardHint, setClipboardHint] = useState('');
  const [verificationStatus, setVerificationStatus] =
    useState<BannerVerificationStatus | null>(null);

  const CUSTOM_MODEL_OPTION = '__custom__';
  const showCustomModelInput = customModelMode || provider === 'custom';
  const meta = getLocalizedProviderMeta(provider, uiLanguage);

  const handleChangeProvider = (next: AiProviderId) => {
    draftsRef.current[provider] = {
      apiKey: draftKey,
      modelId: draftModel,
      baseUrl: draftBaseUrl,
    };

    const updatedStore = setActiveAiProvider(next);
    const m = getProviderMeta(next);
    const slot = updatedStore.providers[next];
    const remembered = draftsRef.current[next];

    const resolvedKey = slot?.apiKey || remembered?.apiKey || '';
    const resolvedModel = slot?.modelId || remembered?.modelId || m.defaultModelId;
    const resolvedBaseUrl =
      slot?.baseUrl !== undefined ? slot.baseUrl : remembered?.baseUrl ?? m.defaultBaseUrl;

    draftsRef.current[next] = {
      apiKey: resolvedKey,
      modelId: resolvedModel,
      baseUrl: resolvedBaseUrl,
    };

    setProvider(next);
    setDraftKey(resolvedKey);
    setDraftModel(resolvedModel);
    setDraftBaseUrl(resolvedBaseUrl);
    setCustomModelMode(!m.presetModels.includes(resolvedModel.trim()));
    setErrorMsg(null);
    setClipboardHint('');
    setVerificationStatus(null);
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg(null);
    setClipboardHint('');
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      setClipboardHint(t.clipboardBlockedHint);
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.trim();
      if (!cleaned) {
        setClipboardHint(t.clipboardBlockedHint);
        return;
      }
      setDraftKey(cleaned);
      draftsRef.current[provider] = {...draftsRef.current[provider], apiKey: cleaned};
    } catch {
      setClipboardHint(t.clipboardBlockedHint);
    }
  };

  const validateInputs = (trimmedKey: string): boolean => {
    const baseCheck = validateProviderBaseUrl(
      draftBaseUrl || meta.defaultBaseUrl,
      provider === 'custom',
      uiLanguage,
    );
    if (!baseCheck.valid) {
      setErrorMsg(baseCheck.reason || msg('settings.vault.enterValidUrl'));
      return false;
    }
    const check = validateProviderConfigInput(
      provider,
      trimmedKey,
      draftModel,
      baseCheck.normalized || meta.defaultBaseUrl,
      uiLanguage,
    );
    if (!check.valid) {
      setErrorMsg(check.reason || msg('settings.vault.checkKeyFormat', {provider: meta.shortName}));
      return false;
    }
    return true;
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setClipboardHint('');
    const trimmed = draftKey.trim();
    if (!validateInputs(trimmed)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    setIsTesting(true);
    setVerificationStatus({
      status: 'verifying',
      providerName: meta.shortName,
      modelId: cleanModel,
      detail: msg('settings.vault.checkingModel', {provider: meta.shortName, model: cleanModel}),
    });

    try {
      const res = await testAiProviderConnection({
        provider,
        apiKey: trimmed,
        modelId: cleanModel,
        baseUrl: cleanBase,
      });
      const verifiedModel = res.model || cleanModel;
      const updated = saveAiProviderSlot(provider, {
        apiKey: trimmed,
        modelId: verifiedModel,
        baseUrl: cleanBase,
        makeActive: true,
        verificationStatus: 'verified',
        verificationMessage: tKey(uiLanguage, 'settings.vault.statusVerifiedWith', {model: verifiedModel}),
      });
      setVerificationStatus({
        status: 'verified',
        providerName: meta.shortName,
        modelId: verifiedModel,
        detail: msg('settings.vault.detailVerifiedActive', {provider: meta.shortName, model: verifiedModel}),
      });
      onSaveKey(updated.providers[provider].apiKey);
    } catch (err) {
      console.error(`[VoiceForge] Quick verification failed for ${provider}:`, err);
      const calmMessage = formatCalmVerificationError(provider, err, uiLanguage);
      updateAiProviderPreferences(provider, {
        modelId: cleanModel,
        baseUrl: cleanBase,
        verificationStatus: 'unverified',
        verificationMessage: calmMessage,
      });
      setVerificationStatus({
        status: 'unverified',
        providerName: meta.shortName,
        modelId: cleanModel,
        detail: calmMessage,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveWithoutVerify = () => {
    setErrorMsg(null);
    setClipboardHint('');
    const trimmed = draftKey.trim();
    if (!validateInputs(trimmed)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    const updated = saveAiProviderSlot(provider, {
      apiKey: trimmed,
      modelId: cleanModel,
      baseUrl: cleanBase,
      makeActive: true,
      verificationStatus: 'saved_locally',
      verificationMessage: tKey(uiLanguage, 'settings.vault.statusSavedMasked', {
        masked: maskByokKey(trimmed),
      }),
    });
    setVerificationStatus({
      status: 'saved_locally',
      providerName: meta.shortName,
      modelId: cleanModel,
      detail: msg('settings.vault.detailSavedLocal', {
        provider: meta.shortName,
        model: cleanModel,
        masked: maskByokKey(trimmed),
      }),
    });
    onSaveKey(updated.providers[provider].apiKey);
  };

  return (
    <div className="rounded-xl border border-amber-400/50 bg-[#080C16]/95 p-4 space-y-3 text-slate-100 shadow-lg">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg border border-amber-400/45 bg-amber-500/20 p-2 text-amber-300 shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <div className={`${bannerTypo.titleClass} text-white text-sm sm:text-base font-bold`}>
              {t.byokBannerTitle} · <span className="text-amber-300">{resolvedContextLabel}</span>
            </div>
            <p className={`${bannerTypo.bodyClass} text-slate-200 text-xs leading-relaxed`}>
              {t.byokBannerDesc}
            </p>
            <button
              type="button"
              onClick={() => setShowTutorial((prev) => !prev)}
              aria-expanded={showTutorial}
              className="vf-font-raleway inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2 pt-0.5"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{t.howToGetKeyToggle}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={meta.keyPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-extrabold vf-font-montserrat text-slate-950 transition-colors whitespace-nowrap"
          >
            <span>{meta.keyPortalLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/55 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-semibold vf-font-poppins text-amber-200 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{expanded ? t.closeEditorBtn : t.addByokKeyBtn}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#0D1322] hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold vf-font-poppins text-white transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-slate-200" />
            <span>{t.apiSettingsBtn}</span>
          </button>
        </div>
      </div>

      {showTutorial && (
        <AiApiKeyGuideSection
          uiLanguage={uiLanguage}
          activeProvider={provider}
          onSelectProvider={(id) => {
            handleChangeProvider(id);
            setExpanded(true);
          }}
          compact
        />
      )}

      {expanded && (
        <form
          onSubmit={(e) => void handleQuickSave(e)}
          className="border-t border-slate-700/80 pt-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="byok-banner-provider" className="block text-[11px] font-semibold text-slate-200">
                {t.aiProviderLabel}
              </label>
              <select
                id="byok-banner-provider"
                name="aiProvider"
                aria-label={t.aiProviderLabel}
                value={provider}
                onChange={(e) => handleChangeProvider(e.target.value as AiProviderId)}
                className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
              >
                {AI_PROVIDER_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {getLocalizedProviderMeta(id, uiLanguage).name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="byok-banner-model" className="block text-[11px] font-semibold text-slate-200">
                {tKey(uiLanguage, 'settings.vault.modelIdWithProvider', {label: t.modelIdLabel, provider: meta.shortName})}
              </label>
              <select
                id="byok-banner-model"
                name="modelId"
                aria-label={tKey(uiLanguage, 'settings.vault.modelIdWithProvider', {label: t.modelIdLabel, provider: meta.shortName})}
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
                  setDraftModel(val);
                  draftsRef.current[provider] = {...draftsRef.current[provider], modelId: val};
                  updateAiProviderPreferences(provider, {modelId: val});
                }}
                className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] px-3 text-xs font-mono text-white focus:border-amber-400 focus:outline-none"
              >
                {meta.presetModels.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
                <option value={CUSTOM_MODEL_OPTION}>{tKey(uiLanguage, 'settings.vault.customModelOption')}</option>
              </select>
              {showCustomModelInput && (
                <input
                  id="byok-banner-custom-model"
                  name="customModelId"
                  type="text"
                  value={draftModel}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraftModel(val);
                    draftsRef.current[provider] = {...draftsRef.current[provider], modelId: val};
                  }}
                  onBlur={() => updateAiProviderPreferences(provider, {modelId: draftModel})}
                  placeholder={tKey(uiLanguage, 'settings.vault.enterCustomModelPlaceholder', {provider: meta.shortName})}
                  aria-label={tKey(uiLanguage, 'settings.vault.customModelAria', {provider: meta.shortName, label: t.modelIdLabel})}
                  className="w-full min-h-[38px] rounded-lg border border-amber-400/60 bg-[#05080F] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none"
                />
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="byok-banner-base-url" className="block text-[11px] font-semibold text-slate-200">
                {t.baseUrlLabel}
              </label>
              <input
                id="byok-banner-base-url"
                name="baseUrl"
                type="url"
                value={draftBaseUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftBaseUrl(val);
                  draftsRef.current[provider] = {...draftsRef.current[provider], baseUrl: val};
                }}
                placeholder={meta.defaultBaseUrl || 'https://your-endpoint.com/v1'}
                aria-label={t.baseUrlLabel}
                className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {meta.presetModels.map((preset) => {
              const isSelectedPreset = !customModelMode && draftModel.trim() === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={isSelectedPreset}
                  onClick={() => {
                    setCustomModelMode(false);
                    setDraftModel(preset);
                    draftsRef.current[provider] = {...draftsRef.current[provider], modelId: preset};
                    updateAiProviderPreferences(provider, {modelId: preset});
                  }}
                  className={`rounded-md border px-2.5 py-0.5 text-[11px] font-mono transition-colors ${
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

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <label htmlFor="byok-banner-api-key" className="sr-only">
                {t.byokInputLabel}
              </label>
              <input
                id="byok-banner-api-key"
                name="apiKey"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftKey(val);
                  draftsRef.current[provider] = {...draftsRef.current[provider], apiKey: val};
                  setErrorMsg(null);
                }}
                placeholder={meta.keyPlaceholder}
                aria-label={t.byokInputLabel}
                className="w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] ps-3 pe-10 text-xs font-mono text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? t.hideKeyLbl : t.showKeyLbl}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-[#05080F] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-amber-200 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.pasteFromClipboardBtn}</span>
            </button>
            <button
              type="submit"
              disabled={isTesting}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-extrabold vf-font-montserrat text-slate-950 disabled:opacity-70 whitespace-nowrap"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t.testingKeyBtn}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.testAndSaveKeyBtn}</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isTesting}
              onClick={handleSaveWithoutVerify}
              className="min-h-[40px] rounded-lg border border-slate-600 bg-[#05080F] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 whitespace-nowrap"
            >
              {t.saveOfflineBtn}
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-200">
            <Info className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              {tKey(uiLanguage, 'settings.vault.expectedFormat')}{' '}
              <strong className="text-amber-200">{meta.keyFormatHint}</strong>
            </span>
          </div>

          {clipboardHint && <p className="text-xs text-amber-200">{clipboardHint}</p>}
          {errorMsg && (
            <p role="alert" className="rounded-lg border border-rose-400/60 bg-rose-950/90 px-3 py-2 text-xs text-rose-100">
              {resolveUiMessage(uiLanguage, errorMsg)}
            </p>
          )}

          {verificationStatus && (
            <div
              role="status"
              className={`rounded-lg border px-3.5 py-2.5 flex items-start gap-2.5 ${
                verificationStatus.status === 'verified'
                  ? 'border-emerald-400/70 bg-emerald-950/95 text-emerald-50'
                  : verificationStatus.status === 'unverified'
                    ? 'border-rose-400/70 bg-rose-950/95 text-rose-50'
                    : 'border-amber-400/70 bg-amber-950/95 text-amber-50'
              }`}
            >
              {verificationStatus.status === 'verifying' ? (
                <Loader2 className="w-4 h-4 mt-0.5 shrink-0 animate-spin text-amber-300" />
              ) : verificationStatus.status === 'verified' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />
              ) : verificationStatus.status === 'unverified' ? (
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-rose-300" />
              ) : (
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" />
              )}
              <div className="space-y-0.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-bold">
                  <span className="uppercase tracking-wide">
                    {verificationStatus.status === 'verifying'
                      ? tKey(uiLanguage, 'settings.vault.verifyingKey')
                      : verificationStatus.status === 'verified'
                        ? tKey(uiLanguage, 'settings.vault.statusVerifiedSaved')
                        : verificationStatus.status === 'unverified'
                          ? tKey(uiLanguage, 'settings.vault.statusNotVerified')
                          : tKey(uiLanguage, 'settings.vault.statusSavedLocally')}
                  </span>
                  <span className="rounded bg-black/30 px-2 py-0.5 text-[11px] font-mono">
                    {verificationStatus.providerName} · {verificationStatus.modelId}
                  </span>
                </div>
                <p className="opacity-95">{resolveUiMessage(uiLanguage, verificationStatus.detail)}</p>
              </div>
            </div>
          )}

          <p className="flex items-start gap-1.5 text-xs text-slate-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 mt-0.5 shrink-0" />
            <span>{t.byokPrivacyNote}</span>
          </p>
        </form>
      )}
    </div>
  );
};
