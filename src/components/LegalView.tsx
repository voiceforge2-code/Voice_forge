import React, {useState} from 'react';
import {ArrowLeft, Loader2, Send} from 'lucide-react';
import {LEGAL_DOCUMENTS, type LegalSectionId} from '../data/legalData';

interface LegalViewProps {
  sectionId: LegalSectionId;
  onSelectSection: (id: LegalSectionId) => void;
  onBackHome: () => void;
}

export const LegalView: React.FC<LegalViewProps> = ({
  sectionId,
  onSelectSection,
  onBackHome,
}) => {
  const doc = LEGAL_DOCUMENTS[sectionId];
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState('');
  const [submitError, setSubmitError] = useState('');

  const tabs: Array<{id: LegalSectionId; label: string}> = [
    {id: 'privacy', label: 'Privacy Policy'},
    {id: 'terms', label: 'Terms & Conditions'},
    {id: 'disclaimer', label: 'Disclaimer'},
    {id: 'about', label: 'About Us'},
    {id: 'contact', label: 'Contact Us'},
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
        className="min-h-[40px] inline-flex items-center gap-2 text-sm font-medium text-amber-400 hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Return to VoiceForge Home</span>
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
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab.id === sectionId
                ? 'bg-amber-500 text-slate-950'
                : 'border border-white/[0.07] bg-[#11151E] text-slate-300 hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <article className="vf-cosmic-surface rounded-xl p-6 sm:p-8 space-y-6">
        <header className="border-b border-white/[0.07] pb-4 space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
            {doc.title}
          </h1>
          <p className="text-xs text-slate-400">Last updated: {doc.updatedAt}</p>
        </header>

        <div className="space-y-5">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-100">{sec.heading}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{sec.body}</p>
            </section>
          ))}
        </div>

        {sectionId === 'contact' && (
          <form
            onSubmit={(e) => void handleContactSubmit(e)}
            className="border-t border-white/[0.07] pt-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-100">Send a Studio Message</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="contact-name" className="block text-xs text-slate-300">
                  Your Name
                </label>
                <input
                  id="contact-name"
                  name="contactName"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-sm text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="block text-xs text-slate-300">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  name="contactEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-sm text-slate-100"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="contact-msg" className="block text-xs text-slate-300">
                Message
              </label>
              <textarea
                id="contact-msg"
                name="contactMessage"
                rows={3}
                required
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#090C12] p-3 text-sm text-slate-100"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isSubmitting ? 'Sending...' : 'Send Inquiry'}</span>
              </button>
              {submitNotice && (
                <span role="status" className="text-xs text-emerald-400">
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
      </article>
    </div>
  );
};
