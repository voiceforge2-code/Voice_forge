import type {ProgressEntry} from '../data/voiceCatalog';
import {
  AI_PROVIDER_ORDER,
  getProviderMeta,
  normalizeBaseUrl,
  validateProviderApiKey,
  type AiProviderId,
} from '../config/aiProviders';
import {tKey} from './i18n';

export interface StoredByokConfig {
  apiKey: string;
  updatedAt: string | null;
}

export type AiProviderVerificationStatus = 'none' | 'verified' | 'saved_locally' | 'unverified';

export interface AiProviderSlotConfig {
  apiKey: string;
  modelId: string;
  baseUrl: string;
  updatedAt: string | null;
  verificationStatus?: AiProviderVerificationStatus;
  verificationMessage?: string;
}

export interface StoredAiStudioConfig {
  activeProvider: AiProviderId;
  providers: Record<AiProviderId, AiProviderSlotConfig>;
}

export interface StoredRecordingEntry {
  id: string;
  title: string;
  createdAt: string;
  timestamp: number;
  dateKey: string;
  durationSec: number;
  avgPitchHz: number;
  pitchStability: number;
  peakDb: number;
  mimeType: string;
  audioBlob?: Blob;
  audioBase64?: string;
}

export interface IdbWriteResult {
  ok: boolean;
  quotaExceeded?: boolean;
  error?: string;
}

export interface IdbLoadResult {
  recordings: StoredRecordingEntry[];
  migratedCount: number;
  error?: string;
}

const BYOK_STORAGE_KEY = 'voiceforge_byok_key_v1';
const AI_PROVIDERS_STORAGE_KEY = 'voiceforge_ai_providers_v1';
const LEGACY_API_STORAGE_KEY = 'voiceforge_api_config_v1';
const PROGRESS_STORAGE_KEY = 'voiceforge_progress_v1';
const LEGACY_RECORDINGS_STORAGE_KEY = 'voiceforge_recordings_v1';
const FAVORITES_STORAGE_KEY = 'voiceforge_favorites_v1';
const BONUS_XP_STORAGE_KEY = 'voiceforge_bonus_xp_v1';
const UI_LANG_STORAGE_KEY = 'voiceforge_ui_lang_v1';
const DUB_LANG_STORAGE_KEY = 'voiceforge_dub_lang_v1';
const ACTIVE_TAKE_STORAGE_KEY = 'voiceforge_active_take_v1';
const WORKSPACE_MODE_STORAGE_KEY = 'voiceforge_workspace_mode_v1';

export type WorkspaceMode = 'pro' | 'practice';

export const loadWorkspaceMode = (): WorkspaceMode | null => {
  const val = readLs(WORKSPACE_MODE_STORAGE_KEY);
  return val === 'pro' || val === 'practice' ? val : null;
};

export const saveWorkspaceMode = (mode: WorkspaceMode): void => {
  writeLs(WORKSPACE_MODE_STORAGE_KEY, mode);
};

const ONBOARDING_OPENS_KEY = 'voiceforge_onboarding_opens_v1';
const ONBOARDING_DISMISSED_KEY = 'voiceforge_onboarding_dismissed_v1';
export const MAX_ONBOARDING_OPENS = 5;

export function recordOnboardingVisit(): {visitCount: number; showGuide: boolean} {
  if (readLs(ONBOARDING_DISMISSED_KEY) === '1') {
    return {visitCount: MAX_ONBOARDING_OPENS, showGuide: false};
  }
  const prev = Number(readLs(ONBOARDING_OPENS_KEY) || '0');
  const next = Number.isFinite(prev) && prev >= 0 ? Math.min(999, Math.floor(prev) + 1) : 1;
  writeLs(ONBOARDING_OPENS_KEY, String(next));
  return {visitCount: next, showGuide: next <= MAX_ONBOARDING_OPENS};
}

export function dismissOnboardingGuidePermanently(): void {
  writeLs(ONBOARDING_DISMISSED_KEY, '1');
}

export const IDB_NAME = 'voiceforge_idb';
const LEGACY_IDB_NAME = 'voiceforge_db_v1';
const IDB_VERSION = 1;
const IDB_RECORDINGS_STORE = 'recordings';
const IDB_STEMS_STORE = 'stems';
const IDB_PROJECTS_STORE = 'projects';

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const dom = err as {name?: string; code?: number; message?: string};
  return (
    dom.name === 'QuotaExceededError' ||
    dom.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    dom.code === 22 ||
    dom.code === 1014 ||
    (typeof dom.message === 'string' && dom.message.toLowerCase().includes('quota'))
  );
}

function openVoiceForgeIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_RECORDINGS_STORE)) {
          db.createObjectStore(IDB_RECORDINGS_STORE, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(IDB_STEMS_STORE)) {
          db.createObjectStore(IDB_STEMS_STORE, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(IDB_PROJECTS_STORE)) {
          db.createObjectStore(IDB_PROJECTS_STORE, {keyPath: 'id'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readLegacyIdbDbRecordings(): Promise<StoredRecordingEntry[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return [];
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(LEGACY_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        // Do not accidentally create permanent data in legacy db
        req.transaction?.abort();
      };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_RECORDINGS_STORE)) {
          db.close();
          resolve([]);
          return;
        }
        const tx = db.transaction(IDB_RECORDINGS_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_RECORDINGS_STORE).getAll();
        getReq.onsuccess = () => {
          const rows = Array.isArray(getReq.result)
            ? (getReq.result as StoredRecordingEntry[])
            : [];
          db.close();
          resolve(rows);
        };
        getReq.onerror = () => {
          db.close();
          resolve([]);
        };
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function readLegacyLocalStorageRecordings(): StoredRecordingEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(LEGACY_RECORDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadStoredRecordingsFromIdb(): Promise<IdbLoadResult> {
  const legacyLs = readLegacyLocalStorageRecordings();
  const db = await openVoiceForgeIdb();
  const uiLanguage = loadUiLanguagePreference();
  if (!db) {
    return {
      recordings: legacyLs,
      migratedCount: 0,
      error:
        typeof window !== 'undefined' && !window.indexedDB
          ? tKey(uiLanguage, 'errors.idbUnavailableMemory')
          : undefined,
    };
  }

  try {
    const existing = await new Promise<StoredRecordingEntry[]>((resolve, reject) => {
      const tx = db.transaction(IDB_RECORDINGS_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_RECORDINGS_STORE).getAll();
      getReq.onsuccess = () => {
        const rows = Array.isArray(getReq.result) ? (getReq.result as StoredRecordingEntry[]) : [];
        rows.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        resolve(rows);
      };
      getReq.onerror = () => reject(getReq.error || new Error(tKey(uiLanguage, 'errors.idbReadFailed')));
    });

    const legacyIdb = existing.length === 0 ? await readLegacyIdbDbRecordings() : [];
    const candidates = [...legacyIdb, ...legacyLs];
    const existingIds = new Set(existing.map((r) => r.id));
    const toMigrate = candidates.filter((r) => r && r.id && !existingIds.has(r.id));

    if (toMigrate.length > 0) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_RECORDINGS_STORE, 'readwrite');
        const store = tx.objectStore(IDB_RECORDINGS_STORE);
        toMigrate.forEach((item) => store.put(item));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error(tKey(uiLanguage, 'errors.idbMigrateFailed')));
      });
    }

    // Remove any legacy binary blobs from localStorage strictly
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LEGACY_RECORDINGS_STORAGE_KEY);
    }

    const merged = [...toMigrate, ...existing].sort(
      (a, b) => (b.timestamp || 0) - (a.timestamp || 0),
    );
    return {recordings: merged, migratedCount: toMigrate.length};
  } catch (err) {
    return {
      recordings: [],
      migratedCount: 0,
      error: err instanceof Error ? err.message : tKey(uiLanguage, 'errors.idbLoadFailed'),
    };
  } finally {
    db.close();
  }
}

async function runIdbWrite(
  stores: string | string[],
  unavailableMsg: string,
  quotaMsg: string,
  failMsg: string,
  action: (tx: IDBTransaction) => void,
): Promise<IdbWriteResult> {
  const db = await openVoiceForgeIdb();
  if (!db) return {ok: false, error: unavailableMsg};
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite');
      action(tx);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error(failMsg));
      tx.onabort = () => reject(tx.error || new Error(failMsg));
    });
    return {ok: true};
  } catch (err) {
    if (isQuotaError(err)) {
      return {ok: false, quotaExceeded: true, error: quotaMsg};
    }
    return {ok: false, error: err instanceof Error ? err.message : failMsg};
  } finally {
    db.close();
  }
}

async function clearOrDeleteIdb(
  stores: string | string[],
  action: (tx: IDBTransaction) => void,
): Promise<void> {
  const db = await openVoiceForgeIdb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(stores, 'readwrite');
      action(tx);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function saveStoredRecordingItemToIdb(
  entry: StoredRecordingEntry,
): Promise<IdbWriteResult> {
  const uiLanguage = loadUiLanguagePreference();
  const cleanEntry: StoredRecordingEntry = entry.audioBlob
    ? {...entry, audioBase64: undefined}
    : entry;
  return runIdbWrite(
    IDB_RECORDINGS_STORE,
    tKey(uiLanguage, 'errors.idbSaveUnavailable'),
    tKey(uiLanguage, 'errors.idbQuotaSave'),
    tKey(uiLanguage, 'errors.idbSaveFailed'),
    (tx) => tx.objectStore(IDB_RECORDINGS_STORE).put(cleanEntry),
  );
}

export async function saveStoredRecordingsToIdb(
  recordings: StoredRecordingEntry[],
): Promise<IdbWriteResult> {
  const uiLanguage = loadUiLanguagePreference();
  return runIdbWrite(
    IDB_RECORDINGS_STORE,
    tKey(uiLanguage, 'errors.idbUpdateUnavailable'),
    tKey(uiLanguage, 'errors.idbQuotaUpdate'),
    tKey(uiLanguage, 'errors.idbUpdateFailed'),
    (tx) => {
      const store = tx.objectStore(IDB_RECORDINGS_STORE);
      store.clear();
      recordings.forEach((rec) => {
        store.put(rec.audioBlob ? {...rec, audioBase64: undefined} : rec);
      });
    },
  );
}

export async function updateStoredRecordingAudioInIdb(
  id: string,
  durationSec: number,
  audioBlob: Blob,
  mimeType: string,
): Promise<IdbWriteResult> {
  const uiLanguage = loadUiLanguagePreference();
  return runIdbWrite(
    IDB_RECORDINGS_STORE,
    tKey(uiLanguage, 'errors.idbAudioEditUnavailable'),
    tKey(uiLanguage, 'errors.idbQuotaAudioEdit'),
    tKey(uiLanguage, 'errors.idbAudioEditFailed'),
    (tx) => {
      const store = tx.objectStore(IDB_RECORDINGS_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredRecordingEntry | undefined;
        if (rec) {
          store.put({...rec, durationSec, audioBlob, audioBase64: undefined, mimeType});
        }
      };
    },
  );
}

export function deleteStoredRecordingFromIdb(id: string): Promise<void> {
  return clearOrDeleteIdb(IDB_RECORDINGS_STORE, (tx) =>
    tx.objectStore(IDB_RECORDINGS_STORE).delete(id),
  );
}

export function clearStoredRecordingsFromIdb(): Promise<void> {
  return clearOrDeleteIdb([IDB_RECORDINGS_STORE, IDB_STEMS_STORE, IDB_PROJECTS_STORE], (tx) => {
    tx.objectStore(IDB_RECORDINGS_STORE).clear();
    tx.objectStore(IDB_STEMS_STORE).clear();
    tx.objectStore(IDB_PROJECTS_STORE).clear();
  });
}

export async function getIdbStorageEstimate(): Promise<{usageMb: number; quotaMb: number} | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    const usageMb = Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10;
    const quotaMb = Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10;
    return {usageMb, quotaMb};
  } catch {
    return null;
  }
}

export const MAX_IDB_SOURCE_VIDEO_BYTES = 60 * 1024 * 1024;
export const MAX_IDB_EXPORT_VIDEO_BYTES = 45 * 1024 * 1024;

export interface StoredVideoProject {
  id: string;
  title: string;
  videoFileName: string;
  updatedAt: string;
  durationSec?: number;
  videoBlob?: Blob;
  videoMimeType?: string;
  remoteVideoUrl?: string;
  exportedVideoBlob?: Blob;
  exportedMimeType?: string;
  exportedAt?: string;
  segments: Array<{
    id: string;
    name: string;
    startSec: number;
    endSec: number;
    transitionType:
      | 'crossfade'
      | 'slide'
      | 'slide_right'
      | 'slide_up'
      | 'zoom'
      | 'zoom_out'
      | 'flash'
      | 'black_dip'
      | 'blur_in'
      | 'spin'
      | 'wipe_left'
      | 'glitch'
      | 'none';
    secondaryTransitionType?:
      | 'crossfade'
      | 'slide'
      | 'slide_right'
      | 'slide_up'
      | 'zoom'
      | 'zoom_out'
      | 'flash'
      | 'black_dip'
      | 'blur_in'
      | 'spin'
      | 'wipe_left'
      | 'glitch'
      | 'none';
    transitionDurationSec: number;
    speed: number;
  }>;
  effects: {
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
  };
  audioMix: {
    dubbedVoiceVolume: number;
    originalVocalsVolume: number;
    backgroundMusicVolume: number;
    syncOffsetMs: number;
    voiceTakeId?: string;
  };
  captions: Array<{
    id: string;
    startSec: number;
    endSec: number;
    text: string;
  }>;
  burnSubtitles: boolean;
}

export function saveVideoProjectToIdb(project: StoredVideoProject): Promise<IdbWriteResult> {
  const uiLanguage = loadUiLanguagePreference();
  return runIdbWrite(
    IDB_PROJECTS_STORE,
    tKey(uiLanguage, 'errors.idbProjectUnavailable'),
    tKey(uiLanguage, 'errors.idbProjectQuota'),
    tKey(uiLanguage, 'errors.idbProjectFailed'),
    (tx) => tx.objectStore(IDB_PROJECTS_STORE).put(project),
  );
}

export async function loadVideoProjectsFromIdb(): Promise<StoredVideoProject[]> {
  const db = await openVoiceForgeIdb();
  if (!db) return [];
  try {
    return await new Promise<StoredVideoProject[]>((resolve) => {
      try {
        const req = db.transaction(IDB_PROJECTS_STORE, 'readonly').objectStore(IDB_PROJECTS_STORE).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as StoredVideoProject[]) : [];
          rows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
          resolve(rows);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  } finally {
    db.close();
  }
}

export function deleteVideoProjectFromIdb(id: string): Promise<void> {
  return clearOrDeleteIdb(IDB_PROJECTS_STORE, (tx) =>
    tx.objectStore(IDB_PROJECTS_STORE).delete(id),
  );
}

// Lightweight localStorage preferences ONLY (never binary media)
export function loadUiLanguagePreference(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'English';
  try {
    const val = window.localStorage.getItem(UI_LANG_STORAGE_KEY);
    return val && val.trim() ? val.trim() : 'English';
  } catch {
    return 'English';
  }
}

export function saveUiLanguagePreference(language: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UI_LANG_STORAGE_KEY, language.trim() || 'English');
  } catch {
    // ignore small pref write error
  }
}

export function loadDubLanguagePreference(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'English';
  try {
    const val = window.localStorage.getItem(DUB_LANG_STORAGE_KEY);
    return val && val.trim() ? val.trim() : loadUiLanguagePreference();
  } catch {
    return 'English';
  }
}

export function saveDubLanguagePreference(language: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(DUB_LANG_STORAGE_KEY, language.trim() || 'English');
  } catch {
    // ignore small pref write error
  }
}

export function loadActiveTakeId(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const val = window.localStorage.getItem(ACTIVE_TAKE_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveActiveTakeId(takeId: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const cleaned = typeof takeId === 'string' ? takeId.trim() : '';
    if (cleaned) {
      window.localStorage.setItem(ACTIVE_TAKE_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(ACTIVE_TAKE_STORAGE_KEY);
    }
  } catch {
    // ignore small pref write error
  }
}

export function resolveNextActiveTakeId(
  recordings: Array<{id: string}>,
  currentId: string | null,
): string | null {
  if (!recordings || recordings.length === 0) return null;
  if (currentId && recordings.some((r) => r.id === currentId)) {
    return currentId;
  }
  return recordings[0]?.id ?? null;
}

export function getStoredByokConfig(): StoredByokConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {apiKey: '', updatedAt: null};
  }
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredByokConfig>;
      const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
      return {
        apiKey,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      };
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_API_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as {mode?: string; customKey?: string};
      window.localStorage.removeItem(LEGACY_API_STORAGE_KEY);
      if (legacy.mode === 'custom' && typeof legacy.customKey === 'string' && legacy.customKey.trim()) {
        const migrated: StoredByokConfig = {
          apiKey: legacy.customKey.trim(),
          updatedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    return {apiKey: '', updatedAt: null};
  } catch {
    return {apiKey: '', updatedAt: null};
  }
}

function buildEmptyProviderSlots(): Record<AiProviderId, AiProviderSlotConfig> {
  return Object.fromEntries(
    AI_PROVIDER_ORDER.map((id) => {
      const meta = getProviderMeta(id);
      return [
        id,
        {
          apiKey: '',
          modelId: meta.defaultModelId,
          baseUrl: meta.defaultBaseUrl,
          updatedAt: null,
          verificationStatus: 'none' as AiProviderVerificationStatus,
          verificationMessage: '',
        },
      ];
    }),
  ) as Record<AiProviderId, AiProviderSlotConfig>;
}

function isValidProviderId(val: unknown): val is AiProviderId {
  return typeof val === 'string' && AI_PROVIDER_ORDER.includes(val as AiProviderId);
}

function sanitizeVerificationStatus(
  val: unknown,
  hasKey: boolean,
): AiProviderVerificationStatus {
  if (val === 'verified' || val === 'saved_locally' || val === 'unverified' || val === 'none') {
    return val;
  }
  return hasKey ? 'saved_locally' : 'none';
}

const readLs = (key: string): string | null => {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};
const writeLs = (key: string, val: string): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(key, val);
  } catch {
    // ignore storage write error
  }
};
const removeLs = (...keys: string[]): void => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      keys.forEach((k) => window.localStorage.removeItem(k));
    }
  } catch {
    // ignore storage remove error
  }
};
const readJsonLs = <T,>(key: string, fallback: T): T => {
  try {
    const raw = readLs(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

function persistAiStudioConfig(config: StoredAiStudioConfig): void {
  writeLs(AI_PROVIDERS_STORAGE_KEY, JSON.stringify(config));
}

export function getStoredAiStudioConfig(): StoredAiStudioConfig {
  const defaults = buildEmptyProviderSlots();
  const legacyGemini = getStoredByokConfig();
  if (legacyGemini.apiKey) {
    defaults.gemini.apiKey = legacyGemini.apiKey;
    defaults.gemini.updatedAt = legacyGemini.updatedAt;
    defaults.gemini.verificationStatus = 'saved_locally';
  }

  if (typeof window === 'undefined' || !window.localStorage) {
    return {activeProvider: 'gemini', providers: defaults};
  }

  try {
    const raw = window.localStorage.getItem(AI_PROVIDERS_STORAGE_KEY);
    if (!raw) {
      return {activeProvider: 'gemini', providers: defaults};
    }
    const parsed = JSON.parse(raw) as Partial<StoredAiStudioConfig>;
    const providers = buildEmptyProviderSlots();

    for (const id of AI_PROVIDER_ORDER) {
      const meta = getProviderMeta(id);
      const slot = parsed.providers?.[id];
      const apiKey = typeof slot?.apiKey === 'string' ? slot.apiKey.trim() : '';
      const modelId =
        typeof slot?.modelId === 'string' && slot.modelId.trim()
          ? slot.modelId.trim()
          : meta.defaultModelId;
      const baseUrl =
        typeof slot?.baseUrl === 'string' && slot.baseUrl.trim()
          ? normalizeBaseUrl(slot.baseUrl, meta.defaultBaseUrl)
          : meta.defaultBaseUrl;
      providers[id] = {
        apiKey,
        modelId,
        baseUrl,
        updatedAt: typeof slot?.updatedAt === 'string' ? slot.updatedAt : null,
        verificationStatus: sanitizeVerificationStatus(slot?.verificationStatus, Boolean(apiKey)),
        verificationMessage:
          typeof slot?.verificationMessage === 'string' ? slot.verificationMessage.trim() : '',
      };
    }

    if (!providers.gemini.apiKey && legacyGemini.apiKey) {
      providers.gemini.apiKey = legacyGemini.apiKey;
      providers.gemini.updatedAt = legacyGemini.updatedAt;
      if (providers.gemini.verificationStatus === 'none') {
        providers.gemini.verificationStatus = 'saved_locally';
      }
    }

    if (isValidProviderId(parsed.activeProvider)) {
      return {activeProvider: parsed.activeProvider, providers};
    }

    const firstConfigured = AI_PROVIDER_ORDER.find((id) => Boolean(providers[id].apiKey));
    return {activeProvider: firstConfigured || 'gemini', providers};
  } catch {
    return {activeProvider: 'gemini', providers: defaults};
  }
}

export function getAiProviderSlot(provider: AiProviderId): AiProviderSlotConfig {
  return getStoredAiStudioConfig().providers[provider];
}

export function getActiveAiProviderSlot(): {
  provider: AiProviderId;
  config: AiProviderSlotConfig;
} {
  const full = getStoredAiStudioConfig();
  const activeSlot = full.providers[full.activeProvider];
  if (activeSlot?.apiKey?.trim()) {
    return {
      provider: full.activeProvider,
      config: activeSlot,
    };
  }
  const configuredFallback = AI_PROVIDER_ORDER.find((id) => Boolean(full.providers[id]?.apiKey?.trim()));
  if (configuredFallback) {
    return {
      provider: configuredFallback,
      config: full.providers[configuredFallback],
    };
  }
  return {
    provider: full.activeProvider,
    config: activeSlot,
  };
}

export function hasAnyAiProviderConfigured(): boolean {
  const full = getStoredAiStudioConfig();
  return AI_PROVIDER_ORDER.some((id) => Boolean(full.providers[id]?.apiKey?.trim()));
}

export function saveAiProviderSlot(
  provider: AiProviderId,
  input: {
    apiKey: string;
    modelId?: string;
    baseUrl?: string;
    makeActive?: boolean;
    verificationStatus?: AiProviderVerificationStatus;
    verificationMessage?: string;
  },
): StoredAiStudioConfig {
  const current = getStoredAiStudioConfig();
  const meta = getProviderMeta(provider);
  const cleanedKey = (input.apiKey || '').trim();
  const cleanedModel =
    (input.modelId || '').trim() || current.providers[provider]?.modelId || meta.defaultModelId;
  const cleanedBaseUrl =
    provider === 'custom'
      ? normalizeBaseUrl(input.baseUrl, current.providers[provider]?.baseUrl || '')
      : normalizeBaseUrl(
          input.baseUrl,
          current.providers[provider]?.baseUrl || meta.defaultBaseUrl,
        ) || meta.defaultBaseUrl;
  const status: AiProviderVerificationStatus =
    input.verificationStatus || (cleanedKey ? 'saved_locally' : 'none');

  const updated: StoredAiStudioConfig = {
    activeProvider: input.makeActive === false ? current.activeProvider : provider,
    providers: {
      ...current.providers,
      [provider]: {
        apiKey: cleanedKey,
        modelId: cleanedModel,
        baseUrl: cleanedBaseUrl,
        updatedAt: cleanedKey ? new Date().toISOString() : null,
        verificationStatus: status,
        verificationMessage: typeof input.verificationMessage === 'string' ? input.verificationMessage : '',
      },
    },
  };

  persistAiStudioConfig(updated);

  if (provider === 'gemini') {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (cleanedKey) {
        window.localStorage.setItem(
          BYOK_STORAGE_KEY,
          JSON.stringify({apiKey: cleanedKey, updatedAt: updated.providers.gemini.updatedAt}),
        );
      } else {
        window.localStorage.removeItem(BYOK_STORAGE_KEY);
      }
      window.localStorage.removeItem(LEGACY_API_STORAGE_KEY);
    }
  }

  return updated;
}

export function updateAiProviderPreferences(
  provider: AiProviderId,
  input: {
    modelId?: string;
    baseUrl?: string;
    verificationStatus?: AiProviderVerificationStatus;
    verificationMessage?: string;
  },
): StoredAiStudioConfig {
  const current = getStoredAiStudioConfig();
  const existing = current.providers[provider];
  const meta = getProviderMeta(provider);
  const nextModel =
    typeof input.modelId === 'string'
      ? input.modelId.trim() || meta.defaultModelId
      : existing?.modelId || meta.defaultModelId;
  const nextBaseUrl =
    typeof input.baseUrl === 'string'
      ? provider === 'custom'
        ? normalizeBaseUrl(input.baseUrl, '')
        : normalizeBaseUrl(input.baseUrl, meta.defaultBaseUrl)
      : existing?.baseUrl || meta.defaultBaseUrl;

  const updated: StoredAiStudioConfig = {
    ...current,
    providers: {
      ...current.providers,
      [provider]: {
        ...existing,
        modelId: nextModel,
        baseUrl: nextBaseUrl,
        verificationStatus: input.verificationStatus ?? existing?.verificationStatus ?? 'none',
        verificationMessage:
          input.verificationMessage !== undefined
            ? input.verificationMessage
            : existing?.verificationMessage || '',
      },
    },
  };
  persistAiStudioConfig(updated);
  return updated;
}

export function setActiveAiProvider(provider: AiProviderId): StoredAiStudioConfig {
  const current = getStoredAiStudioConfig();
  const updated: StoredAiStudioConfig = {
    ...current,
    activeProvider: provider,
  };
  persistAiStudioConfig(updated);
  return updated;
}

export function clearAiProviderSlot(provider: AiProviderId): StoredAiStudioConfig {
  const current = getStoredAiStudioConfig();
  const meta = getProviderMeta(provider);
  const nextProviders: Record<AiProviderId, AiProviderSlotConfig> = {
    ...current.providers,
    [provider]: {
      apiKey: '',
      modelId: current.providers[provider]?.modelId || meta.defaultModelId,
      baseUrl: current.providers[provider]?.baseUrl || meta.defaultBaseUrl,
      updatedAt: null,
      verificationStatus: 'none',
      verificationMessage: '',
    },
  };

  let nextActive = current.activeProvider;
  if (nextActive === provider) {
    const fallbackConfigured = AI_PROVIDER_ORDER.find(
      (id) => id !== provider && Boolean(nextProviders[id].apiKey),
    );
    nextActive = fallbackConfigured || provider;
  }

  const updated: StoredAiStudioConfig = {
    activeProvider: nextActive,
    providers: nextProviders,
  };
  persistAiStudioConfig(updated);

  if (provider === 'gemini' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_API_STORAGE_KEY);
  }

  return updated;
}

export function validateProviderConfigInput(
  provider: AiProviderId,
  apiKey: string,
  modelId?: string,
  baseUrl?: string,
  uiLanguage = 'English',
): {valid: boolean; reason?: string} {
  const keyResult = validateProviderApiKey(provider, apiKey, baseUrl, uiLanguage);
  if (!keyResult.valid) return keyResult;
  if (typeof modelId === 'string' && modelId.trim().length > 140) {
    return {valid: false, reason: tKey(uiLanguage, 'settings.providers.validation.modelIdTooLong')};
  }
  return {valid: true};
}

export function getStoredByokKey(): string {
  return getStoredByokConfig().apiKey;
}

export function saveStoredByokKey(apiKey: string): StoredByokConfig {
  const cleaned = apiKey.trim();
  const next: StoredByokConfig = {
    apiKey: cleaned,
    updatedAt: cleaned ? new Date().toISOString() : null,
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    if (cleaned) {
      window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    }
    window.localStorage.removeItem(LEGACY_API_STORAGE_KEY);
  }
  const existingMulti = getStoredAiStudioConfig();
  persistAiStudioConfig({
    ...existingMulti,
    activeProvider: cleaned ? 'gemini' : existingMulti.activeProvider,
    providers: {
      ...existingMulti.providers,
      gemini: {
        ...existingMulti.providers.gemini,
        apiKey: cleaned,
        updatedAt: next.updatedAt,
      },
    },
  });
  return next;
}

export function clearStoredByokKey(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(BYOK_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_API_STORAGE_KEY);
  clearAiProviderSlot('gemini');
}

export function maskByokKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function validateByokKeyFormat(apiKey: string): {valid: boolean; reason?: string} {
  return validateProviderApiKey('gemini', apiKey);
}

export function resolveByokApiKey(
  explicitKey?: string,
  storedKey: string = getStoredByokKey(),
): string {
  if (typeof explicitKey === 'string' && explicitKey.trim()) {
    return explicitKey.trim();
  }
  return storedKey.trim();
}

export function toLocalDateKey(input?: Date | number): string {
  const d =
    input === undefined
      ? new Date()
      : input instanceof Date
        ? input
        : new Date(input);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

export function calculateDailyStreak(
  dateKeys: string[],
  referenceDate: Date = new Date(),
): number {
  const validSet = new Set(
    dateKeys.filter((k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)),
  );
  if (validSet.size === 0) return 0;

  const todayKey = toLocalDateKey(referenceDate);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  let cursor: string;
  if (validSet.has(todayKey)) {
    cursor = todayKey;
  } else if (validSet.has(yesterdayKey)) {
    cursor = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (validSet.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export function sanitizeProgressEntry(raw: ProgressEntry): ProgressEntry {
  const safeTs = Number.isFinite(raw.timestamp) && raw.timestamp > 0 ? raw.timestamp : Date.now();
  const safeScore = Number.isFinite(Number(raw.score))
    ? Math.round(Math.max(0, Math.min(100, Number(raw.score))))
    : 0;
  const safeWpm = Number.isFinite(Number(raw.wpm))
    ? Math.round(Math.max(30, Math.min(260, Number(raw.wpm))))
    : 120;
  const safeStability = Number.isFinite(Number(raw.pitchStability))
    ? Math.round(Math.max(0, Math.min(100, Number(raw.pitchStability))))
    : 0;

  return {
    ...raw,
    timestamp: safeTs,
    dateKey:
      typeof raw.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dateKey)
        ? raw.dateKey
        : toLocalDateKey(safeTs),
    score: safeScore,
    wpm: safeWpm,
    pitchStability: safeStability,
  };
}

export function loadProgressEntries(): ProgressEntry[] {
  const parsed = readJsonLs<unknown>(PROGRESS_STORAGE_KEY, []);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is ProgressEntry => Boolean(item && typeof item === 'object')).map(sanitizeProgressEntry)
    : [];
}

export function saveProgressEntries(entries: ProgressEntry[]): void {
  writeLs(PROGRESS_STORAGE_KEY, JSON.stringify(entries.map(sanitizeProgressEntry)));
}

export function loadFavoritePresetIds(): string[] {
  const parsed = readJsonLs<unknown>(FAVORITES_STORAGE_KEY, []);
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
}

export function saveFavoritePresetIds(ids: string[]): void {
  writeLs(FAVORITES_STORAGE_KEY, JSON.stringify(ids));
}

export function loadBonusXp(): number {
  const num = Number(readLs(BONUS_XP_STORAGE_KEY));
  return Number.isFinite(num) && num >= 0 ? Math.min(100000, Math.round(num)) : 0;
}

export function saveBonusXp(xp: number): void {
  const clamped = Number.isFinite(xp) ? Math.max(0, Math.min(100000, Math.round(xp))) : 0;
  writeLs(BONUS_XP_STORAGE_KEY, String(clamped));
}

export function clearAllUserProgress(): void {
  removeLs(PROGRESS_STORAGE_KEY, LEGACY_RECORDINGS_STORAGE_KEY, BONUS_XP_STORAGE_KEY, ACTIVE_TAKE_STORAGE_KEY);
}

export async function clearAllUserProgressAsync(): Promise<void> {
  clearAllUserProgress();
  await clearStoredRecordingsFromIdb();
}

export function getXpRankTitle(level: number, uiLanguage = 'English'): string {
  if (level >= 10) return tKey(uiLanguage, 'progress.rankSupreme', undefined, 'Supreme Director');
  if (level >= 7) return tKey(uiLanguage, 'progress.rankLead', undefined, 'Lead Voice Actor');
  if (level >= 4) return tKey(uiLanguage, 'progress.rankSpecialist', undefined, 'ADR Specialist');
  if (level >= 2) return tKey(uiLanguage, 'progress.rankContender', undefined, 'Booth Contender');
  return tKey(uiLanguage, 'progress.rankRookie', undefined, 'Studio Rookie');
}

export function computeProgressSummary(
  entries: ProgressEntry[],
  recordings: StoredRecordingEntry[] = [],
  referenceDate: Date = new Date(),
  bonusXp = 0,
): {
  streakDays: number;
  totalRecordings: number;
  avgScore: number;
  avgWpm: number;
  totalXp: number;
  xpLevel: number;
  rankTitle: string;
} {
  const safeEntries = entries.map(sanitizeProgressEntry);
  const safeBonus = Number.isFinite(bonusXp) ? Math.max(0, Math.min(100000, Math.round(bonusXp))) : 0;

  const practiceDateKeys = [
    ...safeEntries.map((e) => e.dateKey || toLocalDateKey(e.timestamp)),
    ...recordings.map((r) => r.dateKey || toLocalDateKey(r.timestamp)),
  ];

  const streakDays = calculateDailyStreak(practiceDateKeys, referenceDate);
  const totalRecordings = recordings.length > 0 ? recordings.length : safeEntries.length;

  const recordingXp = totalRecordings * 25;
  const analysisXp = safeEntries.reduce((sum, item) => sum + 50 + Math.round(item.score / 2), 0);
  const streakXp = streakDays * 15;
  const totalXp = Math.max(0, recordingXp + analysisXp + streakXp + safeBonus);
  const xpLevel = Math.floor(totalXp / 250) + 1;
  const rankTitle = getXpRankTitle(xpLevel);

  if (safeEntries.length === 0) {
    return {
      streakDays,
      totalRecordings,
      avgScore: 0,
      avgWpm: 0,
      totalXp,
      xpLevel,
      rankTitle,
    };
  }

  const totalScore = safeEntries.reduce((sum, item) => sum + item.score, 0);
  const totalWpm = safeEntries.reduce((sum, item) => sum + item.wpm, 0);
  return {
    streakDays,
    totalRecordings,
    avgScore: Math.round(totalScore / safeEntries.length),
    avgWpm: Math.round(totalWpm / safeEntries.length),
    totalXp,
    xpLevel,
    rankTitle,
  };
}
