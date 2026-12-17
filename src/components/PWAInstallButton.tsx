import React, {useState} from 'react';
import {Download, X, Smartphone, Laptop} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {getUiStrings} from '../utils/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
  uiLanguage?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false, uiLanguage = 'English'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = getUiStrings(uiLanguage);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const installLabel = isIOS ? (t.installIosBtn || 'Install') : (t.installAppBtn || 'Install App');

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
          compact
            ? 'min-h-[36px] px-3 py-1.5 text-xs bg-amber-500 text-slate-950 hover:bg-amber-400'
            : 'min-h-[42px] px-4 py-2 text-sm bg-amber-500 text-slate-950 hover:bg-amber-400'
        }`}
        aria-label={installLabel}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{installLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-xl bg-[#11151E] border border-white/[0.08] p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-install-title" className="text-lg font-semibold text-slate-100">
                  {t.installModalTitle || 'Install VoiceForge'}
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  {t.installModalSubtitle || 'Run VoiceForge as a standalone app on desktop or mobile.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-slate-300">
              {isIOS ? (
                <div className="rounded-lg bg-[#090C12] border border-white/[0.07] p-4 space-y-2">
                  <div className="flex items-center gap-2 font-medium text-amber-400">
                    <Smartphone className="w-4 h-4" />
                    <span>iPhone &amp; iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                    <li>Tap <strong>Share</strong> in the Safari toolbar.</li>
                    <li>Select <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to open VoiceForge full screen.</li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-lg bg-[#090C12] border border-white/[0.07] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-medium text-amber-400">
                      <Laptop className="w-4 h-4" />
                      <span>Desktop (Chrome / Edge)</span>
                    </div>
                    <p className="text-slate-300 text-xs leading-relaxed">
                      Click the install icon in your address bar, or open the browser menu and select{' '}
                      <strong>Install VoiceForge</strong>.
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#090C12] border border-white/[0.07] p-4 space-y-1.5">
                    <div className="flex items-center gap-2 font-medium text-amber-400">
                      <Smartphone className="w-4 h-4" />
                      <span>Mobile (Android &amp; iOS)</span>
                    </div>
                    <p className="text-slate-300 text-xs leading-relaxed">
                      In Android Chrome, choose <strong>Add to Home screen</strong>. In iOS Safari, tap{' '}
                      <strong>Share → Add to Home Screen</strong>.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-lg border border-slate-800 bg-[#090C12] hover:bg-slate-800/70 text-sm font-medium text-slate-100 transition-colors"
            >
              {t.doneBtn || 'Done'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
