import React, {useEffect, useMemo, useState} from 'react';
import {
  X,
  Lock,
  Mail,
  User,
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
  FileText,
  Loader2,
} from 'lucide-react';
import {
  authenticateWithEmail,
  authenticateWithGoogle,
  requestPasswordReset,
  validateEmailStrict,
  validatePasswordStrength,
  type AuthSession,
} from '../utils/auth';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface AuthModalProps {
  uiLanguage: string;
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
  onOpenLegal?: (section: 'privacy' | 'terms') => void;
}

const GoogleMark: React.FC<{className?: string}> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.18-2.08H12z"
    />
    <path
      fill="#34A853"
      d="M12 21.8c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64C4.57 19.51 8.01 21.8 12 21.8z"
    />
    <path
      fill="#FBBC05"
      d="M6.3 13.54A5.77 5.77 0 0 1 6 11.7c0-.64.11-1.26.3-1.84V7.22H2.89A9.77 9.77 0 0 0 1.85 11.7c0 1.58.38 3.07 1.04 4.48l3.41-2.64z"
    />
    <path
      fill="#4285F4"
      d="M12 5.66c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.62 14.74 1.6 12 1.6 8.01 1.6 4.57 3.89 2.89 7.22l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
    />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({
  uiLanguage,
  isOpen,
  onClose,
  onAuthenticated,
  onOpenLegal,
}) => {
  const langLower = uiLanguage.toLowerCase();
  const isHinglish = langLower.includes('hinglish');
  const isHindi = !isHinglish && (langLower.includes('hindi') || langLower.includes('हिन्दी'));

  const copy = useMemo(() => {
    if (isHindi) {
      return {
        signupTitle: 'वॉइसफोर्ज खाता बनाएँ',
        forgotTitle: 'पासवर्ड रीसेट करें',
        loginTitle: 'वॉइसफोर्ज में साइन इन करें',
        subtitle: 'अपनी स्टूडियो प्रोफ़ाइल और प्रगति सहेजें',
        continueGoogle: 'Google से जारी रखें',
        openingGoogle: 'Google खुल रहा है...',
        orEmail: 'या ईमेल से',
        displayNameLabel: 'डिस्प्ले नाम',
        displayNamePlaceholder: 'उदा. आरव शर्मा',
        emailLabel: 'ईमेल पता',
        passwordLabel: 'पासवर्ड (कम से कम 8 अक्षर, A-Z, a-z, अंक/चिह्न)',
        forgotLink: 'पासवर्ड भूल गए?',
        acceptTermsPrefix: 'मैं स्वीकार करता हूँ',
        termsLabel: 'नियम और शर्तें',
        privacyLabel: 'गोपनीयता नीति और डेटा प्रकटीकरण',
        requiredTag: 'आवश्यक',
        marketingLabel: 'स्टूडियो अपडेट और नए फीचर्स की जानकारी प्राप्त करें (वैकल्पिक)',
        under18Note: '18 वर्ष से कम आयु के उपयोगकर्ताओं के लिए अभिभावक की सहमति आवश्यक है।',
        processing: 'कृपया प्रतीक्षा करें...',
        signupBtn: 'खाता बनाएँ',
        forgotBtn: 'रीसेट लिंक भेजें',
        loginBtn: 'साइन इन करें',
        noAccount: 'खाता नहीं है?',
        signUpLink: 'साइन अप करें',
        haveAccount: 'पहले से खाता है?',
        signInLink: 'साइन इन करें',
        consentError: 'खाता बनाने के लिए नियम और शर्तें तथा गोपनीयता नीति स्वीकार करना अनिवार्य है।',
        googleConsentError: 'Google से साइन अप करने के लिए कृपया नियम और शर्तें तथा गोपनीयता नीति स्वीकार करें।',
        legalNote: 'जारी रखने से पहले हमारी नीतियाँ पढ़ें:',
      };
    }
    if (isHinglish) {
      return {
        signupTitle: 'VoiceForge Account Banayein',
        forgotTitle: 'Password Reset Karein',
        loginTitle: 'VoiceForge mein Sign In Karein',
        subtitle: 'Apni studio profile aur progress save karein',
        continueGoogle: 'Continue with Google',
        openingGoogle: 'Google khul raha hai...',
        orEmail: 'ya email se',
        displayNameLabel: 'Display Name',
        displayNamePlaceholder: 'jaise Star Performer',
        emailLabel: 'Email Address',
        passwordLabel: 'Password (min 8 chars, A-Z, a-z, number/symbol)',
        forgotLink: 'Password bhool gaye?',
        acceptTermsPrefix: 'Main accept karta hoon',
        termsLabel: 'Terms & Conditions',
        privacyLabel: 'Privacy Policy aur Data Disclosure',
        requiredTag: 'zaroori',
        marketingLabel: 'Studio updates aur naye features paayein (optional)',
        under18Note: '18 saal se kam umr ke users ke liye parent/guardian consent zaroori hai.',
        processing: 'Please wait...',
        signupBtn: 'Create Account',
        forgotBtn: 'Send Reset Link',
        loginBtn: 'Sign In',
        noAccount: 'Account nahi hai?',
        signUpLink: 'Sign Up Karein',
        haveAccount: 'Pehle se account hai?',
        signInLink: 'Sign In Karein',
        consentError: 'Account banane ke liye Terms & Conditions aur Privacy Policy accept karna zaroori hai.',
        googleConsentError: 'Google se sign up karne ke liye Terms & Conditions aur Privacy Policy accept karein.',
        legalNote: 'Aage badhne se pehle hamari policies dekhein:',
      };
    }
    return {
      signupTitle: 'Create VoiceForge Account',
      forgotTitle: 'Reset Password',
      loginTitle: 'Sign In to VoiceForge',
      subtitle: 'Save your studio profile and vocal progress',
      continueGoogle: 'Continue with Google',
      openingGoogle: 'Opening Google...',
      orEmail: 'or continue with email',
      displayNameLabel: 'Display Name',
      displayNamePlaceholder: 'e.g. Star Performer',
      emailLabel: 'Email Address',
      passwordLabel: 'Password (min 8 chars, A-Z, a-z, number/symbol)',
      forgotLink: 'Forgot password?',
      acceptTermsPrefix: 'I accept the',
      termsLabel: 'Terms & Conditions',
      privacyLabel: 'Privacy Policy & Data Disclosure',
      requiredTag: 'required',
      marketingLabel: 'Receive studio updates & feature news (optional)',
      under18Note: 'Users under 18 require verifiable parental or guardian consent.',
      processing: 'Signing in...',
      signupBtn: 'Create Account',
      forgotBtn: 'Send Reset Instructions',
      loginBtn: 'Sign In',
      noAccount: "Don't have an account?",
      signUpLink: 'Sign Up',
      haveAccount: 'Already have an account?',
      signInLink: 'Sign In',
      consentError: 'You must accept the Terms & Conditions and Privacy Policy to create an account.',
      googleConsentError: 'Please accept the Terms & Conditions and Privacy Policy before signing up with Google.',
      legalNote: 'Review our policies:',
    };
  }, [isHindi, isHinglish]);

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptMarketing, setAcceptMarketing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [loadingAction, setLoadingAction] = useState<'idle' | 'email' | 'google'>('idle');

  const isBusy = loadingAction !== 'idle';

  // Strictly keep all consent checkboxes unchecked on mount, open/close, reset, mode switch, or language change
  useEffect(() => {
    setAcceptTerms(false);
    setAcceptPrivacy(false);
    setAcceptMarketing(false);
  }, [isOpen, mode, uiLanguage]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg('');
      setNoticeMsg('');
      setPassword('');
      setShowPassword(false);
      setLoadingAction('idle');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg('');
    setNoticeMsg('');

    if (mode === 'forgot') {
      const emailCheck = validateEmailStrict(email, uiLanguage);
      if (!emailCheck.isValid) {
        setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
        return;
      }
      setLoadingAction('email');
      const res = await requestPasswordReset(email, uiLanguage);
      setLoadingAction('idle');
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.notice) {
        setNoticeMsg(res.notice);
      }
      return;
    }

    const emailCheck = validateEmailStrict(email, uiLanguage);
    if (!emailCheck.isValid) {
      setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
      return;
    }

    const pwdCheck = validatePasswordStrength(password, uiLanguage);
    if (!pwdCheck.isValid) {
      setErrorMsg(pwdCheck.error || 'Password does not meet security requirements.');
      return;
    }

    if (mode === 'signup' && (!acceptTerms || !acceptPrivacy)) {
      setErrorMsg(copy.consentError);
      return;
    }

    setLoadingAction('email');
    const res = await authenticateWithEmail(email, password, mode === 'signup', displayName, uiLanguage);
    setLoadingAction('idle');

    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (res.verificationPending && res.notice) {
      setNoticeMsg(res.notice);
      return;
    }
    if (res.session) {
      onAuthenticated(res.session);
      onClose();
    }
  };

  const handleGoogleAuth = async () => {
    if (isBusy) return;
    setErrorMsg('');
    setNoticeMsg('');

    if (mode === 'signup' && (!acceptTerms || !acceptPrivacy)) {
      setErrorMsg(copy.googleConsentError);
      return;
    }

    setLoadingAction('google');
    const res = await authenticateWithGoogle(uiLanguage);

    if (res.error) {
      setLoadingAction('idle');
      setErrorMsg(res.error);
      return;
    }
    if (res.notice) {
      setNoticeMsg(res.notice);
    }
    if (res.session) {
      setLoadingAction('idle');
      onAuthenticated(res.session);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
    >
      <div
        data-cosmic-theme="sapphire-prism"
        className="relative w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl vf-cosmic-surface border border-white/[0.12] p-5 sm:p-6 shadow-2xl overflow-hidden"
      >
        <CosmicSceneBackdrop variant="settings_offline_card" />

        {/* Fixed Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 shrink-0">
          <div className="flex items-center gap-2.5 vf-text-plate min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/25 border border-amber-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="text-base font-bold vf-ink-white leading-snug break-words">
                {mode === 'signup'
                  ? copy.signupTitle
                  : mode === 'forgot'
                  ? copy.forgotTitle
                  : copy.loginTitle}
              </h2>
              <p className="text-[11px] vf-ink-light leading-snug break-words">{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors shrink-0"
            aria-label="Close sign-in window"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Non-Clipping Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar py-3 space-y-3.5 pr-0.5">
          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 leading-relaxed break-words">
              {errorMsg}
            </div>
          )}

          {noticeMsg && (
            <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs vf-ink-emerald leading-relaxed break-words">
              {noticeMsg}
            </div>
          )}

          {mode !== 'forgot' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGoogleAuth()}
              className="w-full min-h-[42px] flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-white/[0.14] bg-[#11151E] hover:bg-white/[0.08] disabled:opacity-55 disabled:cursor-not-allowed text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm"
            >
              {loadingAction === 'google' ? (
                <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
              ) : (
                <GoogleMark className="w-4 h-4 shrink-0" />
              )}
              <span>{loadingAction === 'google' ? copy.openingGoogle : copy.continueGoogle}</span>
            </button>
          )}

          {mode !== 'forgot' && (
            <div className="relative flex py-0.5 items-center">
              <div className="flex-grow border-t border-white/[0.1]"></div>
              <span className="flex-shrink mx-3 text-[11px] text-slate-400 uppercase tracking-wider">
                {copy.orEmail}
              </span>
              <div className="flex-grow border-t border-white/[0.1]"></div>
            </div>
          )}

          <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            {mode === 'signup' && (
              <div className="space-y-1">
                <label htmlFor="auth-display-name" className="block text-xs font-medium vf-ink-light">
                  {copy.displayNameLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-display-name"
                    type="text"
                    disabled={isBusy}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={copy.displayNamePlaceholder}
                    className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-3 text-sm text-white focus:border-amber-400 focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="auth-email" className="block text-xs font-medium vf-ink-light">
                {copy.emailLabel}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  disabled={isBusy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@domain.com"
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-3 text-sm text-white focus:border-amber-400 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="block text-xs font-medium vf-ink-light">
                    {copy.passwordLabel}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg('');
                        setNoticeMsg('');
                      }}
                      className="text-xs text-amber-400 hover:underline shrink-0 disabled:opacity-50"
                    >
                      {copy.forgotLink}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    disabled={isBusy}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-10 text-sm text-white focus:border-amber-400 focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0A0D16] p-3 text-xs text-slate-300">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    id="consent-terms"
                    type="checkbox"
                    disabled={isBusy}
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 shrink-0"
                  />
                  <span>
                    {copy.acceptTermsPrefix}{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onClose();
                        onOpenLegal?.('terms');
                      }}
                      className="text-amber-400 underline hover:text-amber-300 font-semibold"
                    >
                      {copy.termsLabel}
                    </button>{' '}
                    ({copy.requiredTag})
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    id="consent-privacy"
                    type="checkbox"
                    disabled={isBusy}
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 shrink-0"
                  />
                  <span>
                    {copy.acceptTermsPrefix}{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onClose();
                        onOpenLegal?.('privacy');
                      }}
                      className="text-amber-400 underline hover:text-amber-300 font-semibold"
                    >
                      {copy.privacyLabel}
                    </button>{' '}
                    ({copy.requiredTag})
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    id="consent-marketing"
                    type="checkbox"
                    disabled={isBusy}
                    checked={acceptMarketing}
                    onChange={(e) => setAcceptMarketing(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 shrink-0"
                  />
                  <span>{copy.marketingLabel}</span>
                </label>

                <p className="text-[11px] text-slate-400 pt-0.5 leading-snug">{copy.under18Note}</p>
              </div>
            )}

            <div className="pt-1">
              <Tactile3DButton
                type="submit"
                variant="amber"
                disabled={isBusy}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold shadow-lg"
              >
                {loadingAction === 'email' && (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                )}
                <span>
                  {loadingAction === 'email'
                    ? copy.processing
                    : mode === 'signup'
                    ? copy.signupBtn
                    : mode === 'forgot'
                    ? copy.forgotBtn
                    : copy.loginBtn}
                </span>
                {loadingAction !== 'email' && <ArrowRight className="w-4 h-4" />}
              </Tactile3DButton>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              {mode === 'login' ? (
                <>
                  <span className="text-slate-400">{copy.noAccount}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg('');
                      setNoticeMsg('');
                    }}
                    className="font-bold text-amber-400 hover:underline disabled:opacity-50"
                  >
                    {copy.signUpLink}
                  </button>
                </>
              ) : (
                <>
                  <span className="text-slate-400">{copy.haveAccount}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setNoticeMsg('');
                    }}
                    className="font-bold text-amber-400 hover:underline disabled:opacity-50"
                  >
                    {copy.signInLink}
                  </button>
                </>
              )}
            </div>
          </form>

          {mode !== 'signup' && (
            <div className="pt-2.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>{copy.legalNote}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLegal?.('terms');
                  }}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 underline font-semibold"
                >
                  <FileText className="w-3 h-3" />
                  <span>{copy.termsLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLegal?.('privacy');
                  }}
                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 underline font-semibold"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{copy.privacyLabel}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
