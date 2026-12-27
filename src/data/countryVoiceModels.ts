export type VoiceModelGender = 'male' | 'female' | 'neutral';

export interface CountryVoiceModel {
  id: string;
  country: string;
  continent: string;
  label: string;
  gender: VoiceModelGender;
  languageName: string;
  langCode: string;
  accentStyle: string;
  geminiVoiceName: string;
  pitchOffsetSt: number;
  formantTilt: number;
}

export interface UserVoiceCloneProfile {
  name: string;
  avgPitchHz: number;
  stabilityScore: number;
  preferredLanguage: string;
  sampleDurationSec: number;
  updatedAt: string;
}

const USER_VOICE_PROFILE_KEY = 'voiceforge_user_voice_profile_v1';

/**
 * 15 Global Country & Continent AI Voice Models:
 * 7 Male + 7 Female + 1 Neutral Studio Narrator across continents.
 */
export const COUNTRY_VOICE_MODELS: CountryVoiceModel[] = [
  // 7 Male Models
  {
    id: 'in-male',
    country: 'India',
    continent: 'Asia',
    label: 'Mumbai Studio Male',
    gender: 'male',
    languageName: 'Hindi',
    langCode: 'hi-IN',
    accentStyle: 'Warm Hindi / Hinglish cinema narration',
    geminiVoiceName: 'Charon',
    pitchOffsetSt: 0,
    formantTilt: 0,
  },
  {
    id: 'us-male',
    country: 'United States',
    continent: 'North America',
    label: 'New York Trailer Male',
    gender: 'male',
    languageName: 'English',
    langCode: 'en-US',
    accentStyle: 'Crisp US broadcast & documentary baritone',
    geminiVoiceName: 'Fenrir',
    pitchOffsetSt: -1,
    formantTilt: -1,
  },
  {
    id: 'uk-male',
    country: 'United Kingdom',
    continent: 'Europe',
    label: 'London Drama Male',
    gender: 'male',
    languageName: 'English',
    langCode: 'en-GB',
    accentStyle: 'Refined British theatrical drama',
    geminiVoiceName: 'Charon',
    pitchOffsetSt: -0.5,
    formantTilt: 0,
  },
  {
    id: 'jp-male',
    country: 'Japan',
    continent: 'Asia',
    label: 'Tokyo Anime Hero Male',
    gender: 'male',
    languageName: 'Japanese',
    langCode: 'ja-JP',
    accentStyle: 'Energetic anime protagonist cadence',
    geminiVoiceName: 'Puck',
    pitchOffsetSt: 1.5,
    formantTilt: 1,
  },
  {
    id: 'de-male',
    country: 'Germany',
    continent: 'Europe',
    label: 'Berlin Deep Doc Male',
    gender: 'male',
    languageName: 'German',
    langCode: 'de-DE',
    accentStyle: 'Commanding European bass narration',
    geminiVoiceName: 'Fenrir',
    pitchOffsetSt: -2,
    formantTilt: -1.5,
  },
  {
    id: 'br-male',
    country: 'Brazil',
    continent: 'South America',
    label: 'São Paulo Creator Male',
    gender: 'male',
    languageName: 'Portuguese',
    langCode: 'pt-BR',
    accentStyle: 'Upbeat Latin creator storytelling',
    geminiVoiceName: 'Puck',
    pitchOffsetSt: 0.5,
    formantTilt: 0.5,
  },
  {
    id: 'ng-male',
    country: 'Nigeria',
    continent: 'Africa',
    label: 'Lagos Host Male',
    gender: 'male',
    languageName: 'English',
    langCode: 'en-NG',
    accentStyle: 'Rich West African broadcast clarity',
    geminiVoiceName: 'Charon',
    pitchOffsetSt: -1,
    formantTilt: -0.5,
  },

  // 7 Female Models
  {
    id: 'in-female',
    country: 'India',
    continent: 'Asia',
    label: 'Delhi Expressive Female',
    gender: 'female',
    languageName: 'Hindi',
    langCode: 'hi-IN',
    accentStyle: 'Clear Hindi / Hinglish dubbing & reels',
    geminiVoiceName: 'Kore',
    pitchOffsetSt: 0,
    formantTilt: 0.5,
  },
  {
    id: 'kr-female',
    country: 'South Korea',
    continent: 'Asia',
    label: 'Seoul K-Drama Female',
    gender: 'female',
    languageName: 'Korean',
    langCode: 'ko-KR',
    accentStyle: 'Soft melodic Korean drama delivery',
    geminiVoiceName: 'Zephyr',
    pitchOffsetSt: 1.5,
    formantTilt: 1,
  },
  {
    id: 'fr-female',
    country: 'France',
    continent: 'Europe',
    label: 'Paris Cinema Female',
    gender: 'female',
    languageName: 'French',
    langCode: 'fr-FR',
    accentStyle: 'Poetic European film narration',
    geminiVoiceName: 'Kore',
    pitchOffsetSt: 0.5,
    formantTilt: 0.5,
  },
  {
    id: 'es-female',
    country: 'Spain',
    continent: 'Europe',
    label: 'Madrid Dubbing Female',
    gender: 'female',
    languageName: 'Spanish',
    langCode: 'es-ES',
    accentStyle: 'Expressive Castilian dialogue',
    geminiVoiceName: 'Aoede',
    pitchOffsetSt: 0.5,
    formantTilt: 0,
  },
  {
    id: 'ae-female',
    country: 'UAE',
    continent: 'Middle East',
    label: 'Dubai Multilingual Female',
    gender: 'female',
    languageName: 'Arabic',
    langCode: 'ar-AE',
    accentStyle: 'Warm Middle Eastern studio presenter',
    geminiVoiceName: 'Kore',
    pitchOffsetSt: 0,
    formantTilt: -0.5,
  },
  {
    id: 'au-female',
    country: 'Australia',
    continent: 'Oceania',
    label: 'Sydney Explainer Female',
    gender: 'female',
    languageName: 'English',
    langCode: 'en-AU',
    accentStyle: 'Bright Australian tutorial voice',
    geminiVoiceName: 'Zephyr',
    pitchOffsetSt: 1,
    formantTilt: 0.5,
  },
  {
    id: 'mx-female',
    country: 'Mexico',
    continent: 'North America',
    label: 'CDMX Story Female',
    gender: 'female',
    languageName: 'Spanish',
    langCode: 'es-MX',
    accentStyle: 'Warm Latin American character dub',
    geminiVoiceName: 'Aoede',
    pitchOffsetSt: 0,
    formantTilt: 0.5,
  },

  // 1 Neutral Universal Model
  {
    id: 'global-neutral',
    country: 'Global',
    continent: 'Universal',
    label: 'Universal Studio Narrator',
    gender: 'neutral',
    languageName: 'English',
    langCode: 'en-US',
    accentStyle: 'Balanced neutral studio explainer',
    geminiVoiceName: 'Puck',
    pitchOffsetSt: 0,
    formantTilt: 0,
  },
];

export function loadUserVoiceProfile(): UserVoiceCloneProfile | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(USER_VOICE_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserVoiceCloneProfile>;
    if (!parsed || typeof parsed.avgPitchHz !== 'number') return null;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'My Voice Profile',
      avgPitchHz: Math.max(70, Math.min(350, parsed.avgPitchHz)),
      stabilityScore: typeof parsed.stabilityScore === 'number' ? parsed.stabilityScore : 80,
      preferredLanguage: typeof parsed.preferredLanguage === 'string' ? parsed.preferredLanguage : 'Hindi',
      sampleDurationSec: typeof parsed.sampleDurationSec === 'number' ? parsed.sampleDurationSec : 4,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveUserVoiceProfile(profile: UserVoiceCloneProfile): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_VOICE_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearUserVoiceProfile(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(USER_VOICE_PROFILE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
