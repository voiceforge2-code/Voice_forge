import React, {useMemo, useState} from 'react';
import {CheckCircle2, Play, RefreshCw, Sparkles, Target} from 'lucide-react';
import {getGenreById, type DrillScene} from '../data/voiceCatalog';
import {generateAiDrill} from '../services/geminiClient';

export interface PracticeExercise {
  id: string;
  title: string;
  focus: string;
  durationSec: number;
  targetPitchHz: number;
  targetWpm: number;
  genreId: string;
  scriptLine: string;
  coachingTip: string;
}

type PlanGoal = 'dubbing' | 'clarity' | 'acting' | 'pitch';

const OFFLINE_EXERCISE_BANK: Record<PlanGoal, PracticeExercise[][]> = {
  dubbing: [
    [
      {
        id: 'dub-1',
        title: '1. Breath Anchor & Entry Timing',
        focus: 'Hit cue start cleanly without throat tension',
        durationSec: 15,
        targetPitchHz: 145,
        targetWpm: 135,
        genreId: 'anime',
        scriptLine: 'Wait—did you hear that? Everyone stay low until the gate opens!',
        coachingTip: 'Take a silent belly breath 1 second before speaking and land the final word firmly.',
      },
      {
        id: 'dub-2',
        title: '2. Emotional Volume Escalation',
        focus: 'Raise intensity without mic clipping',
        durationSec: 20,
        targetPitchHz: 175,
        targetWpm: 150,
        genreId: 'anime',
        scriptLine: 'I am not stepping back this time. If this is the final round, I give it everything!',
        coachingTip: 'Open your throat space and angle 30° off-axis from the mic on the loudest phrase.',
      },
    ],
    [
      {
        id: 'dub-3',
        title: '1. Calm Documentary Narration',
        focus: 'Steady pitch & authoritative mid-tone',
        durationSec: 20,
        targetPitchHz: 130,
        targetWpm: 125,
        genreId: 'documentary',
        scriptLine: 'Beneath the quiet surface of the ocean lies a world untouched by sunlight for millions of years.',
        coachingTip: 'Keep even airflow through the comma pause so your ending words stay rich.',
      },
      {
        id: 'dub-4',
        title: '2. Fast Dialogue Lip-Match Pace',
        focus: 'Tight 160 WPM rhythm control',
        durationSec: 15,
        targetPitchHz: 160,
        targetWpm: 160,
        genreId: 'commercial',
        scriptLine: 'Three seconds left on the clock—grab the drive, lock the door, and meet me at the roof!',
        coachingTip: 'Crisp consonants keep fast lines intelligible without sounding rushed.',
      },
    ],
  ],
  clarity: [
    [
      {
        id: 'clr-1',
        title: '1. Consonant Articulation Warmup',
        focus: 'Crisp P/T/K/D stops & zero mumbling',
        durationSec: 15,
        targetPitchHz: 140,
        targetWpm: 120,
        genreId: 'commercial',
        scriptLine: 'Crisp copper cups capture clear coastal currents quickly and cleanly.',
        coachingTip: 'Over-articulate each consonant by 15% during practice so real takes sound effortless.',
      },
      {
        id: 'clr-2',
        title: '2. Broadcast Mic Presence',
        focus: 'Consistent proximity & sibilance control',
        durationSec: 20,
        targetPitchHz: 135,
        targetWpm: 135,
        genreId: 'documentary',
        scriptLine: 'Welcome back to tonight’s special report. Let us break down the facts step by step.',
        coachingTip: 'Maintain 6 inches from the mic and soften sharp S sounds.',
      },
    ],
  ],
  acting: [
    [
      {
        id: 'act-1',
        title: '1. Contrast Shift (Whisper to Resolve)',
        focus: 'Dynamic range & believable subtext',
        durationSec: 20,
        targetPitchHz: 150,
        targetWpm: 130,
        genreId: 'audiobook',
        scriptLine: 'You thought I forgot... No. I remembered every single promise you broke.',
        coachingTip: 'Hold a full 1-second silence at the ellipsis before shifting into firm resolve.',
      },
      {
        id: 'act-2',
        title: '2. High-Energy Hero Callout',
        focus: 'Projection with zero vocal crack',
        durationSec: 15,
        targetPitchHz: 185,
        targetWpm: 155,
        genreId: 'gaming',
        scriptLine: 'Shields up! Flank left now—we push the objective together on three!',
        coachingTip: 'Support the shout from your diaphragm rather than squeezing your neck.',
      },
    ],
  ],
  pitch: [
    [
      {
        id: 'pit-1',
        title: '1. Low Bass Resonance Hold',
        focus: 'Relaxed chest voice & warm sub-tone',
        durationSec: 15,
        targetPitchHz: 115,
        targetWpm: 115,
        genreId: 'trailer',
        scriptLine: 'In a city built on shadows, only one voice dares to speak the truth.',
        coachingTip: 'Drop your shoulders, relax your jaw, and let the sound vibrate in your chest.',
      },
      {
        id: 'pit-2',
        title: '2. Bright Youthful Character Lift',
        focus: 'Forward mask placement & nimble pitch',
        durationSec: 15,
        targetPitchHz: 205,
        targetWpm: 155,
        genreId: 'anime',
        scriptLine: 'Whoa, seriously?! We actually cleared the impossible stage on our very first try!',
        coachingTip: 'Smile slightly while speaking to lift resonance cleanly into the facial mask.',
      },
    ],
  ],
};

interface BeginnerPracticePlannerProps {
  uiLanguage: string;
  dubLanguage: string;
  hasByokKey: boolean;
  onLaunchExercise: (scene: DrillScene) => void;
}

export const BeginnerPracticePlanner: React.FC<BeginnerPracticePlannerProps> = ({
  dubLanguage,
  hasByokKey,
  onLaunchExercise,
}) => {
  const [goal, setGoal] = useState<PlanGoal>('dubbing');
  const [variantIdx, setVariantIdx] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [aiExercises, setAiExercises] = useState<PracticeExercise[] | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const activeExercises = useMemo(() => {
    if (aiExercises && aiExercises.length > 0) return aiExercises;
    const bank = OFFLINE_EXERCISE_BANK[goal];
    return bank[variantIdx % bank.length];
  }, [aiExercises, goal, variantIdx]);

  const handleStartExercise = (ex: PracticeExercise) => {
    setCompletedIds((prev) => (prev.includes(ex.id) ? prev : [...prev, ex.id]));
    const genre = getGenreById(ex.genreId);
    const scene: DrillScene = {
      id: `practice-plan-${ex.id}-${Date.now()}`,
      title: ex.title,
      language: dubLanguage || 'English',
      genreId: genre.id,
      genreName: genre.name,
      mimicTarget: ex.focus,
      durationSec: ex.durationSec,
      sceneSummary: ex.focus,
      directorBrief: ex.coachingTip,
      targetPitchHz: ex.targetPitchHz,
      targetWpm: ex.targetWpm,
      storyboardImage: genre.storyboardImage,
      lines: [
        {
          id: `${ex.id}-line-1`,
          speaker: 'PRACTICE',
          text: ex.scriptLine,
          emotionCue: ex.focus,
          startSec: 0,
          endSec: Math.max(6, ex.durationSec - 2),
        },
      ],
    };
    onLaunchExercise(scene);
  };

  const handleRegeneratePlan = async () => {
    if (!hasByokKey) {
      setAiExercises(null);
      setVariantIdx((v) => v + 1);
      return;
    }
    setIsGenerating(true);
    try {
      const genreId = goal === 'pitch' ? 'trailer' : goal === 'acting' ? 'audiobook' : 'anime';
      const genre = getGenreById(genreId);
      const res = await generateAiDrill({
        language: dubLanguage || 'English',
        genre: genre.name,
        durationSec: 15,
        customPrompt: `Beginner "${goal}" vocal practice exercise`,
      });
      const customEx: PracticeExercise = {
        id: `ai-ex-${Date.now()}`,
        title: `AI Custom Drill: ${res.title}`,
        focus: res.sceneSummary || `${goal} mastery`,
        durationSec: res.durationSec || 15,
        targetPitchHz: res.targetPitchHz || 155,
        targetWpm: res.targetWpm || 135,
        genreId,
        scriptLine: res.lines[0]?.text || 'Give this line your clearest breath support and emotional delivery!',
        coachingTip: res.directorBrief || 'Anchor your breath and keep consistent mic distance.',
      };
      const fallbackSecond = OFFLINE_EXERCISE_BANK[goal][(variantIdx + 1) % OFFLINE_EXERCISE_BANK[goal].length][1];
      setAiExercises([customEx, fallbackSecond]);
    } catch {
      setAiExercises(null);
      setVariantIdx((v) => v + 1);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section className="rounded-2xl border border-cyan-400/30 bg-[#0A101E]/90 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Beginner Practice Planner</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white">
            Guided Daily Vocal Exercises ({completedIds.length}/{activeExercises.length} Started)
          </h2>
        </div>

        <button
          type="button"
          disabled={isGenerating}
          onClick={() => void handleRegeneratePlan()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-bold text-cyan-100 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>{isGenerating ? 'Generating...' : 'New Exercises'}</span>
        </button>
      </div>

      {/* Focus Selector */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            {id: 'dubbing', label: 'Dubbing & Timing'},
            {id: 'clarity', label: 'Clarity & Diction'},
            {id: 'acting', label: 'Character Acting'},
            {id: 'pitch', label: 'Pitch & Range'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setGoal(tab.id);
              setAiExercises(null);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
              goal === tab.id
                ? 'border-amber-400 bg-amber-400 text-[#05070E]'
                : 'border-white/10 bg-[#0D1426] text-slate-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Exercise Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {activeExercises.map((ex) => {
          const done = completedIds.includes(ex.id);
          return (
            <div
              key={ex.id}
              className="rounded-xl border border-white/10 bg-[#070B14] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{ex.title}</span>
                  {done && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                </div>
                <p className="text-xs text-cyan-200 flex items-center gap-1">
                  <Target className="w-3 h-3 shrink-0" />
                  <span>{ex.focus}</span>
                </p>
                <p className="text-xs italic text-amber-200/90 border-l-2 border-amber-400/50 pl-2.5 py-0.5">
                  &ldquo;{ex.scriptLine}&rdquo;
                </p>
                <p className="text-[11px] text-slate-400">{ex.coachingTip}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {ex.targetPitchHz} Hz · {ex.targetWpm} WPM · {ex.durationSec}s
                </span>
                <button
                  type="button"
                  onClick={() => handleStartExercise(ex)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-xs font-extrabold text-[#05070E]"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Start Exercise</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
