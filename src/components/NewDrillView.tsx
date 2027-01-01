import React, {useCallback, useMemo, useState} from 'react';
import {Loader2} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  VOICE_GENRES,
  type DrillScene,
  type VoiceGenre,
  getGenreById,
  getLocalizedGenreById,
  getLocalizedVoiceGenres,
} from '../data/voiceCatalog';
import {generateAiDrill, isMissingByokKeyError} from '../services/geminiClient';
import {buildTimedScriptLines} from '../utils/scriptBuilder';
import {
  formatLocaleNumber,
  getUiStrings,
  msg,
  resolveUiMessage,
  tKey,
  toUiMessage,
  type UiMessage,
} from '../utils/i18n';
import {getCardTypography, getPageTypography, type CardTypographyTokens} from '../utils/cosmicTypography';
import {ByokBanner} from './ByokBanner';
import {SimpleStepStrip} from './SimplePageGuide';
import {
  InteractionVfxLayer,
  Orbital3DIcon,
  Tactile3DButton,
  useInteractionVfx,
  usePointerTilt3D,
  type OrbitalIconId,
} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop, getGenreCosmicTheme} from './CosmicFeatureScenes';

const GENRE_ICON_MAP: Record<string, OrbitalIconId> = {
  trailer: 'video',
  anime: 'drill',
  documentary: 'studio',
  commercial: 'audio',
  villain: 'fx',
  audiobook: 'voice',
  gaming: 'arena',
  podcast: 'stems',
};

const GenreOptionTile: React.FC<{
  genre: VoiceGenre;
  typo: CardTypographyTokens;
  active: boolean;
  onSelect: (genreId: string) => void;
}> = React.memo(({genre, typo, active, onSelect}) => {
  const {pulses, triggerVfx} = useInteractionVfx(active ? 'amber' : 'ice');
  const tilt = usePointerTilt3D(5);
  const cosmic = getGenreCosmicTheme(genre.id);
  return (
    <button
      type="button"
      data-cosmic-theme={cosmic.theme}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={(e) => {
        triggerVfx(e, 'amber');
        onSelect(genre.id);
      }}
      className={`group relative overflow-hidden text-start rounded-xl p-3.5 transition-all ${
        active
          ? 'vf-3d-portal border-amber-400/75 ring-1 ring-amber-400/30'
          : 'vf-3d-key hover:border-slate-500/60'
      }`}
    >
      <CosmicSceneBackdrop variant={cosmic.scene} />
      <div className="relative z-10 vf-text-plate-compact space-y-1.5">
        <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <Orbital3DIcon id={GENRE_ICON_MAP[genre.id] || 'genre'} size="sm" active={active} />
            <span className={`${typo.titleClass} text-[clamp(0.9rem,2.3vw,1.02rem)] font-bold leading-snug break-words ${active ? 'vf-ink-warm' : 'vf-ink-white'}`}>
              {genre.name}
            </span>
          </div>
          <span className={`${typo.valueClass} text-xs tabular-nums shrink-0 ${active ? 'vf-badge-light rounded px-1.5 py-0.5 font-bold' : 'vf-ink-ice'}`}>
            {genre.targetPitchMinHz}-{genre.targetPitchMaxHz} Hz
          </span>
        </div>
        <p className={`${typo.bodyClass} text-xs leading-relaxed sm:ps-7`}>{genre.description}</p>
      </div>
      <InteractionVfxLayer pulses={pulses} />
    </button>
  );
});

interface NewDrillViewProps {
  uiLanguage?: string;
  hasByokKey: boolean;
  onSaveByokKey: (key: string) => void;
  onOpenSettings: () => void;
  onDrillReady: (scene: DrillScene) => void;
}

export const NewDrillView: React.FC<NewDrillViewProps> = React.memo(({
  uiLanguage = 'English',
  hasByokKey,
  onSaveByokKey,
  onOpenSettings,
  onDrillReady,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('drill'), []);
  const formTypo = useMemo(() => getCardTypography('drill', 8), []);
  const localizedGenres = useMemo(() => getLocalizedVoiceGenres(uiLanguage), [uiLanguage]);
  const genreTypos = useMemo(
    () => localizedGenres.map((_, idx) => getCardTypography('drill', idx)),
    [localizedGenres],
  );
  const languageOptions = useMemo(
    () =>
      SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.name}>
          {lang.name} — {lang.nativeName} ({lang.region})
        </option>
      )),
    [],
  );
  const handleSelectGenre = useCallback((id: string) => setGenreId(id), []);
  const [mode, setMode] = useState<'random' | 'custom' | 'paste'>('random');
  const [language, setLanguage] = useState(uiLanguage || 'English');
  const [genreId, setGenreId] = useState('trailer');
  const [durationSec, setDurationSec] = useState<15 | 30>(30);
  const [customPrompt, setCustomPrompt] = useState('');
  const [pastedScript, setPastedScript] = useState('');
  const [pastedTitle, setPastedTitle] = useState('');
  const [mimicTarget, setMimicTarget] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<UiMessage>(null);
  const drillSim = useCosmicSimulation(isGenerating, false, Boolean(errorMsg));

  const selectedGenre = useMemo(
    () => getLocalizedGenreById(genreId, uiLanguage),
    [genreId, uiLanguage],
  );

  const executeGeneration = async () => {
    setErrorMsg(null);
    setIsGenerating(true);
    try {
      const data = await generateAiDrill({
        language,
        genre: selectedGenre.name,
        durationSec,
        customPrompt: mode === 'custom' ? customPrompt.trim() : undefined,
        mimicTarget: mimicTarget.trim() || undefined,
      });

      const scene: DrillScene = {
        id: `drill-${Date.now()}`,
        title:
          data.title ||
          tKey(uiLanguage, 'drill.defaultPracticeTitle', {genre: selectedGenre.shortName}),
        language,
        genreId: selectedGenre.id,
        genreName: selectedGenre.name,
        mimicTarget: mimicTarget.trim() || undefined,
        durationSec: data.durationSec || durationSec,
        sceneSummary: data.sceneSummary || selectedGenre.description,
        directorBrief: data.directorBrief || selectedGenre.cueStyle,
        targetPitchHz:
          typeof data.targetPitchHz === 'number'
            ? data.targetPitchHz
            : Math.round((selectedGenre.targetPitchMinHz + selectedGenre.targetPitchMaxHz) / 2),
        targetWpm: typeof data.targetWpm === 'number' ? data.targetWpm : selectedGenre.targetWpm,
        storyboardImage: selectedGenre.storyboardImage,
        lines: Array.isArray(data.lines) ? data.lines : [],
      };
      onDrillReady(scene);
    } catch (err) {
      setErrorMsg(toUiMessage(err, 'drill.generateFailed'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'paste') {
      if (pastedScript.trim().length < 8) {
        setErrorMsg(msg('drill.pasteShortError'));
        return;
      }
      const {lines, totalDurationSec} = buildTimedScriptLines(
        pastedScript,
        selectedGenre.targetWpm,
        mimicTarget.trim() || undefined,
        uiLanguage,
      );
      const scene: DrillScene = {
        id: `pasted-${Date.now()}`,
        title:
          pastedTitle.trim() ||
          tKey(uiLanguage, 'drill.customScriptTitle', {genre: selectedGenre.shortName}),
        language,
        genreId: selectedGenre.id,
        genreName: selectedGenre.name,
        mimicTarget: mimicTarget.trim() || undefined,
        durationSec: totalDurationSec,
        sceneSummary: tKey(uiLanguage, 'drill.customScriptSummary', {
          genre: selectedGenre.name,
          wpm: formatLocaleNumber(uiLanguage, selectedGenre.targetWpm),
        }),
        directorBrief: selectedGenre.cueStyle,
        targetPitchHz: Math.round((selectedGenre.targetPitchMinHz + selectedGenre.targetPitchMaxHz) / 2),
        targetWpm: selectedGenre.targetWpm,
        storyboardImage: selectedGenre.storyboardImage,
        lines,
      };
      onDrillReady(scene);
      return;
    }

    if (mode === 'custom' && customPrompt.trim().length < 6) {
      setErrorMsg(msg('drill.promptShortError'));
      return;
    }
    void executeGeneration();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Pick Style & Language', active: true},
          {num: 2, label: 'Generate or Paste Script'},
          {num: 3, label: 'Start Recording'},
        ]}
      />
      <div className="space-y-2">
        <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>{t.newDrillHeading}</h1>
        <p className={`${pageTypo.bodyClass} text-base leading-relaxed`}>
          {t.newDrillSubtitle}
        </p>
      </div>

      {!hasByokKey && mode !== 'paste' && (
        <ByokBanner
          uiLanguage={uiLanguage}
          contextLabel={t.newDrillHeading}
          onSaveKey={onSaveByokKey}
          onOpenSettings={onOpenSettings}
        />
      )}

      <form
        onSubmit={handleLaunch}
        data-cosmic-theme="indigo-warp"
        className="vf-cosmic-surface rounded-xl p-6 sm:p-8 space-y-6"
      >
        <CosmicSceneBackdrop variant="drill_mode_deck" />
        <div className="vf-text-plate space-y-6">
          {/* Mode Switcher */}
          <div className="space-y-2">
            <span className={`block ${formTypo.titleClass} text-base font-bold`}>{t.drillModeLabel}</span>
            <div className="flex flex-wrap gap-2">
              <Tactile3DButton
                type="button"
                icon="random"
                iconSize="sm"
                variant={mode === 'random' ? 'amber' : 'dark'}
                onClick={() => setMode('random')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm whitespace-nowrap"
              >
                <span>{t.randomDrillBtn}</span>
              </Tactile3DButton>
              <Tactile3DButton
                type="button"
                icon="custom"
                iconSize="sm"
                variant={mode === 'custom' ? 'amber' : 'dark'}
                vfxTone="cyan"
                onClick={() => setMode('custom')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm whitespace-nowrap"
              >
                <span>{t.generateGeminiBtn}</span>
              </Tactile3DButton>
              <Tactile3DButton
                type="button"
                icon="paste"
                iconSize="sm"
                variant={mode === 'paste' ? 'amber' : 'dark'}
                vfxTone="emerald"
                onClick={() => setMode('paste')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm whitespace-nowrap"
              >
                <span>{t.pasteScriptBtn}</span>
              </Tactile3DButton>
            </div>
          </div>

          {/* Language & Duration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label htmlFor="drill-language" className={`block ${formTypo.kickerClass} text-xs`}>
                {tKey(uiLanguage, 'drill.targetLanguageLabel')}
              </label>
              <select
                id="drill-language"
                name="drillLanguage"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 vf-font-poppins text-sm text-white focus:border-amber-400 focus:outline-none"
              >
                {languageOptions}
              </select>
            </div>

            <div className="space-y-2">
              <span className={`block ${formTypo.kickerClass} text-xs`}>
                {tKey(uiLanguage, 'drill.durationLabel')}
              </span>
              <div className="grid grid-cols-2 gap-3">
                {([15, 30] as const).map((sec) => (
                  <Tactile3DButton
                    key={sec}
                    type="button"
                    icon="drill"
                    iconSize="xs"
                    variant={durationSec === sec ? 'active' : 'dark'}
                    onClick={() => setDurationSec(sec)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-sm vf-font-montserrat tabular-nums"
                  >
                    <span>{formatLocaleNumber(uiLanguage, sec)} {tKey(uiLanguage, 'drill.secondsUnit')}</span>
                  </Tactile3DButton>
                ))}
              </div>
            </div>
          </div>

          {/* Genre Selector (8 Genres — each tile gets its own distinct font from the 10-font pool) */}
          <div className="space-y-2.5">
            <span className={`block ${formTypo.kickerClass} text-xs`}>
              {tKey(uiLanguage, 'drill.genreStyleLabel')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {localizedGenres.map((genre, idx) => (
                <GenreOptionTile
                  key={genre.id}
                  genre={genre}
                  typo={genreTypos[idx]}
                  active={genre.id === genreId}
                  onSelect={handleSelectGenre}
                />
              ))}
            </div>
          </div>

          {/* Optional Mimicry Target */}
          <div className="space-y-2">
            <label htmlFor="mimic-target" className={`block ${formTypo.kickerClass} text-xs`}>
              {tKey(uiLanguage, 'drill.characterInspoLabel')}
            </label>
            <input
              id="mimic-target"
              name="mimicTarget"
              type="text"
              value={mimicTarget}
              onChange={(e) => setMimicTarget(e.target.value)}
              placeholder={tKey(uiLanguage, 'drill.characterInspoPlaceholder')}
              className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 vf-font-poppins text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Custom Scene Prompt OR Pasted Script */}
        <div>
          {mode === 'custom' && (
            <div className="space-y-2">
              <label htmlFor="custom-scene-prompt" className="block text-sm font-medium text-slate-300">
                {tKey(uiLanguage, 'drill.customPromptLabel')}
              </label>
              <textarea
                id="custom-scene-prompt"
                name="customScenePrompt"
                rows={4}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={tKey(uiLanguage, 'drill.customPromptPlaceholder')}
                className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          {mode === 'paste' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="pasted-script-title" className="block text-sm font-medium text-slate-300">
                  {tKey(uiLanguage, 'drill.sceneTitleLabel')}
                </label>
                <input
                  id="pasted-script-title"
                  name="pastedScriptTitle"
                  type="text"
                  value={pastedTitle}
                  onChange={(e) => setPastedTitle(e.target.value)}
                  placeholder={tKey(uiLanguage, 'drill.sceneTitlePlaceholder')}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="pasted-script-body" className="block text-sm font-medium text-slate-300">
                  {tKey(uiLanguage, 'drill.pasteScriptLabel')}
                </label>
                <textarea
                  id="pasted-script-body"
                  name="pastedScriptBody"
                  rows={5}
                  value={pastedScript}
                  onChange={(e) => setPastedScript(e.target.value)}
                  placeholder={tKey(uiLanguage, 'drill.pasteScriptPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        <CosmicProcessSimulation
          active={isGenerating}
          phase={drillSim.phase}
          theme="planet_coalesce"
          compact
          label={tKey(uiLanguage, 'drill.loadingLabel')}
          sublabel={tKey(uiLanguage, 'drill.loadingSublabel')}
        />

        {errorMsg && (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300 flex flex-wrap items-center justify-between gap-2">
            <span>{resolveUiMessage(uiLanguage, errorMsg)}</span>
            <div className="flex flex-wrap items-center gap-2">
              {(!hasByokKey || isMissingByokKeyError(resolveUiMessage(uiLanguage, errorMsg))) && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1 text-xs font-semibold text-slate-950"
                >
                  {tKey(uiLanguage, 'drill.connectKeyBtn')}
                </button>
              )}
              {mode !== 'paste' && (
                <button
                  type="button"
                  onClick={() => void executeGeneration()}
                  className="rounded-md bg-red-500/20 hover:bg-red-500/30 px-3 py-1 text-xs font-semibold text-red-200"
                >
                  {tKey(uiLanguage, 'drill.retryBtn')}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
          <div className="text-xs text-slate-400">
            {tKey(uiLanguage, 'drill.targetPaceLabel')}{' '}
            <span className="font-mono text-slate-200">{formatLocaleNumber(uiLanguage, selectedGenre.targetWpm)} WPM</span> ·{' '}
            {tKey(uiLanguage, 'drill.referenceVoiceLabel')}{' '}
            <span className="font-mono text-slate-200">{selectedGenre.recommendedVoice}</span>
          </div>
          <Tactile3DButton
            type="submit"
            disabled={isGenerating}
            variant="amber"
            icon={isGenerating ? undefined : mode === 'random' ? 'random' : mode === 'custom' ? 'custom' : 'paste'}
            iconSize="sm"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{tKey(uiLanguage, 'drill.creatingScene')}</span>
              </>
            ) : (
              <span>{t.practiceInStudioBtn}</span>
            )}
          </Tactile3DButton>
        </div>
      </form>
    </div>
  );
});
