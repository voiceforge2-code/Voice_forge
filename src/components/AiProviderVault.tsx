import React, {useState} from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AI_PROVIDER_ORDER,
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
  validateProviderConfigInput,
  type StoredAiStudioConfig,
} from '../utils/gateAndStorage';
import {testAiProviderConnection} from '../services/geminiClient';
import {getUiStrings} from '../utils/i18n';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';

interface AiProviderVaultProps {
  uiLanguage?: string;
  onConfigUpdated: (geminiKey: string) => void;
  compact?: boolean;
}

export const AiProviderVault: React.FC<AiProviderVaultProps> = ({
  uiLanguage = 'English',
  onConfigUpdated,
  compact = false,
}) => {
  const t = getUiStrings(uiLanguage);
  const [vault, setVault] = useState<StoredAiStudioConfig>(() => getStoredAiStudioConfig());
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(
    () => getStoredAiStudioConfig().activeProvider,
  );
  const [draftKey, setDraftKey] = useState(
    () => getStoredAiStudioConfig().providers[getStoredAiStudioConfig().activeProvider]?.apiKey || '',
  );
  const [draftModel, setDraftModel] = useState(
    () =>
      getStoredAiStudioConfig().providers[getStoredAiStudioConfig().activeProvider]?.modelId ||
      getProviderMeta(getStoredAiStudioConfig().activeProvider).defaultModelId,
  );
  const [draftBaseUrl, setDraftBaseUrl] = useState(
    () =>
      getStoredAiStudioConfig().providers[getStoredAiStudioConfig().activeProvider]?.baseUrl ||
      getProviderMeta(getStoredAiStudioConfig().activeProvider).defaultBaseUrl,
  );
  const [showKey, setShowKey] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [clipboardHint, setClipboardHint] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [statusResult, setStatusResult] = useState<{ok: boolean; message: string} | null>(null);

  const meta = getProviderMeta(selectedProvider);
  const currentSlot = vault.providers[selectedProvider];
  const hasSavedKeyForTab = Boolean(currentSlot?.apiKey?.trim());
  const isTabActiveProvider = vault.activeProvider === selectedProvider;

  const syncFieldsFromSlot = (provider: AiProviderId, store: StoredAiStudioConfig) => {
    const m = getProviderMeta(provider);
    const slot = store.providers[provider];
    setDraftKey(slot?.apiKey || '');
    setDraftModel(slot?.modelId || m.defaultModelId);
    setDraftBaseUrl(slot?.baseUrl || m.defaultBaseUrl);
    setValidationError('');
    setClipboardHint('');
  };

  const handleSelectProviderTab = (provider: AiProviderId) => {
    const fresh = getStoredAiStudioConfig();
    setVault(fresh);
    setSelectedProvider(provider);
    setStatusResult(null);
    syncFieldsFromSlot(provider, fresh);
  };

  const handlePasteFromClipboard = async () => {
    setValidationError('');
    setClipboardHint('');
    setStatusResult(null);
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
    } catch {
      setClipboardHint(t.clipboardBlockedHint);
    }
  };

  const validateCurrentInputs = (keyCandidate: string): boolean => {
    const baseCheck = validateProviderBaseUrl(
      draftBaseUrl || meta.defaultBaseUrl,
      selectedProvider === 'custom',
    );
    if (!baseCheck.valid) {
      setValidationError(baseCheck.reason || 'Invalid API Base URL.');
      return false;
    }
    const keyCheck = validateProviderConfigInput(
      selectedProvider,
      keyCandidate,
      draftModel,
      baseCheck.normalized || meta.defaultBaseUrl,
    );
    if (!keyCheck.valid) {
      setValidationError(keyCheck.reason || 'Invalid API key format.');
      return false;
    }
    return true;
  };

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');
    setClipboardHint('');
    setStatusResult(null);

    const keyCandidate = draftKey.trim() || currentSlot?.apiKey?.trim() || '';
    if (!validateCurrentInputs(keyCandidate)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    setIsTesting(true);
    try {
      const res = await testAiProviderConnection({
        provider: selectedProvider,
        apiKey: keyCandidate,
        modelId: cleanModel,
        baseUrl: cleanBase,
      });
      const updated = saveAiProviderSlot(selectedProvider, {
        apiKey: keyCandidate,
        modelId: res.model || cleanModel,
        baseUrl: cleanBase,
        makeActive: true,
      });
      setVault(updated);
      setDraftKey(updated.providers[selectedProvider].apiKey);
      setDraftModel(updated.providers[selectedProvider].modelId);
      onConfigUpdated(updated.providers.gemini.apiKey);
      setStatusResult({
        ok: true,
        message: `${meta.shortName} ${t.byokStatusActive} · ${res.model} (${res.latencyMs}ms)`,
      });
    } catch (err) {
      setStatusResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : `Could not verify ${meta.shortName} connection.`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveWithoutVerify = () => {
    setValidationError('');
    setClipboardHint('');
    setStatusResult(null);

    const keyCandidate = draftKey.trim();
    if (!validateCurrentInputs(keyCandidate)) return;

    const cleanModel = draftModel.trim() || meta.defaultModelId;
    const cleanBase = normalizeBaseUrl(draftBaseUrl, meta.defaultBaseUrl);

    const updated = saveAiProviderSlot(selectedProvider, {
      apiKey: keyCandidate,
      modelId: cleanModel,
      baseUrl: cleanBase,
      makeActive: true,
    });
    setVault(updated);
    setDraftKey(updated.providers[selectedProvider].apiKey);
    onConfigUpdated(updated.providers.gemini.apiKey);
    setStatusResult({
      ok: true,
      message: `${meta.shortName} saved (${maskByokKey(keyCandidate)}) · Model: ${cleanModel}`,
    });
  };

  const handleActivateSavedSlot = () => {
    const updated = setActiveAiProvider(selectedProvider);
    setVault(updated);
    onConfigUpdated(updated.providers.gemini.apiKey);
    setStatusResult({
      ok: true,
      message: `Switched active AI provider to ${meta.shortName} (${currentSlot.modelId}).`,
    });
  };

  const handleRemoveKey = () => {
    const updated = clearAiProviderSlot(selectedProvider);
    setVault(updated);
    setDraftKey('');
    setValidationError('');
    setClipboardHint('');
    onConfigUpdated(updated.providers.gemini.apiKey);
    setStatusResult({
      ok: true,
      message: `${meta.shortName} key cleared from local storage.`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Provider Tabs */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-400">{t.aiProviderLabel}</span>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t.aiProviderLabel}>
          {AI_PROVIDER_ORDER.map((id) => {
            const pMeta = getProviderMeta(id);
            const hasKey = Boolean(vault.providers[id]?.apiKey?.trim());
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
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-700 bg-[#090C12] text-slate-300 hover:text-slate-100 hover:border-slate-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-sm ${
                    isActive
                      ? 'bg-emerald-500'
                      : hasKey
                        ? 'bg-amber-400'
                        : isSelected
                          ? 'bg-slate-900/40'
                          : 'bg-slate-600'
                  }`}
                />
                <span>{pMeta.shortName}</span>
                {isActive && (
                  <span className="text-[10px] font-mono opacity-80">★</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Provider Status + Get Key CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/[0.08] vf-cosmic-subcard p-3.5">
        <div
          data-testid="byok-status-badge"
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold w-fit ${
            hasSavedKeyForTab
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          }`}
        >
          {hasSavedKeyForTab ? (
            <>
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {meta.shortName} {isTabActiveProvider ? 'Active' : 'Saved'} ·{' '}
                {maskByokKey(currentSlot.apiKey)}
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {meta.shortName}: {t.byokStatusMissing}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSavedKeyForTab && !isTabActiveProvider && (
            <button
              type="button"
              onClick={handleActivateSavedSlot}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 text-xs font-semibold text-emerald-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Set {meta.shortName} Active</span>
            </button>
          )}

          <a
            href={meta.keyPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="get-ai-api-key-link"
            className="min-h-[38px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <span>{meta.keyPortalLabel}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>

      {/* Form: API Key + Model ID + Optional Base URL */}
      <form onSubmit={(e) => void handleTestAndSave(e)} className="space-y-3.5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`byok-key-${selectedProvider}`} className="text-xs sm:text-sm font-medium text-slate-200">
              {meta.name} — {t.byokInputLabel}
            </label>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="min-h-[32px] inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-2.5 py-1 text-xs font-medium text-amber-300 transition-colors"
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
                setDraftKey(e.target.value);
                setValidationError('');
              }}
              placeholder={meta.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] pl-3.5 pr-11 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? t.hideKeyLbl : t.showKeyLbl}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Model Selector + Any Custom Model Input */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor={`model-id-${selectedProvider}`} className="block text-xs font-medium text-slate-300">
              {t.modelIdLabel}
            </label>
            <input
              id={`model-id-${selectedProvider}`}
              name="modelId"
              type="text"
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              placeholder={meta.defaultModelId}
              spellCheck={false}
              className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs font-mono text-slate-100 focus:border-amber-400 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {meta.presetModels.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftModel(preset)}
                  className={`rounded border px-2 py-0.5 text-[10px] font-mono transition-colors ${
                    draftModel.trim() === preset
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/[0.07] bg-[#090C12] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`base-url-${selectedProvider}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{t.baseUrlLabel}</span>
            </label>
            <input
              id={`base-url-${selectedProvider}`}
              name="baseUrl"
              type="url"
              value={draftBaseUrl}
              onChange={(e) => {
                setDraftBaseUrl(e.target.value);
                setValidationError('');
              }}
              placeholder={meta.defaultBaseUrl}
              spellCheck={false}
              className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs font-mono text-slate-100 focus:border-amber-400 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 leading-snug">{meta.corsNote}</p>
          </div>
        </div>

        {clipboardHint && <p className="text-xs text-amber-300">{clipboardHint}</p>}
        {validationError && (
          <p role="alert" className="text-xs text-red-300">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={isTesting}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 disabled:opacity-50 transition-colors"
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
            onClick={handleSaveWithoutVerify}
            className="min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors"
          >
            {t.saveOfflineBtn}
          </button>

          {hasSavedKeyForTab && (
            <button
              type="button"
              onClick={handleRemoveKey}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-3.5 py-2 text-xs font-medium text-red-300 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.removeKeyBtn}</span>
            </button>
          )}
        </div>

        {statusResult && (
          <div
            role="status"
            data-testid="api-test-badge"
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              statusResult.ok
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            {statusResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{statusResult.message}</span>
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
