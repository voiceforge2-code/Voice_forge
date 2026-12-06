import React, {useState} from 'react';
import {
  Check,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  AI_PROVIDER_ORDER,
  getProviderMeta,
  type AiProviderId,
} from '../config/aiProviders';
import {
  saveAiProviderSlot,
  validateProviderConfigInput,
} from '../utils/gateAndStorage';
import {testAiProviderConnection} from '../services/geminiClient';
import {getUiStrings} from '../utils/i18n';
import {AiApiKeyGuideSection} from './AiApiKeyGuideSection';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface ByokBannerProps {
  uiLanguage?: string;
  onSaveKey: (apiKey: string) => void;
  onOpenSettings: () => void;
  contextLabel?: string;
}

export const ByokBanner: React.FC<ByokBannerProps> = ({
  uiLanguage = 'English',
  onSaveKey,
  onOpenSettings,
  contextLabel = 'AI features',
}) => {
  const t = getUiStrings(uiLanguage);
  const [expanded, setExpanded] = useState(false);
  const [showTutorial, setShowTutorial] = useState(true);
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [draftKey, setDraftKey] = useState('');
  const [draftModel, setDraftModel] = useState(() => getProviderMeta('gemini').defaultModelId);
  const [draftBaseUrl, setDraftBaseUrl] = useState(() => getProviderMeta('gemini').defaultBaseUrl);
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [clipboardHint, setClipboardHint] = useState('');

  const meta = getProviderMeta(provider);

  const handleChangeProvider = (next: AiProviderId) => {
    const m = getProviderMeta(next);
    setProvider(next);
    setDraftModel(m.defaultModelId);
    setDraftBaseUrl(m.defaultBaseUrl);
    setErrorMsg('');
  };

  const handlePasteFromClipboard = async () => {
    setErrorMsg('');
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
    } catch {
      setClipboardHint(t.clipboardBlockedHint);
    }
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setClipboardHint('');
    const trimmed = draftKey.trim();
    const check = validateProviderConfigInput(provider, trimmed, draftModel, draftBaseUrl);
    if (!check.valid) {
      setErrorMsg(check.reason || 'Invalid API key format.');
      return;
    }

    setIsTesting(true);
    try {
      const res = await testAiProviderConnection({
        provider,
        apiKey: trimmed,
        modelId: draftModel.trim() || meta.defaultModelId,
        baseUrl: draftBaseUrl.trim() || meta.defaultBaseUrl,
      });
      const updated = saveAiProviderSlot(provider, {
        apiKey: trimmed,
        modelId: res.model || draftModel.trim() || meta.defaultModelId,
        baseUrl: draftBaseUrl.trim() || meta.defaultBaseUrl,
        makeActive: true,
      });
      onSaveKey(updated.providers.gemini.apiKey);
      setDraftKey('');
      setExpanded(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Could not verify this ${meta.shortName} API key.`,
      );
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveWithoutVerify = () => {
    setErrorMsg('');
    setClipboardHint('');
    const trimmed = draftKey.trim();
    const check = validateProviderConfigInput(provider, trimmed, draftModel, draftBaseUrl);
    if (!check.valid) {
      setErrorMsg(check.reason || 'Invalid API key format.');
      return;
    }
    const updated = saveAiProviderSlot(provider, {
      apiKey: trimmed,
      modelId: draftModel.trim() || meta.defaultModelId,
      baseUrl: draftBaseUrl.trim() || meta.defaultBaseUrl,
      makeActive: true,
    });
    onSaveKey(updated.providers.gemini.apiKey);
    setDraftKey('');
    setExpanded(false);
  };

  return (
    <div data-cosmic-theme="gold-core" className="vf-cosmic-surface rounded-xl border border-amber-500/35 p-4 space-y-3">
      <CosmicSceneBackdrop variant="byok_vault_shield" />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-400 shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-100">
              {t.byokBannerTitle} · {contextLabel}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{t.byokBannerDesc}</p>
            <button
              type="button"
              onClick={() => setShowTutorial((prev) => !prev)}
              aria-expanded={showTutorial}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 underline underline-offset-2 pt-0.5"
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
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <span>{meta.keyPortalLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{expanded ? t.closeEditorBtn : t.addByokKeyBtn}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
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
        <form onSubmit={(e) => void handleQuickSave(e)} className="border-t border-white/[0.07] pt-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label htmlFor="byok-banner-provider" className="sr-only">
                {t.aiProviderLabel}
              </label>
              <select
                id="byok-banner-provider"
                name="aiProvider"
                aria-label={t.aiProviderLabel}
                value={provider}
                onChange={(e) => handleChangeProvider(e.target.value as AiProviderId)}
                className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs text-slate-100"
              >
                {AI_PROVIDER_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {getProviderMeta(id).name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="byok-banner-model" className="sr-only">
                {t.modelIdLabel}
              </label>
              <input
                id="byok-banner-model"
                name="modelId"
                type="text"
                value={draftModel}
                onChange={(e) => setDraftModel(e.target.value)}
                placeholder={meta.defaultModelId}
                aria-label={t.modelIdLabel}
                className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs font-mono text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div>
              <label htmlFor="byok-banner-base-url" className="sr-only">
                {t.baseUrlLabel}
              </label>
              <input
                id="byok-banner-base-url"
                name="baseUrl"
                type="url"
                value={draftBaseUrl}
                onChange={(e) => setDraftBaseUrl(e.target.value)}
                placeholder={meta.defaultBaseUrl}
                aria-label={t.baseUrlLabel}
                className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs font-mono text-slate-100 placeholder:text-slate-500"
              />
            </div>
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
                  setDraftKey(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={meta.keyPlaceholder}
                aria-label={t.byokInputLabel}
                className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] pl-3 pr-10 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? t.hideKeyLbl : t.showKeyLbl}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handlePasteFromClipboard()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-2 text-xs font-medium text-amber-300 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.pasteFromClipboardBtn}</span>
            </button>
            <button
              type="submit"
              disabled={isTesting}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50 whitespace-nowrap"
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
              onClick={handleSaveWithoutVerify}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-300 whitespace-nowrap"
            >
              {t.saveOfflineBtn}
            </button>
          </div>
          {clipboardHint && <p className="text-xs text-amber-300">{clipboardHint}</p>}
          {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}
          <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            <span>{t.byokPrivacyNote}</span>
          </p>
        </form>
      )}
    </div>
  );
};
