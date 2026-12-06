import React from 'react';
import {ExternalLink, Globe, KeyRound, ShieldAlert, ShieldCheck} from 'lucide-react';
import {AI_PROVIDER_ORDER, getProviderMeta, type AiProviderId} from '../config/aiProviders';
import {getUiStrings} from '../utils/i18n';

interface AiApiKeyGuideSectionProps {
  uiLanguage?: string;
  activeProvider?: AiProviderId;
  onSelectProvider?: (provider: AiProviderId) => void;
  compact?: boolean;
}

export const AiApiKeyGuideSection: React.FC<AiApiKeyGuideSectionProps> = ({
  uiLanguage = 'English',
  activeProvider,
  onSelectProvider,
  compact = false,
}) => {
  const t = getUiStrings(uiLanguage);
  const directProviders: AiProviderId[] = ['gemini', 'claude', 'openai', 'openrouter'];

  return (
    <section
      aria-label={t.apiGuideSectionTitle}
      data-testid="ai-api-key-guide-section"
      className="rounded-xl border border-white/[0.08] vf-cosmic-subcard p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="text-xs sm:text-sm font-semibold text-amber-300">
            {t.apiGuideSectionTitle}
          </h3>
        </div>
        {onSelectProvider && (
          <button
            type="button"
            onClick={() => onSelectProvider('custom')}
            className="text-[11px] font-medium text-amber-300 hover:text-amber-200 underline underline-offset-2"
          >
            {getProviderMeta('custom').shortName}
          </button>
        )}
      </div>

      {/* Direct Provider Portals + Endpoints */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {directProviders.map((id) => {
          const p = getProviderMeta(id);
          const isCurrent = activeProvider === id;
          return (
            <div
              key={id}
              className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors vf-cosmic-subcard ${
                isCurrent
                  ? 'border-amber-500/55 bg-amber-500/12'
                  : 'border-white/[0.08]'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                {onSelectProvider ? (
                  <button
                    type="button"
                    onClick={() => onSelectProvider(id)}
                    className="text-left text-xs font-semibold text-slate-100 hover:text-amber-300 truncate block w-full"
                  >
                    {p.name}
                  </button>
                ) : (
                  <div className="text-xs font-semibold text-slate-100 truncate">{p.name}</div>
                )}
                <div className="text-[10px] font-mono text-slate-400 truncate" title={p.endpointDisplay}>
                  {t.endpointLabel}: {p.endpointDisplay}
                </div>
              </div>

              <a
                href={p.keyPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`get-api-link-${id}`}
                aria-label={`${t.getApiShortBtn} — ${p.name}`}
                className="shrink-0 min-h-[30px] inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap transition-colors"
              >
                <span>{t.getApiShortBtn}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          );
        })}
      </div>

      {/* Custom / OpenAI-Compatible Endpoint Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] vf-cosmic-subcard px-3 py-2 text-[11px] text-slate-300">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Globe className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
          <span className="leading-snug">{t.customCompatibleSummary}</span>
        </div>
        {AI_PROVIDER_ORDER.includes('custom') && (
          <div className="flex items-center gap-2 shrink-0">
            {onSelectProvider && (
              <button
                type="button"
                onClick={() => onSelectProvider('custom')}
                className="rounded border border-slate-700 bg-[#090C12] hover:border-amber-400 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:text-amber-200"
              >
                {getProviderMeta('custom').shortName}
              </button>
            )}
            <a
              href={getProviderMeta('custom').keyPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="get-api-link-custom"
              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium"
            >
              <span>{t.getApiShortBtn}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* 4-Step Setup Guide */}
      <ol className="space-y-1.5 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
        <li>{t.byokStep1}</li>
        <li>{t.byokStep2}</li>
        <li>{t.byokStep3}</li>
        <li>{t.byokStep4}</li>
      </ol>

      {/* Local Storage Privacy + Browser CORS / Proxy Notice */}
      <div className="space-y-2 pt-1 border-t border-white/[0.07]/80">
        <div className="flex items-start gap-2 text-[11px] text-emerald-300/95">
          <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <p className="leading-relaxed">{t.byokPrivacyNote}</p>
        </div>
        <div className="flex items-start gap-2 text-[11px] text-amber-200/85">
          <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <p className="leading-relaxed">{t.corsProxyNote}</p>
        </div>
      </div>
    </section>
  );
};
