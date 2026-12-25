import React, {useState} from 'react';
import {ArrowLeft, Loader2, Send} from 'lucide-react';
import {getLegalDocuments, type LegalSectionId} from '../data/legalData';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  type UiMessage,
} from '../utils/i18n';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface LegalViewProps {
  sectionId: LegalSectionId;
  onSelectSection: (id: LegalSectionId) => void;
  onBackHome: () => void;
  uiLanguage?: string;
}

export const LegalView: React.FC<LegalViewProps> = ({
  sectionId,
  onSelectSection,
  onBackHome,
  uiLanguage = 'English',
}) => {
  const t = getUiStrings(uiLanguage);
  const doc = getLegalDocuments(uiLanguage)[sectionId];
  const pageTypo = getPageTypography('legal');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<UiMessage>(null);
  const [submitError, setSubmitError] = useState<UiMessage>(null);
  const [submitMailtoUrl, setSubmitMailtoUrl] = useState<string>('');

  const tabs: Array<{id: LegalSectionId; label: string}> = [
    {id: 'privacy', label: t.footerPrivacy},
    {id: 'terms', label: t.footerTerms},
    {id: 'disclaimer', label: t.footerDisclaimer},
    {id: 'about', label: t.footerAbout},
    {id: 'contact', label: t.footerContact},
  ];

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitNotice(null);
    setSubmitError(null);
    setSubmitMailtoUrl('');

    if (!name.trim() || !email.trim() || !message.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        notice?: string;
        error?: string;
        mailtoUrl?: string;
      };
      if (!res.ok || !data.ok) {
        if (typeof data.mailtoUrl === 'string' && data.mailtoUrl.startsWith('mailto:')) {
          setSubmitMailtoUrl(data.mailtoUrl);
        }
        setSubmitError(data.error || msg('legal.submitError'));
        return;
      }
      setSubmitNotice(data.notice || msg('legal.submitSuccess'));
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      const fallbackSubject = encodeURIComponent(`Voice & Dub Forge Support Inquiry from ${name.trim()}`);
      const fallbackBody = encodeURIComponent(`${message.trim()}\n\nReply to: ${email.trim()}`);
      setSubmitMailtoUrl(`mailto:support@voice-forge.in?subject=${fallbackSubject}&body=${fallbackBody}`);
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : msg('legal.submitFailedEmail'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        type="button"
        onClick={onBackHome}
        className="min-h-[40px] inline-flex items-center gap-2 vf-font-montserrat text-sm font-bold vf-ink-warm hover:underline"
      >
        <ArrowLeft className="w-4 h-4 rtl-flip" />
        <span>{tKey(uiLanguage, 'legal.backHome')}</span>
      </button>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubmitNotice(null);
              setSubmitError(null);
              onSelectSection(tab.id);
            }}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg vf-font-montserrat text-xs font-bold transition-colors whitespace-nowrap ${
              tab.id === sectionId
                ? 'bg-amber-400 vf-ink-dark'
                : 'border border-white/[0.08] bg-[#11151E] vf-ink-white hover:text-amber-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <article data-cosmic-theme="indigo-warp" className="vf-cosmic-surface rounded-xl p-6 sm:p-8 space-y-6">
        <CosmicSceneBackdrop variant="legal_document_stage" />
        <div className="vf-text-plate space-y-6">
          <header className="border-b border-white/[0.08] pb-4 space-y-1">
            <h1 className={`${pageTypo.pageHeroClass} text-3xl sm:text-4xl font-bold`}>
              {doc.title}
            </h1>
            <p className={`${pageTypo.kickerClass} text-xs`}>
              {tKey(uiLanguage, 'legal.lastUpdatedLabel')}: {doc.updatedAt}
            </p>
          </header>

          <div className="space-y-5">
            {doc.sections.map((sec, idx) => {
              const secTypo = getCardTypography('legal', idx + 1);
              return (
                <section key={sec.heading} className="space-y-1.5">
                  <h2 className={`${secTypo.titleClass} text-lg font-bold`}>{sec.heading}</h2>
                  <p className={`${secTypo.bodyClass} text-sm leading-relaxed`}>{sec.body}</p>
                </section>
              );
            })}
          </div>

          {sectionId === 'contact' && (
            <form
              onSubmit={(e) => void handleContactSubmit(e)}
              className="border-t border-white/[0.08] pt-5 space-y-4"
            >
              <h2 className={`${pageTypo.sectionHeaderClass} text-lg font-bold`}>
                {tKey(uiLanguage, 'legal.sendMessageHeading')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className={`block text-xs ${pageTypo.kickerClass}`}>
                    {tKey(uiLanguage, 'legal.yourNameLabel')}
                  </label>
                  <input
                    id="contact-name"
                    name="contactName"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 vf-font-poppins text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className={`block text-xs ${pageTypo.kickerClass}`}>
                    {tKey(uiLanguage, 'legal.emailAddressLabel')}
                  </label>
                  <input
                    id="contact-email"
                    name="contactEmail"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 vf-font-poppins text-sm text-white"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-msg" className={`block text-xs ${pageTypo.kickerClass}`}>
                  {tKey(uiLanguage, 'legal.messageLabel')}
                </label>
                <textarea
                  id="contact-msg"
                  name="contactMessage"
                  rows={3}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#090C12] p-3 vf-font-poppins text-sm text-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 px-5 py-2 vf-font-montserrat text-sm font-extrabold vf-ink-dark disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>
                    {isSubmitting
                      ? tKey(uiLanguage, 'legal.sendingBtn')
                      : tKey(uiLanguage, 'legal.sendInquiryBtn')}
                  </span>
                </button>
                {submitNotice && (
                  <span role="status" className="text-xs vf-ink-emerald">
                    {resolveUiMessage(uiLanguage, submitNotice)}
                  </span>
                )}
                {submitError && (
                  <span role="alert" className="text-xs text-red-300 space-x-2">
                    <span>{resolveUiMessage(uiLanguage, submitError)}</span>
                    {submitMailtoUrl && (
                      <a
                        href={submitMailtoUrl}
                        className="underline font-bold text-amber-300 hover:text-amber-200"
                      >
                        Email support@voice-forge.in directly
                      </a>
                    )}
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      </article>
    </div>
  );
};
