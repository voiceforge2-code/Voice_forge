import React, {useState} from 'react';
import {ArrowLeft, Loader2, Send} from 'lucide-react';
import {getLegalDocuments, type LegalSectionId} from '../data/legalData';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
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
  const isHinglish = uiLanguage.toLowerCase().includes('hinglish');
  const isHindi = !isHinglish && (uiLanguage.toLowerCase().includes('hindi') || uiLanguage.toLowerCase().includes('हिन्दी'));
  const doc = getLegalDocuments(uiLanguage)[sectionId];
  const pageTypo = getPageTypography('legal');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState('');
  const [submitError, setSubmitError] = useState('');

  const tabs: Array<{id: LegalSectionId; label: string}> = [
    {id: 'privacy', label: isHindi ? 'गोपनीयता नीति' : isHinglish ? 'Privacy Policy' : 'Privacy Policy'},
    {id: 'terms', label: isHindi ? 'नियम और शर्तें' : isHinglish ? 'Terms & Conditions' : 'Terms & Conditions'},
    {id: 'disclaimer', label: isHindi ? 'अस्वीकरण' : isHinglish ? 'Disclaimer' : 'Disclaimer'},
    {id: 'about', label: isHindi ? 'हमारे बारे में' : isHinglish ? 'About Us' : 'About Us'},
    {id: 'contact', label: isHindi ? 'संपर्क करें' : isHinglish ? 'Contact Us' : 'Contact Us'},
  ];

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitNotice('');
    setSubmitError('');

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
      const data = (await res.json()) as {ok?: boolean; notice?: string; error?: string};
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not submit inquiry right now.');
      }
      setSubmitNotice(
        data.notice || 'Thank you — your studio inquiry has been submitted to support@voice-forge.in.',
      );
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Failed to submit inquiry. Please email support@voice-forge.in directly.',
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
        <ArrowLeft className="w-4 h-4" />
        <span>{isHindi ? 'VoiceForge होम पर वापस जाएं' : isHinglish ? 'VoiceForge Home par wapas jao' : 'Return to VoiceForge Home'}</span>
      </button>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSubmitNotice('');
              setSubmitError('');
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
              {isHindi ? 'अंतिम अद्यतन' : isHinglish ? 'Last updated' : 'Last updated'}: {doc.updatedAt}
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
                {isHindi ? 'स्टूडियो संदेश भेजें' : isHinglish ? 'Studio Message Bhejein' : 'Send a Studio Message'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className={`block text-xs ${pageTypo.kickerClass}`}>
                    {isHindi ? 'आपका नाम' : isHinglish ? 'Aapka Naam' : 'Your Name'}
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
                    {isHindi ? 'ईमेल पता' : isHinglish ? 'Email Address' : 'Email Address'}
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
                  {isHindi ? 'संदेश' : isHinglish ? 'Message' : 'Message'}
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
                  <span>{isSubmitting ? (isHindi ? 'भेजा जा रहा है...' : isHinglish ? 'Bhej rahe hain...' : 'Sending...') : (isHindi ? 'पूछताछ भेजें' : isHinglish ? 'Inquiry Bhejo' : 'Send Inquiry')}</span>
                </button>
                {submitNotice && (
                  <span role="status" className="text-xs vf-ink-emerald">
                    {submitNotice}
                  </span>
                )}
                {submitError && (
                  <span role="alert" className="text-xs text-red-300">
                    {submitError}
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
