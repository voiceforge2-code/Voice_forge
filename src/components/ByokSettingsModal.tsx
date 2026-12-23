import React, {useEffect} from 'react';
import {KeyRound, X} from 'lucide-react';
import {getUiStrings, isRtlLanguage} from '../utils/i18n';
import {AiProviderVault} from './AiProviderVault';

export const GOOGLE_AI_STUDIO_KEY_URL = 'https://aistudio.google.com/app/apikey';

interface ByokSettingsModalProps {
  isOpen: boolean;
  uiLanguage?: string;
  byokKey: string;
  onSaveKey: (nextKey: string) => void;
  onClose: () => void;
}

export const ByokSettingsModal: React.FC<ByokSettingsModalProps> = ({
  isOpen,
  uiLanguage = 'English',
  onSaveKey,
  onClose,
}) => {
  const t = getUiStrings(uiLanguage);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="byok-modal-title"
        dir={isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr'}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-600/80 bg-[#060911] shadow-2xl p-5 sm:p-6 space-y-5 text-slate-100"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg border border-amber-400/50 bg-amber-500/15 p-2 text-amber-300 shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 id="byok-modal-title" className="vf-font-playfair text-white text-lg sm:text-xl font-bold">
                {t.byokModalTitle}
              </h2>
              <p className="vf-font-raleway text-slate-300 text-xs sm:text-sm mt-0.5 leading-relaxed">
                {t.byokModalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeEditorBtn}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-slate-600 bg-[#0D1320] text-slate-100 hover:text-white hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AiProviderVault uiLanguage={uiLanguage} onConfigUpdated={onSaveKey} />
      </div>
    </div>
  );
};
