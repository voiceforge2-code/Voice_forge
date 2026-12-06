import React from 'react';
import type {LegalSectionId} from '../data/legalData';
import {getUiStrings} from '../utils/i18n';

interface FooterProps {
  uiLanguage: string;
  onOpenLegal: (section: LegalSectionId) => void;
}

export const Footer: React.FC<FooterProps> = ({uiLanguage, onOpenLegal}) => {
  const t = getUiStrings(uiLanguage);
  const links: Array<{id: LegalSectionId; label: string}> = [
    {id: 'privacy', label: t.footerPrivacy},
    {id: 'terms', label: t.footerTerms},
    {id: 'disclaimer', label: t.footerDisclaimer},
    {id: 'about', label: t.footerAbout},
    {id: 'contact', label: t.footerContact},
  ];

  return (
    <footer className="mt-16 border-t border-sky-300/15 bg-[#060913]/80 backdrop-blur-lg pb-20 md:pb-8">
      <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-6 py-8">
        <div className="text-sm text-slate-400">
          <span className="font-display font-semibold text-slate-200">VoiceForge</span>
          <span className="mx-2 text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>{t.footerFraming}</span>
        </div>

        <nav aria-label="Legal and company links" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onOpenLegal(link.id)}
              className="text-sm text-slate-400 hover:text-amber-400 hover:underline transition-colors whitespace-nowrap"
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
};
