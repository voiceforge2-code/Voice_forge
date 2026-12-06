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
}

export const Header: React.FC<HeaderProps> = React.memo(({
  activeTab,
  onNavigate,
  uiLanguage,
  onChangeUiLanguage,
}) => {
  const t = getUiStrings(uiLanguage);
  const [cosmicMuted, setCosmicMuted] = useState<boolean>(() => cosmicAudio.isMuted());

  useEffect(() => {
    return cosmicAudio.subscribe(setCosmicMuted);
  }, []);

  const navItems: Array<{id: AppTab; label: string; icon: OrbitalIconId; tone: 'ice' | 'amber' | 'cyan' | 'emerald'}> = [
    {id: 'home', label: t.navHome, icon: 'home', tone: 'ice'},
    {id: 'studio', label: t.navDubbing || 'AI Studio', icon: 'studio', tone: 'ice'},
    {id: 'voice_editor', label: t.navVoiceEditor || 'Voice Editor', icon: 'voice', tone: 'cyan'},
    {id: 'video_editor', label: t.navVideoEditor || 'Video Editor', icon: 'video', tone: 'amber'},
    {id: 'drill', label: t.navDrill, icon: 'drill', tone: 'amber'},
    {id: 'arena', label: t.navArena || 'Arena', icon: 'arena', tone: 'amber'},
    {id: 'progress', label: t.navProgress, icon: 'progress', tone: 'emerald'},
    {id: 'guides', label: t.navGuides, icon: 'guides', tone: 'ice'},
  ];

  const mobileTabs: Array<{id: AppTab; label: string; icon: OrbitalIconId; tone: 'ice' | 'amber' | 'cyan' | 'emerald'}> = [
    ...navItems,
    {id: 'settings', label: t.navSettings, icon: 'settings', tone: 'ice'},
  ];

  return (
    <>
      {/* Desktop & Mobile Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-sky-300/15 bg-[#060913]/82 backdrop-blur-xl shadow-[0_6px_28px_rgba(2,6,18,0.65)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 lg:gap-5 px-3 sm:px-6">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-amber-300 transition-colors"
          >
            <img
              src="/voiceforge-logo.png"
              alt="VoiceForge Logo"
              className="h-7 w-7 sm:h-8 sm:w-8 rounded-md object-cover border border-sky-300/30 shadow-[0_0_12px_rgba(56,189,248,0.25)] shrink-0"
            />
            <span>VoiceForge</span>
          </button>

          {/* Zone 2: Single-line 3D tactile navigation buttons */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5 lg:gap-2 overflow-x-auto no-scrollbar py-1">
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
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <span>{item.label}</span>
                </Tactile3DButton>
              );
            })}
          </nav>

          {/* Zone 3: Language selector + Cosmic Audio Mute/Unmute + Install + Settings */}
          <div className="flex items-center gap-2 shrink-0">
            <select
              id="header-ui-language"
              name="uiLanguage"
              aria-label={t.uiLanguageLabel}
              value={uiLanguage}
              onChange={(e) => onChangeUiLanguage(e.target.value)}
              className="min-h-[34px] max-w-[96px] sm:max-w-[118px] rounded-md border border-sky-300/20 bg-[#0C1222]/90 px-2.5 text-xs font-medium text-slate-200 truncate"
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
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
            >
              {cosmicMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span className="hidden lg:inline">{cosmicMuted ? 'Muted' : 'SFX'}</span>
            </Tactile3DButton>

            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            <Tactile3DButton
              type="button"
              icon="settings"
              iconSize="xs"
              variant={activeTab === 'settings' ? 'active' : 'dark'}
              vfxTone="ice"
              onClick={() => onNavigate('settings')}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
              aria-label="Open Studio Settings"
            >
              <span className="hidden sm:inline">{t.navSettings}</span>
            </Tactile3DButton>
          </div>
        </div>
      </header>

      {/* Mobile Bottom 3D Tactile Dock */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-sky-300/15 bg-[#060913]/92 backdrop-blur-xl px-1.5 py-1"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                className="flex flex-col items-center justify-center min-w-[62px] flex-1 rounded-lg py-1.5 px-1.5 text-[10px] font-medium whitespace-nowrap shrink-0"
              >
                <span className="truncate max-w-[58px]">{item.label}</span>
              </Tactile3DButton>
            );
          })}
        </div>
      </nav>
    </>
  );
});
