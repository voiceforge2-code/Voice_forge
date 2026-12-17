import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Database, KeyRound, Smartphone, Trash2, ShieldCheck, User as UserIcon} from 'lucide-react';
import {getIdbStorageEstimate} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {PWAInstallButton} from './PWAInstallButton';
import {AiProviderVault} from './AiProviderVault';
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

  const langLower = uiLanguage.toLowerCase();
  const isHinglish = langLower.includes('hinglish');
  const isHindi = !isHinglish && (langLower.includes('hindi') || langLower.includes('हिन्दी'));

  const [resetNotice, setResetNotice] = useState('');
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
    setResetNotice(
      isHindi
        ? 'आपकी प्रगति, सहेजी गई रिकॉर्डिंग, AI स्कोर, WPM और दैनिक स्ट्रीक शून्य पर रीसेट कर दिए गए हैं।'
        : isHinglish
        ? 'Aapki progress, saved recordings, AI scores, WPM aur daily streak zero par reset ho gaye hain.'
        : 'Your progress, saved recordings, AI scores, WPM, and daily streak have been reset to zero.',
    );
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => setResetNotice(''), 5000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="space-y-1">
        <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>{t.settingsHeading}</h1>
        <p className={`${pageTypo.bodyClass} text-base`}>{t.settingsSubtitle}</p>
      </div>

      {/* User Profile & Account Settings Section */}
      <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_pwa_beacon" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="vf-text-plate flex items-start gap-3 flex-1">
            <UserIcon className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h2 className={`${pwaTypo.titleClass} text-xl font-bold`}>
                {isHindi
                  ? 'उपयोगकर्ता प्रोफ़ाइल और खाता सेटिंग्स'
                  : isHinglish
                  ? 'User Profile aur Account Settings'
                  : 'User Profile & Account Settings'}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {currentUser
                  ? isHindi
                    ? `${currentUser.email} के रूप में साइन इन हैं। अपनी प्रोफ़ाइल, सुरक्षा सेटिंग्स प्रबंधित करें या खाता हटाएँ।`
                    : isHinglish
                    ? `${currentUser.email} ke roop mein sign in hain. Profile, security manage karein ya account delete karein.`
                    : `Signed in as ${currentUser.email}. Manage your profile, security settings, or delete your account.`
                  : isHindi
                  ? 'अपनी क्रिएटर प्रोफ़ाइल और खाता सेटिंग्स के लिए ईमेल या Google से साइन इन करें।'
                  : isHinglish
                  ? 'Apni creator profile ke liye Email ya Google se Sign In karein.'
                  : 'Sign in with Email or Google to sync your creator profile.'}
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
              {isHindi ? 'प्रोफ़ाइल और खाता हटाना' : isHinglish ? 'Profile aur Account Delete' : 'Manage Profile & Delete'}
            </Tactile3DButton>
          ) : (
            <Tactile3DButton
              type="button"
              variant="amber"
              onClick={onOpenAuth}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              {isHindi ? 'साइन इन / प्रोफ़ाइल' : isHinglish ? 'Sign In / Profile' : 'Sign In / Profile'}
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
            <div className={`${offlineTypo.titleClass} text-sm font-bold`}>{t.settingsOfflineTitle || 'Works 100% Offline (No Key Required)'}</div>
            <p className={`${offlineTypo.bodyClass} leading-relaxed`}>
              {t.settingsOfflineDesc || 'Mic recording, live pitch/dB telemetry, character presets, Voice FX rack, multi-track Video Editor, Vocal Stem Splitter, WAV/MP3/WebM export, and speech synthesis work offline without any API key.'}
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
                {t.settingsPwaTitle || 'Cross-Platform App Installation (PWA)'}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {t.settingsPwaDesc || 'Install VoiceForge on Windows, macOS, Android, and iOS for full-screen standalone studio access and offline guide caching.'}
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
                {isHindi
                  ? 'गोपनीयता नीति, नियम और डेटा प्रकटीकरण'
                  : isHinglish
                  ? 'Privacy Policy, Terms aur Data Disclosure'
                  : 'Privacy Policy, Terms & Data Disclosure'}
              </h2>
              <p className={`${pwaTypo.bodyClass} text-sm mt-0.5`}>
                {isHindi
                  ? 'डिवाइस अनुमतियाँ (माइक, कैमरा), वेंडर दायित्व, 18 वर्ष से कम सुरक्षा, डेटा अधिकार, नॉमिनी विकल्प और 90-दिन शिकायत निवारण देखें।'
                  : isHinglish
                  ? 'Device permissions (Mic, Camera), vendor responsibility, under-18 safeguards, user rights, nominee option aur 90-day grievance details dekhein.'
                  : 'Review device permissions (Microphone, Camera), vendor accountability, under-18 safeguards, user rights, nominee option, and 90-day grievance redressal.'}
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
              {isHindi ? 'गोपनीयता नीति' : isHinglish ? 'Privacy Policy' : 'View Privacy Policy'}
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              variant="dark"
              onClick={() => onOpenLegal?.('terms')}
              className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-cyan-300 whitespace-nowrap"
            >
              {isHindi ? 'नियम और शर्तें' : isHinglish ? 'Terms & Conditions' : 'Terms & Conditions'}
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
              {t.settingsStorageTitle || 'Local Storage'}:{' '}
              <strong className={`${storageTypo.titleClass} text-sm font-bold`}>{recordingsCount}</strong>{' '}
              {t.settingsStorageSavedTakes || (recordingsCount === 1 ? 'saved vocal take' : 'saved vocal takes')}
            </span>
          </div>
          {idbStats && (
            <span className="vf-text-plate-compact inline-block tabular-nums">
              <span className={`${storageTypo.valueClass} text-xs font-bold`}>
                Used {idbStats.usageMb} MB / {idbStats.quotaMb} MB quota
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
              Clears your saved voice recordings, scores, WPM logs, and daily practice streak back to zero.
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
                Confirm Progress &amp; Recordings Reset
              </h3>
              <p className={`${resetTypo.bodyClass} text-xs`}>
                This permanently removes all saved studio takes from local device storage, along with your streak, XP, scores, and WPM logs. Saved AI keys stay untouched.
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
                <span>Yes, Reset All Progress</span>
              </button>
            </div>
          </div>
        )}

        {resetNotice && (
          <p role="status" className="text-xs font-medium vf-ink-emerald">
            {resetNotice}
          </p>
        )}
      </section>
    </div>
  );
});
