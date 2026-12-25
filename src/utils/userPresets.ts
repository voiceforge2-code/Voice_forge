import {type FxPresetId} from '../data/voiceCatalog';
import {createNeutralFxChainSettings, type FxChainSettings} from './audioAnalysis';

export interface StoredVideoFxValues {
  colorEnabled: boolean;
  contrast: number;
  saturation: number;
  brightness: number;
  warmth: number;
  tealOrange: boolean;
  glowEnabled: boolean;
  glowIntensity: number;
  glowRadius: number;
  shakeEnabled: boolean;
  shakeIntensity: number;
  shakeFrequency: number;
  vignette: number;
  blur: number;
  sharpness: number;
  chromaticFlash: boolean;
}

export interface UserAudioPreset {
  id: string;
  name: string;
  createdAt: string;
  fx: FxChainSettings;
}

export interface UserVideoPreset {
  id: string;
  name: string;
  createdAt: string;
  effects: StoredVideoFxValues;
}

const DEFAULT_AUDIO_FX_KEY = 'voiceforge_default_audio_fx_v1';
const USER_AUDIO_PRESETS_KEY = 'voiceforge_user_audio_presets_v1';
const DEFAULT_VIDEO_FX_KEY = 'voiceforge_default_video_fx_v1';
const USER_VIDEO_PRESETS_KEY = 'voiceforge_user_video_presets_v1';
const DEFAULT_MUSIC_TRACK_ID_KEY = 'voiceforge_default_music_track_id_v1';

const VALID_FX_PRESET_IDS: ReadonlySet<FxPresetId> = new Set([
  'natural_clean',
  'anime_crisp',
  'trailer_sub_bass',
  'radio_broadcast',
  'robot_synth',
  'soft_whisper',
]);

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeStorageKey(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function sanitizeAudioFx(raw: Partial<FxChainSettings> | null | undefined): FxChainSettings {
  const base = createNeutralFxChainSettings(100);
  if (!raw || typeof raw !== 'object') return base;
  const presetId =
    typeof raw.presetId === 'string' && VALID_FX_PRESET_IDS.has(raw.presetId as FxPresetId)
      ? (raw.presetId as FxPresetId)
      : base.presetId;
  return {
    presetId,
    pitchSemitones: clampNum(raw.pitchSemitones, -12, 12, base.pitchSemitones),
    paceRate: clampNum(raw.paceRate, 0.5, 2.0, base.paceRate),
    formantTilt: clampNum(raw.formantTilt, -10, 10, base.formantTilt),
    wetDryMix: clampNum(raw.wetDryMix, 0, 100, base.wetDryMix),
    roboticModHz: clampNum(raw.roboticModHz, 0, 90, base.roboticModHz ?? 0),
    eqClarityDb: clampNum(raw.eqClarityDb, -6, 12, base.eqClarityDb),
    eqBassDb: clampNum(raw.eqBassDb, -6, 12, base.eqBassDb),
    noiseGateThresholdDb: clampNum(raw.noiseGateThresholdDb, -60, -20, base.noiseGateThresholdDb),
    compressorAmount: clampNum(raw.compressorAmount, 0, 100, base.compressorAmount),
    reverbMix: clampNum(raw.reverbMix, 0, 100, base.reverbMix),
    voiceVolume: clampNum(raw.voiceVolume, 0, 150, base.voiceVolume),
    backgroundVolume: clampNum(raw.backgroundVolume, 0, 100, base.backgroundVolume),
    deEsserAmount: clampNum(raw.deEsserAmount, 0, 100, base.deEsserAmount ?? 0),
    fadeInSec: clampNum(raw.fadeInSec, 0, 2, base.fadeInSec ?? 0),
    fadeOutSec: clampNum(raw.fadeOutSec, 0, 2, base.fadeOutSec ?? 0),
  };
}

export function sanitizeVideoFx(raw: Partial<StoredVideoFxValues> | null | undefined): StoredVideoFxValues {
  const defaults: StoredVideoFxValues = {
    colorEnabled: true,
    contrast: 105,
    saturation: 115,
    brightness: 100,
    warmth: 8,
    tealOrange: false,
    glowEnabled: false,
    glowIntensity: 35,
    glowRadius: 18,
    shakeEnabled: false,
    shakeIntensity: 10,
    shakeFrequency: 8,
    vignette: 20,
    blur: 0,
    sharpness: 15,
    chromaticFlash: false,
  };
  if (!raw || typeof raw !== 'object') return defaults;
  return {
    colorEnabled: typeof raw.colorEnabled === 'boolean' ? raw.colorEnabled : defaults.colorEnabled,
    contrast: clampNum(raw.contrast, 50, 180, defaults.contrast),
    saturation: clampNum(raw.saturation, 0, 200, defaults.saturation),
    brightness: clampNum(raw.brightness, 60, 140, defaults.brightness),
    warmth: clampNum(raw.warmth, -50, 50, defaults.warmth),
    tealOrange: typeof raw.tealOrange === 'boolean' ? raw.tealOrange : defaults.tealOrange,
    glowEnabled: typeof raw.glowEnabled === 'boolean' ? raw.glowEnabled : defaults.glowEnabled,
    glowIntensity: clampNum(raw.glowIntensity, 0, 100, defaults.glowIntensity),
    glowRadius: clampNum(raw.glowRadius, 2, 40, defaults.glowRadius),
    shakeEnabled: typeof raw.shakeEnabled === 'boolean' ? raw.shakeEnabled : defaults.shakeEnabled,
    shakeIntensity: clampNum(raw.shakeIntensity, 0, 40, defaults.shakeIntensity),
    shakeFrequency: clampNum(raw.shakeFrequency, 1, 20, defaults.shakeFrequency),
    vignette: clampNum(raw.vignette, 0, 100, defaults.vignette),
    blur: clampNum(raw.blur, 0, 15, defaults.blur),
    sharpness: clampNum(raw.sharpness, 0, 100, defaults.sharpness),
    chromaticFlash: typeof raw.chromaticFlash === 'boolean' ? raw.chromaticFlash : defaults.chromaticFlash,
  };
}

// --- Generic Preset List Helpers ---
function extractImportList(jsonText: string): unknown[] {
  const parsed = JSON.parse(jsonText) as unknown;
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const p = parsed as {presets?: unknown[]};
    return Array.isArray(p.presets) ? p.presets : [parsed];
  }
  return [];
}

function savePresetEntry<T extends {id: string}>(key: string, existing: T[], entry: T): T[] {
  const next = [entry, ...existing].slice(0, 40);
  writeJsonStorage(key, next);
  return next;
}

function deletePresetEntry<T extends {id: string}>(key: string, existing: T[], id: string): T[] {
  const next = existing.filter((p) => p.id !== id);
  writeJsonStorage(key, next);
  return next;
}

// --- Default Audio FX ---
export const loadDefaultAudioFx = (): FxChainSettings | null => {
  const stored = readJsonStorage<Partial<FxChainSettings> | null>(DEFAULT_AUDIO_FX_KEY, null);
  return stored ? sanitizeAudioFx(stored) : null;
};
export const saveDefaultAudioFx = (fx: FxChainSettings): boolean =>
  writeJsonStorage(DEFAULT_AUDIO_FX_KEY, sanitizeAudioFx(fx));
export const clearDefaultAudioFx = (): void => removeStorageKey(DEFAULT_AUDIO_FX_KEY);

// --- Personal Audio FX Preset Library ---
export function loadUserAudioPresets(): UserAudioPreset[] {
  const rows = readJsonStorage<unknown[]>(USER_AUDIO_PRESETS_KEY, []);
  return Array.isArray(rows)
    ? rows
        .filter((r): r is Partial<UserAudioPreset> => Boolean(r && typeof r === 'object'))
        .map((r, i) => ({
          id: typeof r.id === 'string' && r.id.trim() ? r.id : `ap-${Date.now()}-${i}`,
          name: (typeof r.name === 'string' ? r.name.trim() : '') || `Custom Voice ${i + 1}`,
          createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
          fx: sanitizeAudioFx(r.fx),
        }))
    : [];
}

export function saveUserAudioPreset(name: string, fx: FxChainSettings): UserAudioPreset[] {
  const existing = loadUserAudioPresets();
  return savePresetEntry(USER_AUDIO_PRESETS_KEY, existing, {
    id: `audio-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: (name || '').trim().slice(0, 48) || `My Audio FX ${existing.length + 1}`,
    createdAt: new Date().toISOString(),
    fx: sanitizeAudioFx(fx),
  });
}

export const deleteUserAudioPreset = (id: string): UserAudioPreset[] =>
  deletePresetEntry(USER_AUDIO_PRESETS_KEY, loadUserAudioPresets(), id);

export function parseImportedAudioPresets(jsonText: string): UserAudioPreset[] {
  const valid = extractImportList(jsonText)
    .filter((item): item is Partial<UserAudioPreset> & {fx?: Partial<FxChainSettings>} =>
      Boolean(item && typeof item === 'object' && ('fx' in item || 'pitchSemitones' in item)),
    )
    .map((item, idx) => ({
      id: `imported-audio-${Date.now()}-${idx}`,
      name: (typeof item.name === 'string' ? item.name.trim().slice(0, 48) : '') || `Imported Voice ${idx + 1}`,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      fx: sanitizeAudioFx(item.fx || (item as unknown as Partial<FxChainSettings>)),
    }));
  if (valid.length === 0) throw new Error('No valid audio FX presets found in JSON file.');
  const merged = [...valid, ...loadUserAudioPresets()].slice(0, 50);
  writeJsonStorage(USER_AUDIO_PRESETS_KEY, merged);
  return merged;
}

// --- Default Video FX ---
export const loadDefaultVideoFx = (): StoredVideoFxValues | null => {
  const stored = readJsonStorage<Partial<StoredVideoFxValues> | null>(DEFAULT_VIDEO_FX_KEY, null);
  return stored ? sanitizeVideoFx(stored) : null;
};
export const saveDefaultVideoFx = (effects: StoredVideoFxValues): boolean =>
  writeJsonStorage(DEFAULT_VIDEO_FX_KEY, sanitizeVideoFx(effects));
export const clearDefaultVideoFx = (): void => removeStorageKey(DEFAULT_VIDEO_FX_KEY);

// --- Personal Video FX Preset Library ---
export function loadUserVideoPresets(): UserVideoPreset[] {
  const rows = readJsonStorage<unknown[]>(USER_VIDEO_PRESETS_KEY, []);
  return Array.isArray(rows)
    ? rows
        .filter((r): r is Partial<UserVideoPreset> => Boolean(r && typeof r === 'object'))
        .map((r, i) => ({
          id: typeof r.id === 'string' && r.id.trim() ? r.id : `vp-${Date.now()}-${i}`,
          name: (typeof r.name === 'string' ? r.name.trim() : '') || `Custom Look ${i + 1}`,
          createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
          effects: sanitizeVideoFx(r.effects),
        }))
    : [];
}

export function saveUserVideoPreset(name: string, effects: StoredVideoFxValues): UserVideoPreset[] {
  const existing = loadUserVideoPresets();
  return savePresetEntry(USER_VIDEO_PRESETS_KEY, existing, {
    id: `video-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: (name || '').trim().slice(0, 48) || `My Video FX ${existing.length + 1}`,
    createdAt: new Date().toISOString(),
    effects: sanitizeVideoFx(effects),
  });
}

export const deleteUserVideoPreset = (id: string): UserVideoPreset[] =>
  deletePresetEntry(USER_VIDEO_PRESETS_KEY, loadUserVideoPresets(), id);

export function parseImportedVideoPresets(jsonText: string): UserVideoPreset[] {
  const valid = extractImportList(jsonText)
    .filter((item): item is Partial<UserVideoPreset> & {effects?: Partial<StoredVideoFxValues>} =>
      Boolean(item && typeof item === 'object' && ('effects' in item || 'contrast' in item)),
    )
    .map((item, idx) => ({
      id: `imported-video-${Date.now()}-${idx}`,
      name: (typeof item.name === 'string' ? item.name.trim().slice(0, 48) : '') || `Imported Video FX ${idx + 1}`,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      effects: sanitizeVideoFx(item.effects || (item as unknown as Partial<StoredVideoFxValues>)),
    }));
  if (valid.length === 0) throw new Error('No valid video FX presets found in JSON file.');
  const merged = [...valid, ...loadUserVideoPresets()].slice(0, 50);
  writeJsonStorage(USER_VIDEO_PRESETS_KEY, merged);
  return merged;
}

export function downloadPresetJsonFile(filename: string, payload: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'}));
  const a = Object.assign(document.createElement('a'), {
    href: url,
    download: filename.endsWith('.json') ? filename : `${filename}.json`,
  });
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export const loadDefaultMusicTrackId = (): string | null => {
  try {
    const val = typeof window !== 'undefined' ? window.localStorage?.getItem(DEFAULT_MUSIC_TRACK_ID_KEY) : null;
    return val?.trim() || null;
  } catch {
    return null;
  }
};

export const saveDefaultMusicTrackId = (trackId: string | null): void => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (trackId?.trim()) window.localStorage.setItem(DEFAULT_MUSIC_TRACK_ID_KEY, trackId.trim());
    else window.localStorage.removeItem(DEFAULT_MUSIC_TRACK_ID_KEY);
  } catch {
    // ignore storage errors
  }
};
