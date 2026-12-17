export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  region: 'Global' | 'Indian' | 'European' | 'Asian' | 'Middle East & Africa';
  speechLang: string;
}

export interface VoiceGenre {
  id: string;
  name: string;
  shortName: string;
  description: string;
  targetPitchMinHz: number;
  targetPitchMaxHz: number;
  targetWpm: number;
  targetStability: number;
  recommendedVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  storyboardImage: string;
  defaultFxPreset: FxPresetId;
  cueStyle: string;
}

export type FxPresetId =
  | 'natural_clean'
  | 'trailer_sub_bass'
  | 'anime_crisp'
  | 'radio_broadcast'
  | 'robot_synth'
  | 'warm_narrator'
  | 'soft_whisper'
  | 'cinematic_hall';

export interface ScriptCueLine {
  id: string;
  speaker: string;
  text: string;
  emotionCue: string;
  startSec: number;
  endSec: number;
}

export interface DrillScene {
  id: string;
  title: string;
  language: string;
  genreId: string;
  genreName: string;
  mimicTarget?: string;
  durationSec: number;
  sceneSummary: string;
  directorBrief: string;
  targetPitchHz: number;
  targetWpm: number;
  storyboardImage: string;
  lines: ScriptCueLine[];
}

export interface ArchetypePreset {
  id: string;
  title: string;
  category: 'Character & Dub' | 'Broadcast & Narration' | 'Gaming & Social';
  mimicTarget: string;
  genreId: string;
  language: string;
  summary: string;
  targetPitchHz: number;
  targetWpm: number;
  sampleLine: string;
}

export interface ProgressEntry {
  id: string;
  dateLabel: string;
  dateKey?: string;
  timestamp: number;
  title: string;
  genreName: string;
  language: string;
  score: number;
  wpm: number;
  pitchStability: number;
}

export interface VocalBreakFinding {
  id: string;
  startSec: number;
  endSec: number;
  type: 'voice_crack' | 'pitch_dropout' | 'breath_drop' | 'thin_strain' | 'clipping_peak';
  severity: 'high' | 'medium' | 'low';
  pitchJumpSt?: number;
  dbDrop?: number;
  summary: string;
  physicalFix: string;
}

export interface CoachingPillarItem {
  pillar: string;
  status: 'strong' | 'needs_work' | 'critical';
  insight: string;
  drillFix: string;
}

export interface AcousticDiagnosticSummary {
  durationSec: number;
  avgPitchHz: number;
  minPitchHz: number;
  maxPitchHz: number;
  pitchRangeSemitones: number;
  pitchStability: number;
  constancyScore: number;
  avgDb: number;
  peakDb: number;
  dynamicRangeDb: number;
  breathSupportScore: number;
  strainIndex: number;
  chestWarmthRatio: number;
  activeSpeechRatio: number;
  phraseCount: number;
  pauseCount: number;
  endingDropCount: number;
  clippingCount: number;
  micDistanceStatus: 'too_close_clipping' | 'optimal' | 'too_far_quiet';
}

export interface VoiceAnalysisReport {
  overallScore: number;
  estimatedWpm: number;
  directorNote: string;
  demoCoachingCue: string;
  spokenCoachScript?: string;
  analysisMode?: 'raw_audio_multimodal' | 'acoustic_dsp_guided';
  modelUsed?: string;
  detectedBreaks?: VocalBreakFinding[];
  coachingPillars?: CoachingPillarItem[];
  acousticSummary?: AcousticDiagnosticSummary;
  missingElements: Array<{
    area: string;
    severity: 'high' | 'medium' | 'low' | string;
    finding: string;
    fixAction: string;
  }>;
  targetMetrics: {
    wpm: number;
    pitchStability: number;
    vocalDynamics: number;
    clarity: number;
    emotionMatch: number;
  };
  userMetrics: {
    wpm: number;
    pitchStability: number;
    vocalDynamics: number;
    clarity: number;
    emotionMatch: number;
  };
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {code: 'en', name: 'English', nativeName: 'English', region: 'Global', speechLang: 'en-US'},
  {code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', region: 'Indian', speechLang: 'hi-IN'},
  {code: 'hi-en', name: 'Hinglish', nativeName: 'Hinglish (हिन्दी + English)', region: 'Indian', speechLang: 'hi-IN'},
  {code: 'ja', name: 'Japanese', nativeName: '日本語', region: 'Asian', speechLang: 'ja-JP'},
  {code: 'ko', name: 'Korean', nativeName: '한국어', region: 'Asian', speechLang: 'ko-KR'},
  {code: 'es', name: 'Spanish', nativeName: 'Español', region: 'Global', speechLang: 'es-ES'},
  {code: 'fr', name: 'French', nativeName: 'Français', region: 'European', speechLang: 'fr-FR'},
  {code: 'de', name: 'German', nativeName: 'Deutsch', region: 'European', speechLang: 'de-DE'},
  {code: 'ar', name: 'Arabic', nativeName: 'العربية', region: 'Middle East & Africa', speechLang: 'ar-SA'},
  {code: 'pt', name: 'Portuguese', nativeName: 'Português', region: 'Global', speechLang: 'pt-BR'},
  {code: 'ru', name: 'Russian', nativeName: 'Русский', region: 'European', speechLang: 'ru-RU'},
  {code: 'zh', name: 'Mandarin Chinese', nativeName: '中文 (普通话)', region: 'Asian', speechLang: 'zh-CN'},
  {code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', region: 'Indian', speechLang: 'ta-IN'},
  {code: 'te', name: 'Telugu', nativeName: 'తెలుగు', region: 'Indian', speechLang: 'te-IN'},
  {code: 'bn', name: 'Bengali', nativeName: 'বাংলা', region: 'Indian', speechLang: 'bn-IN'},
  {code: 'mr', name: 'Marathi', nativeName: 'मराठी', region: 'Indian', speechLang: 'mr-IN'},
  {code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', region: 'Indian', speechLang: 'gu-IN'},
  {code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', region: 'Indian', speechLang: 'pa-IN'},
  {code: 'ur', name: 'Urdu', nativeName: 'اردو', region: 'Indian', speechLang: 'ur-PK'},
  {code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', region: 'Indian', speechLang: 'kn-IN'},
  {code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', region: 'Indian', speechLang: 'ml-IN'},
  {code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', region: 'Indian', speechLang: 'or-IN'},
  {code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', region: 'Indian', speechLang: 'as-IN'},
  {code: 'it', name: 'Italian', nativeName: 'Italiano', region: 'European', speechLang: 'it-IT'},
  {code: 'tr', name: 'Turkish', nativeName: 'Türkçe', region: 'Middle East & Africa', speechLang: 'tr-TR'},
  {code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', region: 'Asian', speechLang: 'id-ID'},
  {code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', region: 'Asian', speechLang: 'vi-VN'},
  {code: 'th', name: 'Thai', nativeName: 'ไทย', region: 'Asian', speechLang: 'th-TH'},
  {code: 'nl', name: 'Dutch', nativeName: 'Nederlands', region: 'European', speechLang: 'nl-NL'},
  {code: 'pl', name: 'Polish', nativeName: 'Polski', region: 'European', speechLang: 'pl-PL'},
  {code: 'sv', name: 'Swedish', nativeName: 'Svenska', region: 'European', speechLang: 'sv-SE'},
  {code: 'no', name: 'Norwegian', nativeName: 'Norsk', region: 'European', speechLang: 'nb-NO'},
  {code: 'el', name: 'Greek', nativeName: 'Ελληνικά', region: 'European', speechLang: 'el-GR'},
  {code: 'he', name: 'Hebrew', nativeName: 'עברית', region: 'Middle East & Africa', speechLang: 'he-IL'},
  {code: 'fa', name: 'Persian', nativeName: 'فارسی', region: 'Middle East & Africa', speechLang: 'fa-IR'},
  {code: 'uk', name: 'Ukrainian', nativeName: 'Українська', region: 'European', speechLang: 'uk-UA'},
  {code: 'cs', name: 'Czech', nativeName: 'Čeština', region: 'European', speechLang: 'cs-CZ'},
  {code: 'ro', name: 'Romanian', nativeName: 'Română', region: 'European', speechLang: 'ro-RO'},
  {code: 'hu', name: 'Hungarian', nativeName: 'Magyar', region: 'European', speechLang: 'hu-HU'},
  {code: 'fi', name: 'Finnish', nativeName: 'Suomi', region: 'European', speechLang: 'fi-FI'},
  {code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', region: 'Middle East & Africa', speechLang: 'sw-KE'},
  {code: 'tl', name: 'Tagalog', nativeName: 'Tagalog', region: 'Asian', speechLang: 'fil-PH'},
  {code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', region: 'Asian', speechLang: 'ms-MY'},
  {code: 'ne', name: 'Nepali', nativeName: 'नेपाली', region: 'Indian', speechLang: 'ne-NP'},
  {code: 'si', name: 'Sinhala', nativeName: 'සිංහල', region: 'Asian', speechLang: 'si-LK'},
];

export const VOICE_GENRES: VoiceGenre[] = [
  {
    id: 'anime',
    name: 'Anime & Character Dubbing',
    shortName: 'Anime Dub',
    description: 'High-dynamic emotional shifts, sharp consonant bursts, and disciplined ADR timing.',
    targetPitchMinHz: 155,
    targetPitchMaxHz: 265,
    targetWpm: 145,
    targetStability: 84,
    recommendedVoice: 'Puck',
    storyboardImage: '/images/scene_anime_summit_1795026142133.jpg',
    defaultFxPreset: 'anime_crisp',
    cueStyle: 'Intense anime protagonist, urgent emotional rise, sharp breath intake',
  },
  {
    id: 'mimicry',
    name: 'Celebrity / Character Mimicry & Impressions',
    shortName: 'Mimicry',
    description: 'Vocal tract placement, signature cadence locks, and distinctive inflection patterns.',
    targetPitchMinHz: 95,
    targetPitchMaxHz: 230,
    targetWpm: 128,
    targetStability: 88,
    recommendedVoice: 'Zephyr',
    storyboardImage: '/images/scene_noir_rain_1795026141593.jpg',
    defaultFxPreset: 'natural_clean',
    cueStyle: 'Distinctive character impression with deliberate cadence and signature inflection',
  },
  {
    id: 'trailer',
    name: 'Deep Bass / Movie Trailer Voice',
    shortName: 'Trailer Bass',
    description: 'Sub-chest resonance, unhurried gravitas, and cinematic dramatic pauses.',
    targetPitchMinHz: 78,
    targetPitchMaxHz: 122,
    targetWpm: 105,
    targetStability: 92,
    recommendedVoice: 'Charon',
    storyboardImage: '/images/scene_noir_rain_1795026141593.jpg',
    defaultFxPreset: 'trailer_sub_bass',
    cueStyle: 'Deep cinematic movie trailer bass, authoritative chest resonance, dramatic pauses',
  },
  {
    id: 'youtube',
    name: 'YouTube / Faceless Storytelling',
    shortName: 'Storyteller',
    description: 'Hook-driven conversational clarity, rhythmic curiosity loops, and crisp mic proximity.',
    targetPitchMinHz: 115,
    targetPitchMaxHz: 185,
    targetWpm: 152,
    targetStability: 87,
    recommendedVoice: 'Kore',
    storyboardImage: '/images/hero_dubbing_studio_1795026140984.jpg',
    defaultFxPreset: 'radio_broadcast',
    cueStyle: 'Engaging documentary YouTube narrator, punchy hook emphasis, clean rhythm',
  },
  {
    id: 'commercial',
    name: 'Commercials & Energetic Ads',
    shortName: 'Commercial',
    description: 'Bright smile resonance, brisk 15s/30s time compression, and persuasive callout peaks.',
    targetPitchMinHz: 135,
    targetPitchMaxHz: 225,
    targetWpm: 162,
    targetStability: 86,
    recommendedVoice: 'Zephyr',
    storyboardImage: '/images/hero_dubbing_studio_1795026140984.jpg',
    defaultFxPreset: 'radio_broadcast',
    cueStyle: 'Upbeat persuasive commercial voiceover, smiling articulation, crisp finish',
  },
  {
    id: 'documentary',
    name: 'Documentary & Explainer',
    shortName: 'Documentary',
    description: 'Warm, trustworthy authority, balanced breath support, and calm informational pacing.',
    targetPitchMinHz: 100,
    targetPitchMaxHz: 155,
    targetWpm: 130,
    targetStability: 91,
    recommendedVoice: 'Fenrir',
    storyboardImage: '/images/scene_doc_fjord_1795026142616.jpg',
    defaultFxPreset: 'natural_clean',
    cueStyle: 'Warm British/naturalist documentary narrator, calm authority, unhurried poise',
  },
  {
    id: 'audiobook',
    name: 'Audiobook & Horror/Suspense',
    shortName: 'Suspense',
    description: 'Intimate whisper-to-swell dynamics, room-tone stillness, and chilling restraint.',
    targetPitchMinHz: 90,
    targetPitchMaxHz: 165,
    targetWpm: 118,
    targetStability: 89,
    recommendedVoice: 'Charon',
    storyboardImage: '/images/scene_noir_rain_1795026141593.jpg',
    defaultFxPreset: 'cinematic_hall',
    cueStyle: 'Intimate suspenseful audiobook whisper-baritone, tense slow pauses',
  },
  {
    id: 'gaming',
    name: 'Gaming & Esports Commentary',
    shortName: 'Esports',
    description: 'High-velocity play-by-play projection, breath recovery under speed, and hype peaks.',
    targetPitchMinHz: 145,
    targetPitchMaxHz: 255,
    targetWpm: 175,
    targetStability: 82,
    recommendedVoice: 'Puck',
    storyboardImage: '/images/scene_anime_summit_1795026142133.jpg',
    defaultFxPreset: 'anime_crisp',
    cueStyle: 'High-energy esports caster, rapid crisp diction, explosive clutch callout',
  },
];

export const ARCHETYPE_PRESETS: ArchetypePreset[] = [
  {
    id: 'midnight_trailer',
    title: 'Movie Trailer Bass',
    category: 'Character & Dub',
    mimicTarget: 'Classic Hollywood Gravel Narrator',
    genreId: 'trailer',
    language: 'English',
    summary: 'Drop larynx slightly, sustain chest airflow on final syllables, and hold 0.6s dramatic pauses.',
    targetPitchHz: 94,
    targetWpm: 102,
    sampleLine: 'In a world built on silence... one frequency refused to fade.',
  },
  {
    id: 'anime_hero',
    title: 'Anime Hero Breakthrough',
    category: 'Character & Dub',
    mimicTarget: 'Fearless Shonen Protagonist',
    genreId: 'anime',
    language: 'English',
    summary: 'Bright forward mask projection, crisp consonant snaps, and unwavering upward resolve.',
    targetPitchHz: 192,
    targetWpm: 146,
    sampleLine: 'Even if the sky tears open above us, I will never drop this shield!',
  },
  {
    id: 'shonen_rival',
    title: 'Japanese Anime Rival',
    category: 'Character & Dub',
    mimicTarget: 'Determined Anime Rival',
    genreId: 'anime',
    language: 'Japanese',
    summary: 'Project forward mask resonance and snap consonants cleanly on the final beat.',
    targetPitchHz: 195,
    targetWpm: 148,
    sampleLine: 'まだ終わりじゃない！限界の先へ、今ここで踏み込むんだ！',
  },
  {
    id: 'obsidian_villain',
    title: 'Calculated Mastermind Villain',
    category: 'Character & Dub',
    mimicTarget: 'Cold Velvet-Baritone Antagonist',
    genreId: 'audiobook',
    language: 'English',
    summary: 'Speak just above a whisper with razor-sharp diction and unnervingly slow pauses.',
    targetPitchHz: 98,
    targetWpm: 108,
    sampleLine: 'You brought an army to my gates... and never once asked who unlocked the door.',
  },
  {
    id: 'calm_narrator',
    title: 'Calm Nature Narrator',
    category: 'Broadcast & Narration',
    mimicTarget: 'Authoritative Calm Chronicler',
    genreId: 'documentary',
    language: 'English',
    summary: 'Warm mid-chest tone with even vowel length, soft breath transitions, and calm reverence.',
    targetPitchHz: 120,
    targetWpm: 124,
    sampleLine: 'Beneath these towering basalt cliffs, the tide keeps a rhythm older than memory.',
  },
  {
    id: 'news_anchor',
    title: 'Prime-Time News Anchor',
    category: 'Broadcast & Narration',
    mimicTarget: 'Authoritative Live Broadcast Desk Anchor',
    genreId: 'commercial',
    language: 'English',
    summary: 'Crisp studio diction, controlled downward inflection on headlines, and zero filler hesitation.',
    targetPitchHz: 138,
    targetWpm: 156,
    sampleLine: 'Breaking tonight: orbital telemetry confirms the deep-space relay has just come online.',
  },
  {
    id: 'bollywood_noir',
    title: 'Hindi Noir Dubbing',
    category: 'Character & Dub',
    mimicTarget: 'Brooding Hindi Crime Detective',
    genreId: 'audiobook',
    language: 'Hindi',
    summary: 'Keep breath low and controlled; let pauses carry the tension between Hindi clauses.',
    targetPitchHz: 110,
    targetWpm: 116,
    sampleLine: 'शहर की हर बारिश सबूत धो देती है... सिवाय उस एक आवाज़ के।',
  },
  {
    id: 'hinglish_action',
    title: 'Hinglish Urban Dubbing',
    category: 'Character & Dub',
    mimicTarget: 'High-Charisma Hindi/Hinglish Action Hero',
    genreId: 'mimicry',
    language: 'Hindi',
    summary: 'Blend punchy Hindi attitude with natural Hinglish cadence and sharp chest emphasis.',
    targetPitchHz: 128,
    targetWpm: 136,
    sampleLine: 'Plan simple hai boss—ya toh game aaj khatam hoga, ya hum history likhenge!',
  },
  {
    id: 'gaming_streamer',
    title: 'Gaming Streamer & Caster',
    category: 'Gaming & Social',
    mimicTarget: 'Hype Arena Streamer & Shoutcaster',
    genreId: 'gaming',
    language: 'English',
    summary: 'Rapid breath recovery, infectious hype rise, and clean diction above 165 WPM.',
    targetPitchHz: 185,
    targetWpm: 170,
    sampleLine: 'No way he just pulled off the triple-parry on one HP—chat, clip that right now!',
  },
  {
    id: 'faceless_hook',
    title: 'YouTube Storyteller Hook',
    category: 'Gaming & Social',
    mimicTarget: 'High-Retention Documentary Creator',
    genreId: 'youtube',
    language: 'English',
    summary: 'Open with bright upward inflection on the first 5 words, then ground the cadence.',
    targetPitchHz: 145,
    targetWpm: 154,
    sampleLine: 'Nobody noticed the missing three seconds in the broadcast—until audio engineers slowed it down.',
  },
];

export const DEFAULT_DRILL_SCENES: Record<string, DrillScene> = {
  trailer: {
    id: 'scene-trailer-default',
    title: 'The Last Frequency',
    language: 'English',
    genreId: 'trailer',
    genreName: 'Deep Bass / Movie Trailer Voice',
    durationSec: 20,
    sceneSummary: 'A rain-drenched metropolis waits as an underground radio beacon awakens.',
    directorBrief: 'Anchor airflow in your sternum. Never rush the ellipsis—let the silence ring.',
    targetPitchHz: 96,
    targetWpm: 105,
    storyboardImage: '/images/scene_noir_rain_1795026141593.jpg',
    lines: [
      {
        id: 'l1',
        speaker: 'NARRATOR',
        text: 'They told us the signal was dead... buried beneath a decade of static.',
        emotionCue: 'Low chest gravel, unhurried',
        startSec: 0,
        endSec: 6.5,
      },
      {
        id: 'l2',
        speaker: 'NARRATOR',
        text: 'Tonight, every receiver in the city is listening again.',
        emotionCue: 'Controlled swell, firm consonants',
        startSec: 7.0,
        endSec: 13.0,
      },
      {
        id: 'l3',
        speaker: 'NARRATOR',
        text: 'This winter—hear the truth.',
        emotionCue: 'Sub-bass drop on final two words',
        startSec: 13.5,
        endSec: 19.0,
      },
    ],
  },
  anime: {
    id: 'scene-anime-default',
    title: 'Summit of the Emerald Storm',
    language: 'English',
    genreId: 'anime',
    genreName: 'Anime & Character Dubbing',
    durationSec: 18,
    sceneSummary: 'Two rivals stand at the windswept cliff edge as thunder gathers above the valley.',
    directorBrief: 'Hit the opening breath immediately, drive energy upward through line 2, and snap line 3.',
    targetPitchHz: 195,
    targetWpm: 148,
    storyboardImage: '/images/scene_anime_summit_1795026142133.jpg',
    lines: [
      {
        id: 'a1',
        speaker: 'REN',
        text: 'You really thought that barrier was enough to stop me?!',
        emotionCue: 'Sharp challenge, forward resonance',
        startSec: 0,
        endSec: 5.5,
      },
      {
        id: 'a2',
        speaker: 'REN',
        text: 'Every scar on this blade is a promise I refused to break!',
        emotionCue: 'Rising intensity, tight breath control',
        startSec: 6.0,
        endSec: 12.0,
      },
      {
        id: 'a3',
        speaker: 'REN',
        text: 'Now watch—I am breaking straight through!',
        emotionCue: 'Explosive climax',
        startSec: 12.5,
        endSec: 17.5,
      },
    ],
  },
  documentary: {
    id: 'scene-doc-default',
    title: 'Edge of the Northern Fjord',
    language: 'English',
    genreId: 'documentary',
    genreName: 'Documentary & Explainer',
    durationSec: 20,
    sceneSummary: 'Aerial sweep over ancient Nordic sea cliffs where glacial water meets the Atlantic.',
    directorBrief: 'Warm, even breath flow. Keep inflection curious yet grounded.',
    targetPitchHz: 122,
    targetWpm: 128,
    storyboardImage: '/images/scene_doc_fjord_1795026142616.jpg',
    lines: [
      {
        id: 'd1',
        speaker: 'HOST',
        text: 'At the far northern edge of the Atlantic, sheer granite cliffs rise straight out of the mist.',
        emotionCue: 'Calm wonder, open vowels',
        startSec: 0,
        endSec: 6.8,
      },
      {
        id: 'd2',
        speaker: 'HOST',
        text: 'For ten thousand winters, salt wind and glacial melt have carved these silent corridors.',
        emotionCue: 'Measured cadence, crisp diction',
        startSec: 7.2,
        endSec: 14.0,
      },
      {
        id: 'd3',
        speaker: 'HOST',
        text: 'And yet, beneath the surface, life thrives in astonishing abundance.',
        emotionCue: 'Gentle lift on final clause',
        startSec: 14.4,
        endSec: 19.5,
      },
    ],
  },
};


export function getGenreById(id: string): VoiceGenre {
  return VOICE_GENRES.find((g) => g.id === id) || VOICE_GENRES[2];
}

export function getLanguageByName(name: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find(
      (l) => l.name.toLowerCase() === name.toLowerCase() || l.code.toLowerCase() === name.toLowerCase(),
    ) || SUPPORTED_LANGUAGES[0]
  );
}

export function getTodaysPersonalizedChallenge(): DrillScene {
  const dayIndex = new Date().getDate() % 3;
  if (dayIndex === 0) return DEFAULT_DRILL_SCENES.trailer;
  if (dayIndex === 1) return DEFAULT_DRILL_SCENES.anime;
  return DEFAULT_DRILL_SCENES.documentary;
}

export {
  getLocalizedArchetypePresets,
  getLocalizedVoiceGenres,
  getLocalizedGenreById,
} from './localizedPresets';
