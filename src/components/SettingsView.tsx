import React, {useEffect, useState} from 'react';
import {Database, KeyRound, Smartphone, Trash2} from 'lucide-react';
import {getIdbStorageEstimate} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';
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
}

export const SettingsView: React.FC<SettingsViewProps> = React.memo(({
  uiLanguage = 'English',
  storageWarning = '',
  recordingsCount = 0,
  onByokKeyChange,
  onResetProgress,
}) => {
  const t = getUiStrings(uiLanguage);
  const [resetNotice, setResetNotice] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [idbStats, setIdbStats] = useState<{usageMb: number; quotaMb: number} | null>(null);

  useEffect(() => {
    let active = true;
    void getIdbStorageEstimate().then((est) => {
      if (active) setIdbStats(est);
    });
    return () => {
      active = false;
    };
  }, [recordingsCount]);

  const confirmResetProgress = () => {
    onResetProgress();
    setConfirmResetOpen(false);
    setResetNotice(
      'Your progress, saved recordings, AI scores, WPM, and daily streak have been reset to zero.',
    );
    window.setTimeout(() => setResetNotice(''), 5000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold text-slate-100">{t.settingsHeading}</h1>
        <p className="text-base text-slate-400">{t.settingsSubtitle}</p>
      </div>

      {/* Multi-Provider AI Vault */}
      <section
        aria-labelledby="byok-setup-heading"
        data-cosmic-theme="gold-core"
        className="vf-cosmic-surface rounded-xl p-6 space-y-5"
      >
        <CosmicSceneBackdrop variant="byok_vault_shield" />
        <div className="flex items-start gap-3 border-b border-white/[0.07] pb-4">
          <KeyRound className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <h2 id="byok-setup-heading" className="text-lg font-semibold text-slate-100">
              {t.byokModalTitle}
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">{t.byokModalSubtitle}</p>
          </div>
        </div>

        <AiProviderVault uiLanguage={uiLanguage} onConfigUpdated={onByokKeyChange} />

        <div className="vf-cosmic-subcard rounded-lg p-4 space-y-1.5 text-xs">
          <div className="font-semibold text-slate-200">Works 100% Offline (No Key Required)</div>
          <p className="text-slate-400 leading-relaxed">
            Mic recording, live pitch/dB telemetry, character presets, Voice FX rack, multi-track
            Video Editor, Vocal Stem Splitter, WAV/MP3/WebM export, and speech synthesis work
            offline without any API key.
          </p>
        </div>
      </section>

      {/* Cross-Platform PWA Installation */}
      <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_pwa_beacon" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                Cross-Platform App Installation (PWA)
              </h2>
              <p className="text-sm text-slate-400">
                Install VoiceForge on Windows, macOS, Android, and iOS for full-screen standalone
                studio access and offline guide caching.
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>
      </section>

      {/* Local Data Reset & IndexedDB Storage Inspector */}
      <section data-cosmic-theme="crimson-duel" className="vf-cosmic-surface rounded-xl p-6 space-y-4">
        <CosmicSceneBackdrop variant="settings_red_dwarf" />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg vf-cosmic-subcard px-4 py-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-300">
            <Database className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Local Storage:{' '}
              <strong className="text-slate-100">{recordingsCount}</strong> saved vocal take
              {recordingsCount === 1 ? '' : 's'}
            </span>
          </div>
          {idbStats && (
            <span className="font-mono text-slate-400 tabular-nums">
              Used {idbStats.usageMb} MB / {idbStats.quotaMb} MB quota
            </span>
          )}
        </div>

        {storageWarning && (
          <p
            role="alert"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200"
          >
            {storageWarning}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">{t.resetProgressBtn}</h2>
            <p className="text-xs text-slate-400 mt-1">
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
              <h3 id="reset-confirm-title" className="text-sm font-semibold text-red-300">
                Confirm Progress &amp; Recordings Reset
              </h3>
              <p className="text-xs text-slate-300">
                This permanently removes all saved studio takes from local device storage, along with your streak, XP, scores, and WPM logs. Saved AI keys stay untouched.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[36px] rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-200"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={confirmResetProgress}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-red-600 hover:bg-red-500 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Reset All Progress</span>
              </button>
            </div>
          </div>
        )}

        {resetNotice && (
          <p role="status" className="text-xs font-medium text-emerald-400">
            {resetNotice}
          </p>
        )}
      </section>
    </div>
  );
});
