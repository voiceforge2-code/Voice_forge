import React, {useEffect, useState} from 'react';
import {
  X,
  Lock,
  Mail,
  User,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Trash2,
  KeyRound,
  Award,
  Zap,
  Flame,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import {
  deleteUserAccount,
  updateUserPassword,
  updateUserProfile,
  type AuthSession,
} from '../utils/auth';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface UserProfileModalProps {
  uiLanguage: string;
  isOpen: boolean;
  onClose: () => void;
  session: AuthSession;
  onSignOut: () => void;
  onAccountDeleted: () => void;
  onOpenLegal?: (section: 'privacy' | 'terms') => void;
  initialTab?: 'profile' | 'security' | 'delete';
  isPasswordRecovery?: boolean;
  summary?: {
    totalXp: number;
    avgScore: number;
    streakDays: number;
    totalRecordings: number;
    rankTitle?: string;
    xpLevel?: number;
  };
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  uiLanguage,
  isOpen,
  onClose,
  session,
  onSignOut,
  onAccountDeleted,
  onOpenLegal,
  initialTab = 'profile',
  isPasswordRecovery = false,
  summary,
}) => {
  const langLower = uiLanguage.toLowerCase();
  const isHinglish = langLower.includes('hinglish');
  const isHindi = !isHinglish && (langLower.includes('hindi') || langLower.includes('हिन्दी'));

  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'delete'>(initialTab);
  const [displayName, setDisplayName] = useState(session.user.displayName);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Delete account confirmation
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    setDisplayName(session.user.displayName);
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [session.user.displayName, isOpen, initialTab]);

  if (!isOpen) return null;

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMsg('');
    setErrorMsg('');
    if (!displayName.trim() || displayName.trim().length < 2) {
      setErrorMsg(
        isHindi
          ? 'डिस्प्ले नाम कम से कम 2 अक्षरों का होना चाहिए।'
          : isHinglish
          ? 'Display name kam se kam 2 characters ka hona chahiye.'
          : 'Display name must be at least 2 characters.',
      );
      return;
    }
    setIsSavingProfile(true);
    const res = await updateUserProfile(session.user.id, {displayName: displayName.trim()}, uiLanguage);
    setIsSavingProfile(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (res.profile) {
      session.user.displayName = res.profile.displayName;
    } else {
      session.user.displayName = displayName.trim();
    }
    setNoticeMsg(
      isHindi
        ? 'प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई!'
        : isHinglish
        ? 'Profile safaltapoorvak update ho gayi!'
        : 'Profile updated successfully!',
    );
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMsg('');
    setErrorMsg('');
    setIsSavingPassword(true);
    const res = await updateUserPassword(
      newPassword,
      uiLanguage,
      isPasswordRecovery ? undefined : currentPassword,
    );
    setIsSavingPassword(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Password does not meet requirements.');
      return;
    }
    setNoticeMsg(
      isHindi
        ? 'पासवर्ड सफलतापूर्वक बदल दिया गया है!'
        : isHinglish
        ? 'Password successfully update ho gaya!'
        : 'Password successfully updated!',
    );
    setCurrentPassword('');
    setNewPassword('');
  };

  const handleDeleteAccountConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMsg(
        isHindi
          ? 'खाता हटाने के लिए कृपया DELETE टाइप करें।'
          : isHinglish
          ? 'Account delete karne ke liye DELETE type karein.'
          : 'Please type DELETE to confirm account deletion.',
      );
      return;
    }
    setIsDeleting(true);
    await deleteUserAccount(session.user.id);
    setIsDeleting(false);
    onAccountDeleted();
    onClose();
  };

  const providerDisplayNames: Record<string, string> = {
    email: isHindi ? 'ईमेल और पासवर्ड' : isHinglish ? 'Email aur Password' : 'Email & Password',
    google: 'Google Account',
  };
  const providerLabel = providerDisplayNames[session.user.provider] || 'Email & Password';
  const isVerified = Boolean(session.user.emailVerified);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
    >
      <div
        data-cosmic-theme="sapphire-prism"
        className="relative w-full max-w-lg max-h-[88vh] sm:max-h-[90dvh] flex flex-col rounded-2xl vf-cosmic-surface border border-white/[0.12] p-5 sm:p-7 shadow-2xl overflow-hidden"
      >
        <CosmicSceneBackdrop variant="settings_offline_card" />

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5 shrink-0">
          <div className="flex items-center gap-3 vf-text-plate">
            <div className="w-10 h-10 rounded-full bg-amber-500/25 border border-amber-400/40 flex items-center justify-center font-extrabold text-amber-300 text-sm">
              {session.user.displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 id="user-profile-modal-title" className="text-base sm:text-lg font-bold vf-ink-white">
                {session.user.displayName}
              </h2>
              <p className="text-xs vf-ink-light truncate max-w-[200px] sm:max-w-[280px]">
                {session.user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close profile modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl vf-cosmic-subcard border border-white/[0.08] shrink-0 my-3">
          <button
            type="button"
            onClick={() => { setActiveTab('profile'); setErrorMsg(''); setNoticeMsg(''); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'profile' ? 'bg-amber-400 vf-ink-dark' : 'text-slate-300 hover:text-white'
            }`}
          >
            {isHindi ? 'प्रोफ़ाइल' : 'Profile'}
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('security'); setErrorMsg(''); setNoticeMsg(''); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'security' ? 'bg-amber-400 vf-ink-dark' : 'text-slate-300 hover:text-white'
            }`}
          >
            {isHindi ? 'सुरक्षा' : 'Security'}
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('delete'); setErrorMsg(''); setNoticeMsg(''); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'delete' ? 'bg-red-600 text-white' : 'text-red-400 hover:bg-red-500/10'
            }`}
          >
            {isHindi ? 'खाता हटाएँ' : 'Delete Account'}
          </button>
        </div>

        {/* Scrollable Container */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-4 pr-0.5">
          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 leading-relaxed break-words">
              {errorMsg}
            </div>
          )}

          {noticeMsg && (
            <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs vf-ink-emerald leading-relaxed break-words">
              {noticeMsg}
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={(e) => void handleUpdateProfile(e)} className="space-y-4">
              {/* Honest Verification & Provider Status */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium vf-ink-light">
                  {isHindi
                    ? 'प्रमाणीकरण प्रदाता एवं सत्यापन स्थिति'
                    : isHinglish
                    ? 'Auth Provider aur Verification Status'
                    : 'Authentication Provider & Verification Status'}
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-white/[0.08] bg-[#090C12]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                    <span>{providerLabel}</span>
                  </div>
                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    {isVerified ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isHindi ? 'प्रमाणित खाता' : isHinglish ? 'Verified Account' : 'Verified Account'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{isHindi ? 'सत्यापन लंबित' : isHinglish ? 'Verification Pending' : 'Verification Pending'}</span>
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 pl-0.5 leading-relaxed break-words">
                  {isVerified
                    ? isHindi
                      ? 'आपका खाता सत्यापित है।'
                      : isHinglish
                      ? 'Aapka account verified hai.'
                      : 'Your account email is verified.'
                    : isHindi
                    ? 'ईमेल सत्यापन लिंक की पुष्टि के बाद सत्यापित बैज सक्रिय होगा।'
                    : isHinglish
                    ? 'Email verify karne ke baad verified badge active hoga.'
                    : 'Your verified status activates once email confirmation completes.'}
                </p>
              </div>

              {/* Creator Progress / XP Stats Card */}
              {summary && (
                <div className="p-3.5 rounded-xl border border-white/[0.08] bg-[#0C101A] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-400" />
                      <span>{isHindi ? 'स्टूडियो प्रगति एवं क्रिएटर XP' : 'Studio Progress & Creator XP'}</span>
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300">
                      Lv. {summary.xpLevel || 1} • {summary.rankTitle || 'Novice Voicer'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                        <Zap className="w-3 h-3 text-amber-400" />
                        <span>XP</span>
                      </div>
                      <div className="text-sm font-extrabold text-white font-mono mt-0.5">
                        {summary.totalXp}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                        <Flame className="w-3 h-3 text-red-400" />
                        <span>{isHindi ? 'लगातार' : 'Streak'}</span>
                      </div>
                      <div className="text-sm font-extrabold text-white font-mono mt-0.5">
                        {summary.streakDays}d
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400">
                        {isHindi ? 'सटीकता' : 'Avg Score'}
                      </div>
                      <div className="text-sm font-extrabold text-emerald-400 font-mono mt-0.5">
                        {Math.round(summary.avgScore)}%
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Editable Display Name */}
              <div className="space-y-1.5">
                <label htmlFor="profile-display-name" className="block text-xs font-medium vf-ink-light">
                  {isHindi ? 'डिस्प्ले नाम' : 'Display Name'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="profile-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Readonly Account Email */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium vf-ink-light">
                  {isHindi ? 'खाता ईमेल' : 'Account Email'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    disabled
                    value={session.user.email}
                    className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#05070E] pl-10 pr-3 text-sm text-slate-400 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <Tactile3DButton
                  type="button"
                  variant="dark"
                  onClick={onSignOut}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-300"
                >
                  {isHindi ? 'साइन आउट' : 'Sign Out'}
                </Tactile3DButton>
                <Tactile3DButton
                  type="submit"
                  variant="amber"
                  disabled={isSavingProfile}
                  className="min-h-[40px] px-5 rounded-xl text-xs font-bold"
                >
                  {isSavingProfile
                    ? (isHindi ? 'सहेजा जा रहा है...' : isHinglish ? 'Save ho raha hai...' : 'Saving...')
                    : (isHindi ? 'परिवर्तन सहेजें' : isHinglish ? 'Save Changes' : 'Save Changes')}
                </Tactile3DButton>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <form onSubmit={(e) => void handlePasswordChange(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="current-pass" className="block text-xs font-medium vf-ink-light">
                  {isHindi ? 'वर्तमान पासवर्ड' : 'Current Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="current-pass"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-pass" className="block text-xs font-medium vf-ink-light">
                  {isHindi ? 'नया पासवर्ड (कम से कम 8 अक्षर, A-Z, a-z, अंक)' : 'New Password (min 8 chars, uppercase, lowercase, number)'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-pass"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] pl-10 pr-10 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <Tactile3DButton
                  type="submit"
                  variant="amber"
                  disabled={isSavingPassword}
                  className="w-full min-h-[42px] rounded-xl text-xs font-bold"
                >
                  {isSavingPassword
                    ? (isHindi ? 'अपडेट हो रहा है...' : isHinglish ? 'Update ho raha hai...' : 'Updating...')
                    : (isHindi ? 'पासवर्ड अपडेट करें' : isHinglish ? 'Password Update Karein' : 'Update Password')}
                </Tactile3DButton>
              </div>
            </form>
          )}

          {activeTab === 'delete' && (
            <form onSubmit={(e) => void handleDeleteAccountConfirm(e)} className="space-y-4">
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 space-y-2 text-xs text-red-200">
                <p className="font-bold flex items-center gap-1.5 text-red-300">
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{isHindi ? 'चेतावनी: यह कार्रवाई स्थायी है।' : 'Warning: This action is permanent.'}</span>
                </p>
                <p className="leading-relaxed">
                  {isHindi
                    ? 'आपका खाता, सभी सहेजे गए स्टूडियो टेक, स्कोर और प्राथमिकताएं हमेशा के लिए हटा दी जाएंगी।'
                    : 'Deleting your account will permanently remove all cloud profile data, local vocal takes, analysis logs, and session history.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="delete-confirm" className="block text-xs font-medium vf-ink-light">
                  {isHindi ? 'पुष्टि करने के लिए DELETE टाइप करें' : 'Type DELETE to confirm'}
                </label>
                <input
                  id="delete-confirm"
                  type="text"
                  required
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full min-h-[42px] rounded-xl border border-red-500/40 bg-[#090C12] px-3 text-sm text-white focus:border-red-400 focus:outline-none font-mono"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isDeleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-xs font-extrabold text-white transition-colors flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>
                    {isDeleting
                      ? (isHindi ? 'खाता हटाया जा रहा है...' : 'Deleting Account...')
                      : (isHindi ? 'मेरा खाता स्थायी रूप से हटाएँ' : 'Permanently Delete My Account')}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Quick Legal Links */}
          <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal?.('privacy');
                }}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-amber-400 transition-colors underline"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{isHindi ? 'गोपनीयता नीति एवं डेटा प्रकटीकरण' : isHinglish ? 'Privacy Policy & Data' : 'Privacy Policy & Data Disclosure'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal?.('terms');
                }}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 transition-colors underline"
              >
                <span>{isHindi ? 'नियम और शर्तें' : 'Terms & Conditions'}</span>
              </button>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">VoiceForge v3</span>
          </div>
        </div>
      </div>
    </div>
  );
};
