import React, {useEffect, useState} from 'react';
import {Volume2, VolumeX} from 'lucide-react';
import {SUPPORTED_LANGUAGES} from '../data/voiceCatalog';
import {getUiStrings} from '../utils/i18n';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import {PWAInstallButton} from './PWAInstallButton';
import {Tactile3DButton, type OrbitalIconId} from './Studio3DControls';

export type AppTab = 'home' | 'studio' | 'voice_editor' | 'video_editor' | 'drill' | 'arena' | 'progress' | 'guides' | 'settings' | 'legal';

interface HeaderProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  uiLanguage: string;
  onChangeUiLanguage: (lang: string) => void;
  currentUser?: {id: string; displayName: string; email: string; emailVerified?: boolean} | null;
  onOpenAuth?: () => void;
  onSignOut?: () => void;
  onOpenProfile?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  activeTab,
  onNavigate,
  uiLanguage,
  onChangeUiLanguage,
  currentUser,
  onOpenAuth,
  onSignOut,
  onOpenProfile,
}) => {
  const t = React.useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const langLower = uiLanguage.toLowerCase();
  const isHindi = !langLower.includes('hinglish') && langLower.includes('hindi');
  const [cosmicMuted, setCosmicMuted] = useState<boolean>(() => cosmicAudio.isMuted());

  useEffect(() => {
    return cosmicAudio.subscribe(setCosmicMuted);
  }, []);

  const navItems = React.useMemo<
    Array<{id: AppTab; label: string; icon: OrbitalIconId; tone: 'ice' | 'amber' | 'cyan' | 'emerald'}>
  >(
    () => [
      {id: 'home', label: t.navHome, icon: 'home', tone: 'ice'},
      {id: 'studio', label: t.navDubbing || 'AI Studio', icon: 'studio', tone: 'ice'},
      {id: 'voice_editor', label: t.navVoiceEditor || 'Voice Editor', icon: 'voice', tone: 'cyan'},
      {id: 'video_editor', label: t.navVideoEditor || 'Video Editor', icon: 'video', tone: 'amber'},
      {id: 'drill', label: t.navDrill, icon: 'drill', tone: 'amber'},
      {id: 'arena', label: t.navArena || 'Arena', icon: 'arena', tone: 'amber'},
      {id: 'progress', label: t.navProgress, icon: 'progress', tone: 'emerald'},
      {id: 'guides', label: t.navGuides, icon: 'guides', tone: 'ice'},
    ],
    [t],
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
      <header className="sticky top-0 z-40 border-b border-sky-300/15 bg-[#060913]/95 shadow-[0_6px_24px_rgba(2,6,18,0.65)]">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 max-w-7xl px-2.5 sm:px-6 py-2">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="order-1 inline-flex items-center gap-2 vf-font-bebas text-lg sm:text-2xl tracking-[0.12em] uppercase vf-ink-white whitespace-nowrap shrink-0 hover:text-amber-300 transition-colors"
          >
            <img
              src="/voiceforge-logo.png"
              alt="VoiceForge Logo"
              className="h-7 w-7 sm:h-8 sm:w-8 rounded-md object-cover border border-sky-300/30 shadow-[0_0_12px_rgba(56,189,248,0.25)] shrink-0"
            />
            <span>VoiceForge</span>
          </button>

          {/* Zone 2: Responsive wrapping 3D tactile navigation buttons (never clips Drills/Arena/Progress on tablet/split desktop) */}
          <nav
            aria-label="Primary navigation"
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

          {/* Zone 3: Language selector + Cosmic Audio Mute/Unmute + Install + Settings */}
          <div className="order-2 xl:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <select
              id="header-ui-language"
              name="uiLanguage"
              aria-label={t.uiLanguageLabel}
              value={uiLanguage}
              onChange={(e) => onChangeUiLanguage(e.target.value)}
              className="min-h-[32px] max-w-[96px] sm:max-w-[140px] rounded-md border border-sky-300/20 bg-[#0C1222]/90 px-2 vf-font-poppins text-xs font-medium text-white"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.name}>
                  {lang.name}
                </option>
              ))}
            </select>

            <Tactile3DButton
              type="button"
              variant={cosmicMuted ? 'dark' : 'active'}
              vfxTone="amber"
              aria-label={cosmicMuted ? 'Unmute cosmic sound and music' : 'Mute cosmic sound and music'}
              aria-pressed={!cosmicMuted}
              title={cosmicMuted ? 'Cosmic Audio Muted (Click to Unmute)' : 'Cosmic Audio On (Click to Mute)'}
              onClick={() => cosmicAudio.toggleMuted()}
              className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-lg vf-font-raleway text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {cosmicMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span className="hidden 2xl:inline">{cosmicMuted ? (t.sfxMutedLbl || 'Muted') : (t.sfxActiveLbl || 'SFX')}</span>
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
                      ? `${currentUser.email} (Verified)`
                      : `${currentUser.email} (Pending verification)`
                  }
                >
                  <div className="relative w-6 h-6 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center font-bold text-amber-300 text-[10px]">
                    {currentUser.displayName.charAt(0).toUpperCase()}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#111622] ${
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
                  {isHindi ? 'साइन इन' : 'Sign In'}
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
                aria-label="Open Studio Settings"
              >
                <span className="hidden lg:inline">{t.navSettings}</span>
              </Tactile3DButton>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom 3D Tactile Dock */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-sky-300/15 bg-[#060913]/96 px-1.5 py-1"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth snap-x px-0.5">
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
                className="flex flex-col items-center justify-center min-w-[72px] w-max shrink-0 snap-start rounded-lg py-1.5 px-3 vf-font-montserrat text-[11px] font-semibold whitespace-nowrap"
              >
                <span>{item.label}</span>
              </Tactile3DButton>
            );
          })}
        </div>
      </nav>
    </>
  );
});
