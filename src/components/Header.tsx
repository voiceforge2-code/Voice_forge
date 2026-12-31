import React, {useEffect, useState} from 'react';
import {Briefcase, Globe, GraduationCap, Mic, Volume2, VolumeX} from 'lucide-react';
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
  currentUser?: {id: string; displayName: string; email: string; emailVerified?: boolean} | null;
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

            <div
              className="inline-flex items-center gap-1 rounded-md border border-sky-300/20 bg-[#0C1222]/90 px-1.5 min-h-[32px]"
              title={t.uiLanguageLabel}
            >
              <Globe className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
              <select
                id="header-ui-language"
                name="uiLanguage"
                aria-label={t.uiLanguageLabel}
                value={uiLanguage}
                onChange={(e) => onChangeUiLanguage(e.target.value)}
                className="min-h-[30px] max-w-[68px] sm:max-w-[122px] bg-transparent vf-font-poppins text-xs font-medium text-white focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.name} className="bg-[#0C1222] text-white">
                    {lang.nativeName !== lang.name ? `${lang.name} · ${lang.nativeName}` : lang.name}
                  </option>
                ))}
              </select>
            </div>

            {onChangeDubLanguage && (
              <div
                className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-[#15120A]/90 px-1.5 min-h-[32px]"
                title={tKey(uiLanguage, 'dub.practiceLangAria')}
              >
                <Mic className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <select
                  id="header-dub-language"
                  name="dubLanguage"
                  aria-label={tKey(uiLanguage, 'dub.practiceLangAria')}
                  value={dubLanguage || uiLanguage}
                  onChange={(e) => onChangeDubLanguage(e.target.value)}
                  className="min-h-[30px] max-w-[68px] sm:max-w-[122px] bg-transparent vf-font-poppins text-xs font-medium text-amber-100 focus:outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.name} className="bg-[#0C1222] text-white">
                      {lang.nativeName !== lang.name ? `${lang.name} · ${lang.nativeName}` : lang.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Tactile3DButton
              type="button"
              variant={cosmicMuted ? 'dark' : 'active'}
              vfxTone="amber"
              aria-label={cosmicMuted ? tKey(uiLanguage, 'header.unmuteSfxAria') : tKey(uiLanguage, 'header.muteSfxAria')}
              aria-pressed={!cosmicMuted}
              title={cosmicMuted ? tKey(uiLanguage, 'header.sfxMutedTitle') : tKey(uiLanguage, 'header.sfxOnTitle')}
              onClick={() => cosmicAudio.toggleMuted()}
              className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-lg vf-font-raleway text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {cosmicMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span className="hidden 2xl:inline">{cosmicMuted ? t.sfxMutedLbl : t.sfxActiveLbl}</span>
            </Tactile3DButton>

            <div className="hidden sm:block">
              <PWAInstallButton compact uiLanguage={uiLanguage} />
            </div>

            <div className="flex items-center gap-1.5">
              {currentUser ? (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-[#111622] px-2 py-1 text-xs text-white hover:border-amber-400/60 transition-colors cursor-pointer"
                  title={
                    currentUser.emailVerified
                      ? tKey(uiLanguage, 'header.verifiedTooltip', {email: currentUser.email})
                      : tKey(uiLanguage, 'header.pendingVerificationTooltip', {email: currentUser.email})
                  }
                >
                  <div className="relative w-6 h-6 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center font-bold text-amber-300 text-[10px]">
                    {currentUser.displayName.charAt(0).toUpperCase()}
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
