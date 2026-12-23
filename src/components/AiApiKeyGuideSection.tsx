import React from 'react';
import {ExternalLink, Globe, KeyRound, ShieldAlert, ShieldCheck} from 'lucide-react';
import {
  AI_PROVIDER_ORDER,
  getLocalizedProviderMeta,
  getProviderMeta,
  type AiProviderId,
} from '../config/aiProviders';
import {getUiStrings} from '../utils/i18n';
import {getCardTypography} from '../utils/cosmicTypography';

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
  const guideTypo = getCardTypography('settings', 6);
  const customTileTypo = getCardTypography('settings', 4);
  const directProviders: AiProviderId[] = ['gemini', 'claude', 'openai', 'openrouter', 'groq'];

  return (
    <section
      aria-label={t.apiGuideSectionTitle}
      data-testid="ai-api-key-guide-section"
      className="rounded-xl border border-slate-700/80 bg-[#070B14]/95 p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className={`${guideTypo.titleClass} text-white text-xs sm:text-sm font-bold`}>
            {t.apiGuideSectionTitle}
          </h3>
        </div>
        {onSelectProvider && (
          <button
            type="button"
            onClick={() => onSelectProvider('custom')}
            className="vf-font-raleway text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2"
          >
            {getLocalizedProviderMeta('custom', uiLanguage).shortName}
          </button>
        )}
      </div>

      {/* Direct Provider Portals + Endpoints */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {directProviders.map((id, idx) => {
          const p = getProviderMeta(id);
          const locP = getLocalizedProviderMeta(id, uiLanguage);
          const isCurrent = activeProvider === id;
          const tileTypo = getCardTypography('settings', idx);
          return (
            <div
              key={id}
              className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                isCurrent
                  ? 'border-amber-400 bg-[#14110A]'
                  : 'border-slate-700/80 bg-[#0B101B]'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                {onSelectProvider ? (
                  <button
                    type="button"
                    onClick={() => onSelectProvider(id)}
                    className={`text-start text-xs sm:text-sm font-bold ${tileTypo.titleClass} text-white hover:text-amber-300 leading-snug break-words block w-full`}
                  >
                    {locP.name}
                  </button>
                ) : (
                  <div className={`text-xs sm:text-sm font-bold ${tileTypo.titleClass} text-white leading-snug break-words`}>{locP.name}</div>
                )}
                <div className={`text-[11px] ${tileTypo.valueClass} text-slate-300 leading-snug break-all`} title={locP.endpointDisplay}>
                  {t.endpointLabel}: {locP.endpointDisplay}
                </div>
              </div>

              <a
                href={p.keyPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`get-api-link-${id}`}
                aria-label={`${t.getApiShortBtn} — ${locP.name}`}
                className="shrink-0 min-h-[30px] inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/35 px-2.5 py-1 text-[11px] font-bold vf-font-montserrat text-amber-200 whitespace-nowrap transition-colors"
              >
                <span>{t.getApiShortBtn}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          );
        })}
      </div>

      {/* Custom / OpenAI-Compatible Endpoint Note */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
          activeProvider === 'custom'
            ? 'border-amber-400 bg-[#14110A]'
            : 'border-slate-700/80 bg-[#0B101B]'
        }`}
      >
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Globe className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
          <span className={`${customTileTypo.bodyClass} text-slate-200 leading-snug`}>{t.customCompatibleSummary}</span>
        </div>
        {AI_PROVIDER_ORDER.includes('custom') && (
          <div className="flex items-center gap-2 shrink-0">
            {onSelectProvider && (
              <button
                type="button"
                onClick={() => onSelectProvider('custom')}
                className="rounded border border-slate-600 bg-[#060911] hover:border-amber-400 px-2.5 py-1 text-[11px] font-bold vf-font-montserrat text-white hover:text-amber-200"
              >
                {getLocalizedProviderMeta('custom', uiLanguage).shortName}
              </button>
            )}
            <a
              href={getProviderMeta('custom').keyPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="get-api-link-custom"
              className="inline-flex items-center gap-1 vf-font-raleway text-amber-300 hover:text-amber-200 font-semibold"
            >
              <span>{t.getApiShortBtn}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* 4-Step Setup Guide */}
      <div className="space-y-2 pt-0.5">
        <ol className={`space-y-1.5 text-xs ${guideTypo.bodyClass} text-slate-200 list-decimal list-inside leading-relaxed`}>
          <li>{t.byokStep1}</li>
          <li>{t.byokStep2}</li>
          <li>{t.byokStep3}</li>
          <li>{t.byokStep4}</li>
        </ol>

        {/* Local Storage Privacy + Browser CORS / Proxy Notice */}
        <div className="space-y-2 pt-2 border-t border-slate-700/80">
          <div className="flex items-start gap-2 text-xs vf-font-poppins text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <p className="leading-relaxed">{t.byokPrivacyNote}</p>
          </div>
          <div className="flex items-start gap-2 text-xs vf-font-poppins text-amber-200">
            <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <p className="leading-relaxed">{t.corsProxyNote}</p>
          </div>
        </div>
      </div>
    </section>
  );
};
