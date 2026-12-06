import React, {useState} from 'react';
import {Loader2} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  VOICE_GENRES,
  type DrillScene,
  type VoiceGenre,
  getGenreById,
} from '../data/voiceCatalog';
import {generateAiDrill, isMissingByokKeyError} from '../services/geminiClient';
import {buildTimedScriptLines} from '../utils/scriptBuilder';
import {getUiStrings} from '../utils/i18n';
import {ByokBanner} from './ByokBanner';
import {
  InteractionVfxLayer,
  Orbital3DIcon,
  Tactile3DButton,
  useInteractionVfx,
  usePointerTilt3D,
  type OrbitalIconId,
} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {ModeSpatialPanel} from './CosmicSpatialTransition';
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
  active: boolean;
  onSelect: () => void;
}> = React.memo(({genre, active, onSelect}) => {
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
        onSelect();
      }}
      className={`group relative overflow-hidden text-left rounded-xl p-3.5 transition-all ${
        active
          ? 'vf-3d-portal border-amber-400/75 ring-1 ring-amber-400/30'
          : 'vf-3d-key hover:border-slate-500/60'
      }`}
    >
      <CosmicSceneBackdrop variant={cosmic.scene} />
      <div className="relative z-10 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Orbital3DIcon id={GENRE_ICON_MAP[genre.id] || 'genre'} size="sm" active={active} />
          <span className={`text-sm font-semibold truncate ${active ? 'text-amber-300' : 'text-slate-100'}`}>
            {genre.name}
          </span>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
          {genre.targetPitchMinHz}-{genre.targetPitchMaxHz} Hz
        </span>
      </div>
      <p className="relative z-10 mt-1.5 text-xs text-slate-400 leading-relaxed pl-7">{genre.description}</p>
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
  const t = getUiStrings(uiLanguage);
  const [mode, setMode] = useState<'random' | 'custom' | 'paste'>('random');
  const [language, setLanguage] = useState(uiLanguage || 'English');
  const [genreId, setGenreId] = useState('trailer');
  const [durationSec, setDurationSec] = useState<15 | 30>(30);
  const [customPrompt, setCustomPrompt] = useState('');
  const [pastedScript, setPastedScript] = useState('');
  const [pastedTitle, setPastedTitle] = useState('');
  const [mimicTarget, setMimicTarget] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const drillSim = useCosmicSimulation(isGenerating, false, Boolean(errorMsg));

  const selectedGenre = getGenreById(genreId);

  const executeGeneration = async () => {
    setErrorMsg('');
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
        title: data.title || `${selectedGenre.shortName} Practice`,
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
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate AI drill');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'paste') {
      if (pastedScript.trim().length < 8) {
        setErrorMsg('Please paste your custom voiceover script (at least 8 characters).');
        return;
      }
      const {lines, totalDurationSec} = buildTimedScriptLines(
        pastedScript,
        selectedGenre.targetWpm,
        mimicTarget.trim() || 'TALENT',
      );
      const scene: DrillScene = {
        id: `pasted-${Date.now()}`,
        title: pastedTitle.trim() || `${selectedGenre.shortName} Custom Script`,
        language,
        genreId: selectedGenre.id,
        genreName: selectedGenre.name,
        mimicTarget: mimicTarget.trim() || undefined,
        durationSec: totalDurationSec,
        sceneSummary: `Custom user-pasted script calibrated for ${selectedGenre.name} at ${selectedGenre.targetWpm} WPM.`,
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
      setErrorMsg('Please describe your custom scene or character prompt (at least 6 characters).');
      return;
    }
    void executeGeneration();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-100">{t.newDrillHeading}</h1>
        <p className="text-base text-slate-400">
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
        {/* Mode Switcher */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-300">{t.drillModeLabel}</span>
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
            <label htmlFor="drill-language" className="block text-sm font-medium text-slate-300">
              Target Language
            </label>
            <select
              id="drill-language"
              name="drillLanguage"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.name}>
                  {lang.name} — {lang.nativeName} ({lang.region})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-300">Drill Duration</span>
            <div className="grid grid-cols-2 gap-3">
              {([15, 30] as const).map((sec) => (
                <Tactile3DButton
                  key={sec}
                  type="button"
                  icon="drill"
                  iconSize="xs"
                  variant={durationSec === sec ? 'active' : 'dark'}
                  onClick={() => setDurationSec(sec)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-sm font-mono tabular-nums"
                >
                  <span>{sec} Seconds</span>
                </Tactile3DButton>
              ))}
            </div>
          </div>
        </div>

        {/* Genre Selector (8 Genres) */}
        <div className="space-y-2.5">
          <span className="block text-sm font-medium text-slate-300">
            Genre &amp; Vocal Style
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {VOICE_GENRES.map((genre) => (
              <GenreOptionTile
                key={genre.id}
                genre={genre}
                active={genre.id === genreId}
                onSelect={() => setGenreId(genre.id)}
              />
            ))}
          </div>
        </div>

        {/* Optional Mimicry Target */}
        <div className="space-y-2">
          <label htmlFor="mimic-target" className="block text-sm font-medium text-slate-300">
            Character Inspiration (Optional)
          </label>
          <input
            id="mimic-target"
            name="mimicTarget"
            type="text"
            value={mimicTarget}
            onChange={(e) => setMimicTarget(e.target.value)}
            placeholder="e.g., Gravelly Action Hero, Calm Nature Narrator, Energetic Shonen Rival..."
            className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        {/* Custom Scene Prompt OR Pasted Script */}
        <ModeSpatialPanel
          modeKey={mode}
          signature={mode === 'custom' ? 'nebula' : mode === 'paste' ? 'astrolabe' : 'nova'}
        >
          {mode === 'custom' && (
            <div className="space-y-2">
              <label htmlFor="custom-scene-prompt" className="block text-sm font-medium text-slate-300">
                Custom Scene Prompt
              </label>
              <textarea
                id="custom-scene-prompt"
                name="customScenePrompt"
                rows={4}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Describe the scene, stakes, character conflict, or product commercial you want your AI provider to write..."
                className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          {mode === 'paste' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="pasted-script-title" className="block text-sm font-medium text-slate-300">
                  Scene / Project Title (Optional)
                </label>
                <input
                  id="pasted-script-title"
                  name="pastedScriptTitle"
                  type="text"
                  value={pastedTitle}
                  onChange={(e) => setPastedTitle(e.target.value)}
                  placeholder="e.g., My Trailer Audition or Hinglish Reel Dub"
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="pasted-script-body" className="block text-sm font-medium text-slate-300">
                  Paste Your Script (Each line or sentence becomes a timed cue)
                </label>
                <textarea
                  id="pasted-script-body"
                  name="pastedScriptBody"
                  rows={5}
                  value={pastedScript}
                  onChange={(e) => setPastedScript(e.target.value)}
                  placeholder={"NARRATOR: In a world without silence...\nHERO: We take the city back tonight!"}
                  className="w-full rounded-lg border border-slate-700 bg-[#090C12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          )}
        </ModeSpatialPanel>

        <CosmicProcessSimulation
          active={isGenerating}
          phase={drillSim.phase}
          theme="planet_coalesce"
          compact
          label="Coalescing Custom Voice Scene..."
          sublabel="Generating timed cue beats, director brief & vocal cadence targets"
        />

        {errorMsg && (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300 flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <div className="flex flex-wrap items-center gap-2">
              {(!hasByokKey || isMissingByokKeyError(errorMsg)) && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1 text-xs font-semibold text-slate-950"
                >
                  Connect Key
                </button>
              )}
              {mode !== 'paste' && (
                <button
                  type="button"
                  onClick={() => void executeGeneration()}
                  className="rounded-md bg-red-500/20 hover:bg-red-500/30 px-3 py-1 text-xs font-semibold text-red-200"
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
          <div className="text-xs text-slate-400">
            Target pace: <span className="font-mono text-slate-200">{selectedGenre.targetWpm} WPM</span> ·
            Reference voice: <span className="font-mono text-slate-200">{selectedGenre.recommendedVoice}</span>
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
                <span>Creating Scene...</span>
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
