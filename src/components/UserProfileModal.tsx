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
import {getXpRankTitle} from '../utils/gateAndStorage';
import {
  formatLocaleNumber,
  formatLocalePercent,
  isRtlLanguage,
  msg,
  resolveUiMessage,
  tKey,
  tPlural,
  type UiMessage,
} from '../utils/i18n';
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
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'delete'>(initialTab);
  const [displayName, setDisplayName] = useState(session.user.displayName);
  const [noticeMsg, setNoticeMsg] = useState<UiMessage>(null);
  const [errorMsg, setErrorMsg] = useState<UiMessage>(null);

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
    setNoticeMsg(null);
    setErrorMsg(null);
    if (!displayName.trim() || displayName.trim().length < 2) {
      setErrorMsg(msg('auth.profile.displayNameMinError'));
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
    setNoticeMsg(msg('auth.profile.profileUpdated'));
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMsg(null);
    setErrorMsg(null);
    setIsSavingPassword(true);
    const res = await updateUserPassword(
      newPassword,
      uiLanguage,
      isPasswordRecovery ? undefined : currentPassword,
    );
    setIsSavingPassword(false);
    if (!res.ok) {
      setErrorMsg(res.error || msg('auth.profile.passwordRequirementsError'));
      return;
    }
    setNoticeMsg(msg('auth.profile.passwordUpdated'));
    setCurrentPassword('');
    setNewPassword('');
  };

  const handleDeleteAccountConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMsg(msg('auth.profile.typeDeleteError'));
      return;
    }
    setIsDeleting(true);
    setErrorMsg(null);
    const res = await deleteUserAccount(session.user.id);
    setIsDeleting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not delete account right now.');
      return;
    }
    onAccountDeleted();
    onClose();
  };

  const providerDisplayNames: Record<string, string> = {
    email: tKey(uiLanguage, 'auth.profile.providerEmailPwd'),
    google: tKey(uiLanguage, 'auth.profile.providerGoogle'),
  };
  const providerLabel = providerDisplayNames[session.user.provider] || tKey(uiLanguage, 'auth.profile.providerEmailPwd');
  const isVerified = Boolean(session.user.emailVerified);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      dir={isRtlLanguage(uiLanguage) ? 'rtl' : 'ltr'}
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
            aria-label={tKey(uiLanguage, 'auth.profile.closeAria')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl vf-cosmic-subcard border border-white/[0.08] shrink-0 my-3">
          <button
            type="button"
            onClick={() => { setActiveTab('profile'); setErrorMsg(null); setNoticeMsg(null); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'profile' ? 'bg-amber-400 vf-ink-dark' : 'text-slate-300 hover:text-white'
            }`}
          >
            {tKey(uiLanguage, 'auth.profile.tabProfile')}
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('security'); setErrorMsg(null); setNoticeMsg(null); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'security' ? 'bg-amber-400 vf-ink-dark' : 'text-slate-300 hover:text-white'
            }`}
          >
            {tKey(uiLanguage, 'auth.profile.tabSecurity')}
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('delete'); setErrorMsg(null); setNoticeMsg(null); }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'delete' ? 'bg-red-600 text-white' : 'text-red-400 hover:bg-red-500/10'
            }`}
          >
            {tKey(uiLanguage, 'auth.profile.tabDelete')}
          </button>
        </div>

        {/* Scrollable Container */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-4 pe-0.5">
          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 leading-relaxed break-words">
              {resolveUiMessage(uiLanguage, errorMsg)}
            </div>
          )}

          {noticeMsg && (
            <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs vf-ink-emerald leading-relaxed break-words">
              {resolveUiMessage(uiLanguage, noticeMsg)}
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={(e) => void handleUpdateProfile(e)} className="space-y-4">
              {/* Honest Verification & Provider Status */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.authProviderHeading')}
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
                        <span>{tKey(uiLanguage, 'auth.profile.verifiedBadge')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{tKey(uiLanguage, 'auth.profile.pendingBadge')}</span>
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 ps-0.5 leading-relaxed break-words">
                  {isVerified
                    ? tKey(uiLanguage, 'auth.profile.verifiedDesc')
                    : tKey(uiLanguage, 'auth.profile.pendingDesc')}
                </p>
              </div>

              {/* Creator Progress / XP Stats Card */}
              {summary && (
                <div className="p-3.5 rounded-xl border border-white/[0.08] bg-[#0C101A] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-400" />
                      <span>{tKey(uiLanguage, 'auth.profile.progressHeading')}</span>
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300">
                      {tKey(uiLanguage, 'meta.lvRankLabel', {
                        level: formatLocaleNumber(uiLanguage, summary.xpLevel || 1),
                        rank: getXpRankTitle(summary.xpLevel || 1, uiLanguage),
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                        <Zap className="w-3 h-3 text-amber-400" />
                        <span>XP</span>
                      </div>
                      <div className="text-sm font-extrabold text-white font-mono mt-0.5">
                        {formatLocaleNumber(uiLanguage, summary.totalXp)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                        <Flame className="w-3 h-3 text-red-400" />
                        <span>{tKey(uiLanguage, 'auth.profile.streakLabel')}</span>
                      </div>
                      <div className="text-sm font-extrabold text-white font-mono mt-0.5">
                        {formatLocaleNumber(uiLanguage, summary.streakDays)}{' '}
                        {tPlural(uiLanguage, 'meta.day', summary.streakDays)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04]">
                      <div className="text-[10px] text-slate-400">
                        {tKey(uiLanguage, 'auth.profile.avgScoreLabel')}
                      </div>
                      <div className="text-sm font-extrabold text-emerald-400 font-mono mt-0.5">
                        {formatLocalePercent(uiLanguage, Math.round(summary.avgScore))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Editable Display Name */}
              <div className="space-y-1.5">
                <label htmlFor="profile-display-name" className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.displayNameLabel')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="profile-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] ps-10 pe-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Readonly Account Email */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.accountEmailLabel')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    disabled
                    value={session.user.email}
                    className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#05070E] ps-10 pe-3 text-sm text-slate-400 cursor-not-allowed"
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
                  {tKey(uiLanguage, 'auth.profile.signOutBtn')}
                </Tactile3DButton>
                <Tactile3DButton
                  type="submit"
                  variant="amber"
                  disabled={isSavingProfile}
                  className="min-h-[40px] px-5 rounded-xl text-xs font-bold"
                >
                  {isSavingProfile
                    ? tKey(uiLanguage, 'auth.profile.saving')
                    : tKey(uiLanguage, 'auth.profile.saveChangesBtn')}
                </Tactile3DButton>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <form onSubmit={(e) => void handlePasswordChange(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="current-pass" className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.currentPasswordLabel')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="current-pass"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] ps-10 pe-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-pass" className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.newPasswordLabel')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-pass"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#090C12] ps-10 pe-10 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label={
                      showNewPassword
                        ? tKey(uiLanguage, 'auth.modal.hidePasswordAria')
                        : tKey(uiLanguage, 'auth.modal.showPasswordAria')
                    }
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
                    ? tKey(uiLanguage, 'auth.profile.updating')
                    : tKey(uiLanguage, 'auth.profile.updatePasswordBtn')}
                </Tactile3DButton>
              </div>
            </form>
          )}

          {activeTab === 'delete' && (
            <form onSubmit={(e) => void handleDeleteAccountConfirm(e)} className="space-y-4">
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 space-y-2 text-xs text-red-200">
                <p className="font-bold flex items-center gap-1.5 text-red-300">
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{tKey(uiLanguage, 'auth.profile.deleteWarningTitle')}</span>
                </p>
                <p className="leading-relaxed">
                  {tKey(uiLanguage, 'auth.profile.deleteWarningDesc')}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="delete-confirm" className="block text-xs font-medium vf-ink-light">
                  {tKey(uiLanguage, 'auth.profile.deleteConfirmLabel')}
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
                      ? tKey(uiLanguage, 'auth.profile.deletingAccount')
                      : tKey(uiLanguage, 'auth.profile.deleteAccountBtn')}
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
                <span>{tKey(uiLanguage, 'auth.profile.privacyShort')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal?.('terms');
                }}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 transition-colors underline"
              >
                <span>{tKey(uiLanguage, 'auth.modal.termsLabel')}</span>
              </button>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Voice &amp; Dub Forge</span>
          </div>
        </div>
      </div>
    </div>
  );
};
