import React, {useEffect, useRef, useState} from 'react';
import {Briefcase, Globe, GraduationCap, Mic, SlidersHorizontal, Volume2, VolumeX} from 'lucide-react';
import {SUPPORTED_LANGUAGES} from '../data/voiceCatalog';
import {getUiStrings, tKey} from '../utils/i18n';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import type {WorkspaceMode} from '../utils/gateAndStorage';
import {PWAInstallButton} from './PWAInstallButton';
import {Tactile3DButton, type OrbitalIconId} from './Studio3DControls';
import {BrandLockup} from './BrandLogo';

export type AppTab = 'home' | 'studio' | 'voice_editor' | 'video_editor' | 'drill' | 'arena' | 'progress' | 'guides' | 'settings' | 'legal';

interface HeaderProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  workspaceMode: WorkspaceMode | null;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
  uiLanguage: string;
  onChangeUiLanguage: (lang: string) => void;
  dubLanguage?: string;
  onChangeDubLanguage?: (lang: string) => void;
  currentUser?: {
    id: string;
    displayName: string;
    email: string;
    avatarUrl?: string;
    provider?: 'email' | 'google';
    emailVerified?: boolean;
  } | null;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
  onOpenProfile?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  activeTab,
  onNavigate,
  workspaceMode,
  onChangeWorkspaceMode,
  uiLanguage,
  onChangeUiLanguage,
  dubLanguage,
  onChangeDubLanguage,
  currentUser,
  onOpenAuth,
  onSignOut,
  onOpenProfile,
}) => {
  const t = React.useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const [cosmicMuted, setCosmicMuted] = useState<boolean>(() => cosmicAudio.isMuted());
  const [avatarBroken, setAvatarBroken] = useState<boolean>(false);
  const [showPrefsMenu, setShowPrefsMenu] = useState<boolean>(false);
  const prefsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarBroken(false);
  }, [currentUser?.avatarUrl]);

  useEffect(() => {
    if (!showPrefsMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (prefsMenuRef.current && !prefsMenuRef.current.contains(e.target as Node)) {
        setShowPrefsMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPrefsMenu(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showPrefsMenu]);

  const activeLangCode = React.useMemo(
    () =>
      (
        SUPPORTED_LANGUAGES.find((l) => l.name.toLowerCase() === uiLanguage.toLowerCase())?.code ||
        uiLanguage.slice(0, 2)
      ).toUpperCase(),
    [uiLanguage],
  );

  useEffect(() => {
    return cosmicAudio.subscribe(setCosmicMuted);
  }, []);

  const effectiveMode: WorkspaceMode = workspaceMode || 'practice';
  const navItems = React.useMemo<
    Array<{id: AppTab; label: string; icon: OrbitalIconId; tone: 'ice' | 'amber' | 'cyan' | 'emerald'}>
  >(
    () =>
      effectiveMode === 'pro'
        ? [
            {id: 'home', label: t.navHome, icon: 'home', tone: 'ice'},
            {id: 'studio', label: t.navDubbing, icon: 'studio', tone: 'cyan'},
            {id: 'voice_editor', label: t.navVoiceEditor, icon: 'voice', tone: 'ice'},
            {id: 'video_editor', label: t.navVideoEditor || tKey(uiLanguage, 'header.tabVideoEditorLabel'), icon: 'video', tone: 'amber'},
            {id: 'arena', label: t.navArena || tKey(uiLanguage, 'header.tabArenaLabel'), icon: 'arena', tone: 'amber'},
          ]
        : [
            {id: 'home', label: t.navHome, icon: 'home', tone: 'ice'},
            {id: 'video_editor', label: t.navVideoEditor || tKey(uiLanguage, 'header.tabVideoEditorLabel'), icon: 'video', tone: 'amber'},
            {id: 'arena', label: t.navArena || tKey(uiLanguage, 'header.tabArenaLabel'), icon: 'arena', tone: 'amber'},
            {id: 'progress', label: t.navProgress, icon: 'progress', tone: 'emerald'},
            {id: 'guides', label: t.navGuides, icon: 'guides', tone: 'ice'},
          ],
    [effectiveMode, t, uiLanguage],
  );

  const mobileTabs = React.useMemo<
    Array<{id: AppTab; label: string; icon: OrbitalIconId; tone: 'ice' | 'amber' | 'cyan' | 'emerald'}>
  >(
    () => [...navItems, {id: 'settings', label: t.navSettings, icon: 'settings', tone: 'ice'}],
    [navItems, t.navSettings],
  );

  return (
    <>
      {/* Desktop & Mobile Top Navigation */}
      <header className="sticky top-0 z-40 w-full overflow-x-hidden border-b border-sky-300/15 bg-[#060913]/95 shadow-[0_6px_24px_rgba(2,6,18,0.65)]">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-x-2 sm:gap-x-3 gap-y-2 w-full max-w-7xl px-2.5 sm:px-6 py-2">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label={tKey(uiLanguage, 'header.logoAlt')}
            className="order-1 inline-flex items-center shrink-0 hover:brightness-110 transition-all focus:outline-none"
          >
            <BrandLockup compact showSubline />
          </button>

          {/* Zone 2: Responsive wrapping 3D tactile navigation buttons (never clips Drills/Arena/Progress on tablet/split desktop) */}
          <nav
            aria-label={tKey(uiLanguage, 'header.primaryNav')}
            className="hidden md:flex order-3 xl:order-2 w-full xl:w-auto xl:flex-1 flex-wrap items-center justify-center gap-1.5 border-t border-sky-300/10 pt-2 xl:border-t-0 xl:pt-0"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <Tactile3DButton
                  key={item.id}
                  type="button"
                  data-guide={`nav-${item.id}`}
                  icon={item.icon}
                  iconSize="xs"
                  variant={isActive ? 'active' : 'dark'}
                  vfxTone={item.tone}
                  onClick={() => onNavigate(item.id)}
                  className="min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2 py-1 vf-font-montserrat text-[11px] xl:text-xs font-bold tracking-wide whitespace-nowrap shrink-0"
                >
                  <span>{item.label}</span>
                </Tactile3DButton>
              );
            })}
          </nav>

          {/* Zone 3: Mode Switcher + Language selector + Cosmic Audio Mute/Unmute + Install + Settings */}
          <div className="order-2 xl:order-3 flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0 max-w-full">
            <div
              role="group"
              aria-label="Workspace mode"
              className="inline-flex items-center rounded-md border border-white/15 bg-[#0C1222]/90 p-0.5 min-h-[32px]"
            >
              <button
                type="button"
                data-guide="studio-mode-tab"
                onClick={() => onChangeWorkspaceMode('pro')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold transition ${
                  effectiveMode === 'pro'
                    ? 'bg-amber-400 text-[#05070E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Briefcase className="w-3 h-3" />
                <span>Studio Mode</span>
              </button>
              <button
                type="button"
                data-guide="practice-mode-tab"
                onClick={() => onChangeWorkspaceMode('practice')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold transition ${
                  effectiveMode === 'practice'
                    ? 'bg-cyan-400 text-[#05070E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <GraduationCap className="w-3 h-3" />
                <span>Practice Mode</span>
              </button>
            </div>

            {/* Clean grouped Language, Sound & Install Preferences Popover */}
            <div ref={prefsMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={showPrefsMenu}
                aria-label="Language and Preferences"
                title="App language, dub language, sound effects & install"
                onClick={() => setShowPrefsMenu((v) => !v)}
                className="min-h-[32px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0F172A] hover:border-cyan-400/50 px-2.5 py-1 text-xs font-semibold text-slate-200 transition whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>{activeLangCode}</span>
                <SlidersHorizontal className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
              </button>

              {showPrefsMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-700/90 bg-[#0B111E] p-3.5 shadow-2xl space-y-3 z-50"
                >
                  <div className="space-y-1">
                    <label htmlFor="header-ui-language" className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-sky-300" />
                      <span>{t.uiLanguageLabel}</span>
                    </label>
                    <select
                      id="header-ui-language"
                      name="uiLanguage"
                      aria-label={t.uiLanguageLabel}
                      value={uiLanguage}
                      onChange={(e) => onChangeUiLanguage(e.target.value)}
                      className="w-full min-h-[34px] rounded-lg border border-slate-700 bg-[#070B14] px-2.5 text-xs font-medium text-white focus:outline-none focus:border-cyan-400"
                    >
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.name} className="bg-[#0C1222] text-white">
                          {lang.nativeName !== lang.name ? `${lang.name} · ${lang.nativeName}` : lang.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {onChangeDubLanguage && (
                    <div className="space-y-1">
                      <label htmlFor="header-dub-language" className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-amber-300" />
                        <span>{tKey(uiLanguage, 'dub.practiceLangAria')}</span>
                      </label>
                      <select
                        id="header-dub-language"
                        name="dubLanguage"
                        aria-label={tKey(uiLanguage, 'dub.practiceLangAria')}
                        value={dubLanguage || uiLanguage}
                        onChange={(e) => onChangeDubLanguage(e.target.value)}
                        className="w-full min-h-[34px] rounded-lg border border-slate-700 bg-[#070B14] px-2.5 text-xs font-medium text-amber-100 focus:outline-none focus:border-amber-400"
                      >
                        {SUPPORTED_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.name} className="bg-[#0C1222] text-white">
                            {lang.nativeName !== lang.name ? `${lang.name} · ${lang.nativeName}` : lang.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-label={cosmicMuted ? tKey(uiLanguage, 'header.unmuteSfxAria') : tKey(uiLanguage, 'header.muteSfxAria')}
                      aria-pressed={!cosmicMuted}
                      onClick={() => cosmicAudio.toggleMuted()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B14] hover:border-amber-400/50 px-2.5 py-1.5 text-xs font-semibold text-slate-200"
                    >
                      {cosmicMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                      )}
                      <span>{cosmicMuted ? t.sfxMutedLbl : t.sfxActiveLbl}</span>
                    </button>
                    <PWAInstallButton compact uiLanguage={uiLanguage} />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {currentUser ? (
                <button
                  type="button"
                  data-guide="auth-btn"
                  onClick={onOpenProfile}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-[#111622] px-2 py-1 text-xs text-white hover:border-amber-400/60 transition-colors cursor-pointer"
                  title={
                    currentUser.emailVerified
                      ? tKey(uiLanguage, 'header.verifiedTooltip', {email: currentUser.email})
                      : tKey(uiLanguage, 'header.pendingVerificationTooltip', {email: currentUser.email})
                  }
                >
                  <div className="relative w-6 h-6 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center font-bold text-amber-300 text-[10px] shrink-0">
                    {currentUser.avatarUrl && !avatarBroken ? (
                      <img
                        src={currentUser.avatarUrl}
                        alt={currentUser.displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarBroken(true)}
                        className="w-6 h-6 rounded-full object-cover"
                      />
                    ) : (
                      <span>{currentUser.displayName.charAt(0).toUpperCase()}</span>
                    )}
                    <span
                      className={`absolute -bottom-0.5 -end-0.5 w-2 h-2 rounded-full border border-[#111622] ${
                        currentUser.emailVerified ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <span className="hidden 2xl:inline font-semibold truncate max-w-[96px]">{currentUser.displayName}</span>
                </button>
              ) : (
                <Tactile3DButton
                  type="button"
                  data-guide="auth-btn"
                  variant="amber"
                  onClick={onOpenAuth}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap"
                >
                  {tKey(uiLanguage, 'header.signInBtn')}
                </Tactile3DButton>
              )}

              <Tactile3DButton
                type="button"
                icon="settings"
                iconSize="xs"
                variant={activeTab === 'settings' ? 'active' : 'dark'}
                vfxTone="ice"
                onClick={() => onNavigate('settings')}
                className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-lg vf-font-raleway text-xs font-semibold whitespace-nowrap shrink-0"
                aria-label={tKey(uiLanguage, 'header.openSettingsAria')}
              >
                <span className="hidden lg:inline">{t.navSettings}</span>
              </Tactile3DButton>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom 3D Tactile Dock */}
      <nav
        aria-label={tKey(uiLanguage, 'header.mobileNav')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-sky-300/15 bg-[#060913]/96 px-1 py-1"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobileTabs.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <Tactile3DButton
                key={item.id}
                type="button"
                icon={item.icon}
                iconSize="xs"
                variant={isActive ? 'active' : 'dark'}
                vfxTone={item.tone}
                onClick={() => onNavigate(item.id)}
                className="flex flex-col items-center justify-center min-w-0 w-full rounded-lg py-1.5 px-1 vf-font-montserrat text-[9.5px] leading-tight tracking-tight font-semibold whitespace-nowrap overflow-hidden"
              >
                <span className="block w-full truncate text-center">{item.label}</span>
              </Tactile3DButton>
            );
          })}
        </div>
      </nav>
    </>
  );
});
