import React from 'react';
import type {LegalSectionId} from '../data/legalData';
import {getUiStrings, tKey} from '../utils/i18n';
import {BrandLockup} from './BrandLogo';

interface FooterProps {
  uiLanguage: string;
  onOpenLegal: (section: LegalSectionId) => void;
}

export const Footer: React.FC<FooterProps> = React.memo(({uiLanguage, onOpenLegal}) => {
  const t = React.useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const links: Array<{id: LegalSectionId; label: string}> = [
    {id: 'privacy', label: t.footerPrivacy},
    {id: 'terms', label: t.footerTerms},
    {id: 'disclaimer', label: t.footerDisclaimer},
    {id: 'about', label: t.footerAbout},
    {id: 'contact', label: t.footerContact},
  ];

  return (
    <footer className="mt-16 border-t border-sky-300/15 bg-[#060913]/95 pb-20 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-6 py-8">
        <div className="vf-font-poppins text-sm vf-ink-light space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <BrandLockup compact showSubline={false} />
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="vf-font-dancing text-base vf-ink-warm">{t.footerFraming}</span>
          </div>
          <p className="text-xs text-slate-400">
            © 2026 Voice &amp; Dub Forge. All rights reserved.
          </p>
        </div>

        <nav aria-label={tKey(uiLanguage, 'footer.legalNavAria')} className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onOpenLegal(link.id)}
              className="vf-font-raleway text-sm font-medium vf-ink-light hover:text-amber-300 hover:underline transition-colors whitespace-nowrap"
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
});
