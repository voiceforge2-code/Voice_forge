import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Database, KeyRound, Smartphone, Trash2, ShieldCheck, User as UserIcon} from 'lucide-react';
import {getIdbStorageEstimate} from '../utils/gateAndStorage';
import {
  formatLocaleNumber,
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  tPlural,
  type UiMessage,
} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {PWAInstallButton} from './PWAInstallButton';
import {AiProviderVault} from './AiProviderVault';
import {SimpleStepStrip} from './SimplePageGuide';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface SettingsViewProps {
  uiLanguage?: string;
  storageWarning?: string;
  recordingsCount?: number;
  byokKey: string;
  onByokKeyChange: (nextKey: string) => void;
  onResetProgress: () => void;
  onOpenLegal?: (section: 'privacy' | 'terms') => void;
  currentUser?: {id: string; displayName: string; email: string} | null;
  onOpenAuth?: () => void;
  onOpenProfile?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = React.memo(({
  uiLanguage = 'English',
  storageWarning = '',
  recordingsCount = 0,
  onByokKeyChange,
  onResetProgress,
  onOpenLegal,
  currentUser,
  onOpenAuth,
  onOpenProfile,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('settings'), []);
  const {vaultTypo, offlineTypo, pwaTypo, storageTypo, resetTypo} = useMemo(
    () => ({
      vaultTypo: getCardTypography('settings', 0),
      offlineTypo: getCardTypography('settings', 1),
      pwaTypo: getCardTypography('settings', 2),
      storageTypo: getCardTypography('settings', 3),
      resetTypo: getCardTypography('settings', 4),
    }),
    [],
  );

  const [resetNotice, setResetNotice] = useState<UiMessage>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [idbStats, setIdbStats] = useState<{usageMb: number; quotaMb: number} | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void getIdbStorageEstimate().then((est) => {
      if (active) setIdbStats(est);
    });
    return () => {
      active = false;
    };
  }, [recordingsCount]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const confirmResetProgress = () => {
    onResetProgress();
    setConfirmResetOpen(false);
    setResetNotice(msg('settings.resetDoneNotice'));
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setResetNotice(null), 5000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="space-y-1">
        <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>{t.settingsHeading}</h1>
        <p className={`${pageTypo.bodyClass} text-base`}>{t.settingsSubtitle}</p>
      </div>

      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Sign In', hint: 'optional'},
          {num: 2, label: 'Add AI Key', hint: 'optional'},
          {num: 3, label: 'App & Storage'},
        ]}
        modeHint="Everything here is safe & optional"
      />

      {/* User Profile & Account Settings Section */}
      <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_pwa_beacon" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="vf-text-plate flex items-start gap-3 flex-1">
            <UserIcon className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h2 className={`${pwaTypo.titleClass} text-xl font-bold`}>
                {tKey(uiLanguage, 'settings.profileTitle')}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {currentUser
                  ? tKey(uiLanguage, 'settings.profileSignedInDesc', {email: currentUser.email})
                  : tKey(uiLanguage, 'settings.profileGuestDesc')}
              </p>
            </div>
          </div>
          {currentUser ? (
            <Tactile3DButton
              type="button"
              variant="amber"
              onClick={onOpenProfile}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              {tKey(uiLanguage, 'settings.manageProfileDeleteBtn')}
            </Tactile3DButton>
          ) : (
            <Tactile3DButton
              type="button"
              variant="amber"
              onClick={onOpenAuth}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              {tKey(uiLanguage, 'settings.signInProfileBtn')}
            </Tactile3DButton>
          )}
        </div>
      </section>

      {/* Multi-Provider AI Vault */}
      <section
        aria-labelledby="byok-setup-heading"
        data-cosmic-theme="gold-core"
        className="vf-cosmic-surface rounded-xl p-6 space-y-5"
      >
        <CosmicSceneBackdrop variant="byok_vault_shield" />
        <div className="vf-text-plate-compact flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <h2 id="byok-setup-heading" className={`${vaultTypo.titleClass} text-xl font-bold`}>
              {t.byokModalTitle}
            </h2>
            <p className={`${vaultTypo.bodyClass} text-sm mt-0.5`}>{t.byokModalSubtitle}</p>
          </div>
        </div>

        <AiProviderVault uiLanguage={uiLanguage} onConfigUpdated={onByokKeyChange} />

        <div className="vf-cosmic-subcard rounded-lg p-4 space-y-1.5 text-xs">
          <CosmicSceneBackdrop variant="settings_offline_card" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${offlineTypo.titleClass} text-sm font-bold`}>{t.settingsOfflineTitle}</div>
            <p className={`${offlineTypo.bodyClass} leading-relaxed`}>
              {t.settingsOfflineDesc}
            </p>
          </div>
        </div>
      </section>

      {/* Cross-Platform PWA Installation */}
      <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_pwa_beacon" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="vf-text-plate flex items-start gap-3 flex-1">
            <Smartphone className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <h2 className={`${pwaTypo.titleClass} text-xl font-bold`}>
                {t.settingsPwaTitle}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {t.settingsPwaDesc}
              </p>
            </div>
          </div>
          <PWAInstallButton uiLanguage={uiLanguage} />
        </div>
      </section>

      {/* Privacy Policy, Terms & Data Disclosure Section */}
      <section data-cosmic-theme="indigo-warp" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="legal_document_stage" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="vf-text-plate flex items-start gap-3 flex-1">
            <ShieldCheck className="w-5 h-5 text-cyan-400 mt-0.5 shrink-0" />
            <div>
              <h2 className={`${pwaTypo.titleClass} text-lg font-bold`}>
                {tKey(uiLanguage, 'settings.legalCardTitle')}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {tKey(uiLanguage, 'settings.legalCardDesc')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Tactile3DButton
              type="button"
              variant="dark"
              onClick={() => onOpenLegal?.('privacy')}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-amber-300 whitespace-nowrap"
            >
              {tKey(uiLanguage, 'settings.viewPrivacyBtn')}
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              variant="dark"
              onClick={() => onOpenLegal?.('terms')}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-cyan-300 whitespace-nowrap"
            >
              {tKey(uiLanguage, 'settings.termsBtn')}
            </Tactile3DButton>
          </div>
        </div>
      </section>

      {/* Local Data Reset & IndexedDB Storage Inspector */}
      <section data-cosmic-theme="crimson-duel" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_red_dwarf" />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg vf-cosmic-subcard px-4 py-3 text-xs">
          <CosmicSceneBackdrop variant="settings_storage_card" />
          <div className={`vf-text-plate-compact inline-flex items-center gap-2 ${storageTypo.bodyClass}`}>
            <Database className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {t.settingsStorageTitle}:{' '}
              <strong className={`${storageTypo.titleClass} text-sm font-bold`}>
                {tPlural(uiLanguage, 'meta.savedRecording', recordingsCount, {
                  count: formatLocaleNumber(uiLanguage, recordingsCount),
                })}
              </strong>
            </span>
          </div>
          {idbStats && (
            <span className="vf-text-plate-compact inline-block tabular-nums">
              <span className={`${storageTypo.valueClass} text-xs font-bold`}>
                {tKey(uiLanguage, 'meta.usedMbQuota', {
                  used: formatLocaleNumber(uiLanguage, idbStats.usageMb, {maximumFractionDigits: 1}),
                  quota: formatLocaleNumber(uiLanguage, idbStats.quotaMb, {maximumFractionDigits: 1}),
                })}
              </span>
            </span>
          )}
        </div>

        {storageWarning && (
          <p
            role="alert"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs vf-ink-warm"
          >
            {storageWarning}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="vf-text-plate-compact">
            <h2 className={`${resetTypo.titleClass} text-lg font-bold`}>{t.resetProgressBtn}</h2>
            <p className={`${resetTypo.bodyClass} text-xs mt-1`}>
              {tKey(uiLanguage, 'settings.resetDesc')}
            </p>
          </div>
          <Tactile3DButton
            type="button"
            icon="settings"
            iconSize="xs"
            variant="dark"
            vfxTone="amber"
            onClick={() => setConfirmResetOpen(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg !border-red-500/45 !text-red-300 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.resetProgressBtn}</span>
          </Tactile3DButton>
        </div>

        {confirmResetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-confirm-title"
            className="rounded-lg border border-red-500/40 bg-[#090C12] p-4 space-y-3"
          >
            <div className="space-y-1">
              <h3 id="reset-confirm-title" className={`${resetTypo.titleClass} text-sm font-bold text-red-300`}>
                {tKey(uiLanguage, 'settings.resetConfirmTitle')}
              </h3>
              <p className={`${resetTypo.bodyClass} text-xs`}>
                {tKey(uiLanguage, 'settings.resetConfirmBody')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[36px] rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-1.5 vf-font-poppins text-xs font-medium text-white"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={confirmResetProgress}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-red-600 hover:bg-red-500 px-3.5 py-1.5 vf-font-montserrat text-xs font-bold text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{tKey(uiLanguage, 'settings.resetConfirmBtn')}</span>
              </button>
            </div>
          </div>
        )}

        {resetNotice && (
          <p role="status" className="text-xs font-medium vf-ink-emerald">
            {resolveUiMessage(uiLanguage, resetNotice)}
          </p>
        )}
      </section>
    </div>
  );
});
