export type MusicLibraryCategory = 'sfx' | 'music' | 'songs' | 'bass' | 'memes' | 'ambience';

export type SynthPreviewPreset = 'whoosh' | 'pop' | 'bass_drop' | 'chord' | 'boing' | 'pad';

export interface MusicLibraryItem {
  id: string;
  title: string;
  category: MusicLibraryCategory;
  /** Public URL inside /audio-library/... — empty string means user slot awaiting real file */
  url?: string;
  durationSec?: number;
  tags?: string[];
  synthPreset?: SynthPreviewPreset;
  source: 'manifest' | 'user';
  isEmptyStarterSlot?: boolean;
  slotHint?: string;
  mimeType?: string;
  fileName?: string;
  createdAt?: number;
  audioBlob?: Blob;
}

export function isEmptyStarterSlotItem(
  item: Pick<MusicLibraryItem, 'source' | 'url' | 'audioBlob'>,
): boolean {
  if (item.source === 'user' && item.audioBlob) return false;
  return item.source === 'manifest' && !(item.url && item.url.trim().length > 0);
}

export const MUSIC_LIBRARY_CATEGORIES: Array<{
  id: MusicLibraryCategory;
  label: string;
  folder: string;
  accent: string;
}> = [
  {id: 'sfx', label: 'SFX', folder: 'sfx', accent: 'cyan'},
  {id: 'music', label: 'Music / BGM', folder: 'music', accent: 'violet'},
  {id: 'songs', label: 'Songs', folder: 'songs', accent: 'amber'},
  {id: 'bass', label: 'Bass Drops', folder: 'bass', accent: 'rose'},
  {id: 'memes', label: 'Memes', folder: 'memes', accent: 'emerald'},
  {id: 'ambience', label: 'Ambience', folder: 'ambience', accent: 'sky'},
];

const LIB_DB_NAME = 'voiceforge_music_library_idb';
const LIB_DB_VERSION = 1;
const LIB_STORE = 'tracks';

function openLibraryDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(LIB_DB_NAME, LIB_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LIB_STORE)) {
          db.createObjectStore(LIB_STORE, {keyPath: 'id'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadUserLibraryTracks(): Promise<MusicLibraryItem[]> {
  const db = await openLibraryDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LIB_STORE, 'readonly');
      const req = tx.objectStore(LIB_STORE).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = Array.isArray(req.result) ? (req.result as MusicLibraryItem[]) : [];
        resolve(rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveUserLibraryTrack(item: MusicLibraryItem): Promise<boolean> {
  const db = await openLibraryDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LIB_STORE, 'readwrite');
      tx.objectStore(LIB_STORE).put(item);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteUserLibraryTrack(id: string): Promise<boolean> {
  const db = await openLibraryDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LIB_STORE, 'readwrite');
      tx.objectStore(LIB_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function fetchManifestLibraryItems(): Promise<MusicLibraryItem[]> {
  try {
    const res = await fetch('/audio-library/manifest.json', {cache: 'no-store'});
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<Partial<MusicLibraryItem> & {isPlaceholderSlot?: boolean; slotHint?: string}>;
    };
    if (!Array.isArray(data.items)) return [];
    return data.items
      .filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.category === 'string')
      .map((x) => {
        const cleanUrl = typeof x.url === 'string' ? x.url.trim() : '';
        const isEmptySlot = !cleanUrl;
        return {
          id: x.id!,
          title: x.title!,
          category: x.category as MusicLibraryCategory,
          url: cleanUrl,
          durationSec: typeof x.durationSec === 'number' ? x.durationSec : undefined,
          tags: Array.isArray(x.tags) ? x.tags : [],
          synthPreset: x.synthPreset,
          source: 'manifest' as const,
          isEmptyStarterSlot: isEmptySlot,
          slotHint: isEmptySlot
            ? (typeof x.slotHint === 'string' && x.slotHint.trim()
                ? x.slotHint.trim()
                : 'Upload your own .mp3/.wav')
            : undefined,
        };
      });
  } catch {
    return [];
  }
}

export async function renderSynthPresetToWavBlob(preset: SynthPreviewPreset = 'pop'): Promise<Blob> {
  const sampleRate = 44100;
  const durMap: Record<SynthPreviewPreset, number> = {
    whoosh: 0.75,
    pop: 0.25,
    bass_drop: 1.5,
    chord: 1.9,
    boing: 0.7,
    pad: 2.5,
  };
  const dur = durMap[preset] || 1.0;
  const length = Math.max(1, Math.ceil(sampleRate * dur));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as {webkitOfflineAudioContext?: typeof OfflineAudioContext})
      .webkitOfflineAudioContext;
  const ctx = new OfflineCtx(1, length, sampleRate);
  scheduleSynthPreset(ctx, preset, 0);
  const rendered = await ctx.startRendering();
  const samples = rendered.getChannelData(0);
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  let pos = 44;
  for (let i = 0; i < samples.length; i++, pos += 2) {
    const cl = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, cl < 0 ? cl * 0x8000 : cl * 0x7fff, true);
  }
  return new Blob([buf], {type: 'audio/wav'});
}

function scheduleSynthPreset(
  ctx: BaseAudioContext,
  preset: SynthPreviewPreset,
  now: number,
): number {
  const master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);

  let stopTime = now + 1.0;

  if (preset === 'bass_drop') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 1.2);
    gain.gain.setValueAtTime(0.9, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 1.45);
    stopTime = now + 1.45;
  } else if (preset === 'whoosh') {
    const len = Math.floor(ctx.sampleRate * 0.7);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(300, now + 0.7);
    filter.Q.value = 2.0;
    src.connect(filter);
    filter.connect(master);
    src.start(now);
    stopTime = now + 0.72;
  } else if (preset === 'boing') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.5);
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.68);
    stopTime = now + 0.68;
  } else if (preset === 'chord' || preset === 'pad') {
    const freqs = preset === 'pad' ? [196, 293.66, 392] : [261.63, 329.63, 392, 493.88];
    const dur = preset === 'pad' ? 2.4 : 1.8;
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = preset === 'pad' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
    stopTime = now + dur + 0.05;
  } else {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.2);
    stopTime = now + 0.2;
  }
  return stopTime;
}

export function playSynthPreview(preset: SynthPreviewPreset = 'pop'): {stop: () => void} {
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return {stop: () => {}};
  const ctx = new AudioCtx();
  const now = ctx.currentTime;
  const stopTime = scheduleSynthPreset(ctx, preset, now);

  const timer = window.setTimeout(() => {
    void ctx.close().catch(() => {});
  }, Math.ceil((stopTime - now + 0.15) * 1000));

  return {
    stop: () => {
      window.clearTimeout(timer);
      void ctx.close().catch(() => {});
    },
  };
}
