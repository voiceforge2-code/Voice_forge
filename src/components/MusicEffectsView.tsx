import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Download,
  Link2,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteUserLibraryTrack,
  fetchManifestLibraryItems,
  isEmptyStarterSlotItem,
  loadUserLibraryTracks,
  MUSIC_LIBRARY_CATEGORIES,
  playSynthPreview,
  renderSynthPresetToWavBlob,
  saveUserLibraryTrack,
  type MusicLibraryCategory,
  type MusicLibraryItem,
} from '../data/musicLibrary';
import {
  downloadPresetJsonFile,
  loadDefaultMusicTrackId,
  saveDefaultMusicTrackId,
} from '../utils/userPresets';
import {SceneBeatMakerPanel} from './SceneBeatMakerPanel';

interface MusicEffectsViewProps {
  uiLanguage?: string;
  onAttachAudioToVideo?: (payload: {title: string; blob: Blob; mimeType: string}) => void;
}

const ACCENT_BADGE: Record<string, string> = {
  cyan: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200',
  violet: 'border-violet-400/40 bg-violet-500/10 text-violet-200',
  amber: 'border-amber-400/40 bg-amber-500/10 text-amber-200',
  rose: 'border-rose-400/40 bg-rose-500/10 text-rose-200',
  emerald: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200',
  sky: 'border-sky-400/40 bg-sky-500/10 text-sky-200',
};

const FAVORITES_STORAGE_KEY = 'voiceforge_music_favorites_v1';

function loadFavoriteIds(): string[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const MusicEffectsView: React.FC<MusicEffectsViewProps> = ({
  onAttachAudioToVideo,
}) => {
  const [manifestItems, setManifestItems] = useState<MusicLibraryItem[]>([]);
  const [userItems, setUserItems] = useState<MusicLibraryItem[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());
  const [defaultTrackId, setDefaultTrackId] = useState<string | null>(() => loadDefaultMusicTrackId());
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'favorites' | 'library' | MusicLibraryCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [uploadCategory, setUploadCategory] = useState<MusicLibraryCategory>('sfx');
  const [uploadTitle, setUploadTitle] = useState('');
  const [audioUrlInput, setAudioUrlInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const synthStopRef = useRef<(() => void) | null>(null);

  const stopAllPlayback = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
    }
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    if (synthStopRef.current) {
      synthStopRef.current();
      synthStopRef.current = null;
    }
    setPlayingId(null);
  };

  useEffect(() => {
    void (async () => {
      const [manifest, saved] = await Promise.all([
        fetchManifestLibraryItems(),
        loadUserLibraryTracks(),
      ]);
      setManifestItems(manifest);
      setUserItems(saved);
    })();
    return () => {
      stopAllPlayback();
    };
  }, []);

  const allItems = useMemo(
    () => [...userItems, ...manifestItems],
    [userItems, manifestItems],
  );

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleDefaultTrack = (item: MusicLibraryItem) => {
    const next = defaultTrackId === item.id ? null : item.id;
    setDefaultTrackId(next);
    saveDefaultMusicTrackId(next);
    setNotice(
      next
        ? `"${item.title}" set as your Default SFX / BGM track.`
        : `Cleared default pin for "${item.title}".`,
    );
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (selectedCategory === 'favorites' && !favoriteIds.includes(item.id) && item.id !== defaultTrackId) {
        return false;
      }
      if (selectedCategory === 'library' && item.source !== 'user') {
        return false;
      }
      if (
        selectedCategory !== 'all' &&
        selectedCategory !== 'favorites' &&
        selectedCategory !== 'library' &&
        item.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      const inTitle = item.title.toLowerCase().includes(q);
      const inTags = (item.tags || []).some((t) => t.toLowerCase().includes(q));
      const inCat = item.category.toLowerCase().includes(q);
      return inTitle || inTags || inCat;
    });
    // Float user's Default track first, then Common favorites
    return [...list].sort((a, b) => {
      const defDiff = Number(b.id === defaultTrackId) - Number(a.id === defaultTrackId);
      if (defDiff !== 0) return defDiff;
      return Number(favoriteIds.includes(b.id)) - Number(favoriteIds.includes(a.id));
    });
  }, [allItems, selectedCategory, searchQuery, favoriteIds, defaultTrackId]);

  const handleTogglePlay = (item: MusicLibraryItem) => {
    if (playingId === item.id) {
      stopAllPlayback();
      return;
    }
    stopAllPlayback();
    setErrorMsg(null);

    if (item.source === 'user' && item.audioBlob) {
      const url = URL.createObjectURL(item.audioBlob);
      activeUrlRef.current = url;
      const el = new Audio(url);
      audioElRef.current = el;
      el.onended = () => stopAllPlayback();
      el.onerror = () => {
        stopAllPlayback();
        setErrorMsg('Could not play this uploaded audio file.');
      };
      setPlayingId(item.id);
      void el.play().catch(() => {
        stopAllPlayback();
        setErrorMsg('Audio playback was blocked by the browser.');
      });
      return;
    }

    if (item.url && item.url.trim().length > 0) {
      const el = new Audio(item.url);
      audioElRef.current = el;
      el.onended = () => stopAllPlayback();
      el.onerror = () => {
        stopAllPlayback();
        setErrorMsg(`Could not load audio file (${item.title}). Upload a local track or paste a direct HTTPS link.`);
      };
      setPlayingId(item.id);
      void el.play().catch(() => {
        stopAllPlayback();
        setErrorMsg('Audio playback failed. Check that the audio link is valid and playable.');
      });
      return;
    }

    // Built-in quick synth preview for empty starter slots
    const synth = playSynthPreview(item.synthPreset || 'pop');
    synthStopRef.current = synth.stop;
    setPlayingId(item.id);
    setNotice(
      `Playing basic synth preview tone for "${item.title}" (empty starter slot). Upload your own .mp3/.wav above to replace it.`,
    );
    window.setTimeout(() => {
      setPlayingId((cur) => (cur === item.id ? null : cur));
    }, Math.max(400, Math.round((item.durationSec || 1.2) * 1000)));
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|webm|aac|flac)$/i.test(file.name)) {
      setErrorMsg('Please select a valid audio file (.mp3, .wav, .ogg, .m4a, .flac).');
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setErrorMsg('File is too large for offline browser storage (max 40 MB per track).');
      return;
    }
    const cleanName = (uploadTitle.trim() || file.name.replace(/\.[^/.]+$/, '')).slice(0, 80);
    const entry: MusicLibraryItem = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanName,
      category: uploadCategory,
      tags: [uploadCategory, 'offline', 'custom'],
      source: 'user',
      mimeType: file.type || 'audio/mpeg',
      fileName: file.name,
      createdAt: Date.now(),
      audioBlob: file,
    };
    const ok = await saveUserLibraryTrack(entry);
    if (!ok) {
      setErrorMsg('Could not save track to offline IndexedDB storage (storage quota may be full).');
      return;
    }
    setUserItems((prev) => [entry, ...prev]);
    setUploadTitle('');
    setNotice(`Saved "${cleanName}" offline in ${uploadCategory.toUpperCase()} library!`);
  };

  const handleAddAudioUrl = async () => {
    setErrorMsg(null);
    const raw = audioUrlInput.trim();
    if (!raw) {
      setErrorMsg('Paste a direct HTTPS audio URL first (.mp3, .wav, .ogg, .m4a).');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      setErrorMsg('Invalid URL format. Please enter a full https:// link.');
      return;
    }
    if (parsed.protocol !== 'https:') {
      setErrorMsg('Only secure HTTPS links are allowed.');
      return;
    }
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      setErrorMsg(
        'YouTube stream links cannot be imported directly due to YouTube Terms & copyright rules. Upload your own audio file or use a direct Google Drive / stock audio link (Pexels, Pixabay, Wikimedia).',
      );
      return;
    }
    const cleanName = (
      uploadTitle.trim() ||
      parsed.pathname.split('/').pop()?.replace(/\.[^/.]+$/, '') ||
      'Remote Audio Track'
    ).slice(0, 80);
    const entry: MusicLibraryItem = {
      id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanName,
      category: uploadCategory,
      url: parsed.toString(),
      tags: [uploadCategory, 'link', 'custom'],
      source: 'user',
      createdAt: Date.now(),
    };
    const ok = await saveUserLibraryTrack(entry);
    if (!ok) {
      setErrorMsg('Could not save audio link to IndexedDB.');
      return;
    }
    setUserItems((prev) => [entry, ...prev]);
    setAudioUrlInput('');
    setUploadTitle('');
    setNotice(`Added "${cleanName}" link to ${uploadCategory.toUpperCase()} library!`);
  };

  const handleDeleteUserTrack = async (item: MusicLibraryItem) => {
    if (playingId === item.id) stopAllPlayback();
    const ok = await deleteUserLibraryTrack(item.id);
    if (!ok) {
      setErrorMsg('Failed to remove track from offline storage.');
      return;
    }
    setUserItems((prev) => prev.filter((x) => x.id !== item.id));
    setNotice(`Removed "${item.title}" from your offline library.`);
  };

  const handleDownloadTrack = (item: MusicLibraryItem) => {
    if (item.source === 'user' && item.audioBlob) {
      const url = URL.createObjectURL(item.audioBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName || `${item.title}.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (item.url) {
      const a = document.createElement('a');
      a.href = item.url;
      a.download = item.url.split('/').pop() || `${item.title}.mp3`;
      a.click();
    }
  };

  const [attachingId, setAttachingId] = useState<string | null>(null);

  const handleUseInVideo = async (item: MusicLibraryItem) => {
    if (!onAttachAudioToVideo) return;
    setErrorMsg(null);
    setNotice(null);
    setAttachingId(item.id);
    try {
      if (item.source === 'user' && item.audioBlob) {
        onAttachAudioToVideo({
          title: item.title,
          blob: item.audioBlob,
          mimeType: item.mimeType || item.audioBlob.type || 'audio/wav',
        });
        setNotice(`Attached "${item.title}" to Video Editor audio mix.`);
        return;
      }
      if (item.url && item.url.trim().length > 0) {
        const res = await fetch(item.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        onAttachAudioToVideo({
          title: item.title,
          blob,
          mimeType: blob.type || 'audio/mpeg',
        });
        setNotice(`Attached "${item.title}" to Video Editor audio mix.`);
        return;
      }
      const wavBlob = await renderSynthPresetToWavBlob(item.synthPreset || 'pop');
      onAttachAudioToVideo({
        title: item.title,
        blob: wavBlob,
        mimeType: 'audio/wav',
      });
      setNotice(`Generated & attached "${item.title}" (.WAV) to Video Editor.`);
    } catch {
      setErrorMsg(`Could not load audio bytes for "${item.title}" (remote CORS or missing file).`);
    } finally {
      setAttachingId(null);
    }
  };

  const getCategoryMeta = (cat: MusicLibraryCategory) =>
    MUSIC_LIBRARY_CATEGORIES.find((c) => c.id === cat) || MUSIC_LIBRARY_CATEGORIES[0];

  return (
    <div className="space-y-6 pb-8">
      {/* Header Banner */}
      <div className="vf-cosmic-glitter-card rounded-2xl border border-white/[0.1] bg-[#0B0F1A]/85 p-5 sm:p-6 space-y-3">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
            <Sparkles className="w-3 h-3" />
            <span>Offline Favorites &amp; Sound Vault</span>
          </div>
          <h1 className="vf-glitter-text text-2xl sm:text-3xl font-extrabold tracking-tight">
            Music, SFX &amp; Common Favorites
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Upload your own sound effects, BGM, bass drops, songs, and memes or paste direct HTTPS audio links. Tap ★ on your go-to tracks to keep them at the top under Common Favorites — saved privately in your browser.
          </p>
        </div>
      </div>

      {/* Status / Error Alerts */}
      {notice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-300 hover:text-white font-bold"
          >
            ×
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* BandLab-style Scene Beat, Music & SFX Maker */}
      <SceneBeatMakerPanel
        onSaveTrackToVault={async (item) => {
          const ok = await saveUserLibraryTrack(item);
          if (ok) {
            setUserItems((prev) => [item, ...prev]);
          } else {
            setErrorMsg('Could not save generated beat to IndexedDB storage.');
          }
        }}
        onAttachToVideo={onAttachAudioToVideo}
      />

      {/* Manual Upload Bar (Save real audio directly into offline IndexedDB) */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0D121E]/85 p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[180px]">
          <label htmlFor="lib-upload-title" className="block text-[11px] font-semibold text-slate-400 mb-1">
            Track Name (optional)
          </label>
          <input
            id="lib-upload-title"
            type="text"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
            placeholder="e.g., Vine Boom / Cinematic Riser"
            className="w-full rounded-lg border border-white/10 bg-[#070A12] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <div className="w-[155px]">
          <label htmlFor="lib-upload-category" className="block text-[11px] font-semibold text-slate-400 mb-1">
            Category
          </label>
          <select
            id="lib-upload-category"
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value as MusicLibraryCategory)}
            className="w-full rounded-lg border border-white/10 bg-[#070A12] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {MUSIC_LIBRARY_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
          onChange={(e) => void handleUploadFile(e)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="vf-stardust-btn inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 hover:bg-cyan-500/30 px-4 py-2 text-xs font-bold text-cyan-100"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>+ Add Audio</span>
        </button>

        {/* Direct Legal HTTPS Audio URL Importer */}
        <div className="w-full flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
          <div className="relative flex-1 min-w-[220px]">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={audioUrlInput}
              onChange={(e) => setAudioUrlInput(e.target.value)}
              placeholder="Or paste direct HTTPS audio link (Google Drive / Pexels / Pixabay .mp3/.wav)"
              className="w-full rounded-lg border border-white/10 bg-[#070A12] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleAddAudioUrl()}
            className="vf-stardust-btn inline-flex items-center gap-1.5 rounded-lg border border-violet-400/45 bg-violet-500/15 hover:bg-violet-500/25 px-3.5 py-1.5 text-xs font-semibold text-violet-100"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add URL</span>
          </button>
        </div>
      </div>

      {/* Category Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('favorites')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
              selectedCategory === 'favorites'
                ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border-white/10 bg-[#0D121E] text-amber-200/90 hover:bg-white/10'
            }`}
          >
            <Star className="w-3 h-3 fill-current" />
            <span>Common ({favoriteIds.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('library')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
              selectedCategory === 'library'
                ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                : 'border-white/10 bg-[#0D121E] text-cyan-200/90 hover:bg-white/10'
            }`}
          >
            <Music className="w-3 h-3" />
            <span>My Library ({userItems.length})</span>
          </button>
          {userItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const manifest = userItems.map((u) => ({
                  id: u.id,
                  title: u.title,
                  category: u.category,
                  url: u.url || '',
                  fileName: u.fileName || '',
                  isDefault: u.id === defaultTrackId,
                  isFavorite: favoriteIds.includes(u.id),
                }));
                downloadPresetJsonFile('voice-dub-forge-sound-library.json', manifest);
                setNotice('Downloaded your Personal Sound Library index (.json).');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-100"
            >
              <Download className="w-3 h-3" />
              <span>Export Index</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
              selectedCategory === 'all'
                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                : 'border-white/10 bg-[#0D121E] text-slate-300 hover:bg-white/10'
            }`}
          >
            All ({allItems.length})
          </button>
          {MUSIC_LIBRARY_CATEGORIES.map((cat) => {
            const count = allItems.filter((i) => i.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                  active
                    ? ACCENT_BADGE[cat.accent]
                    : 'border-white/10 bg-[#0D121E] text-slate-300 hover:bg-white/10'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[200px] flex-1 sm:flex-initial">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search SFX, meme, bass..."
            className="w-full rounded-lg border border-white/10 bg-[#0B0F1A] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Audio Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0F1A]/60 p-8 text-center space-y-2">
          <Music className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-200">No tracks match this filter yet.</p>
          <p className="text-xs text-slate-400">
            Click <strong>+ Add Audio</strong> to upload your own file offline.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredItems.map((item) => {
            const meta = getCategoryMeta(item.category);
            const isPlaying = playingId === item.id;
            const isEmptySlot = isEmptyStarterSlotItem(item);
            const hasRealAudio =
              (item.source === 'user' && Boolean(item.audioBlob)) ||
              Boolean(item.url && item.url.trim().length > 0);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-white/[0.08] bg-[#0C111D]/90 p-3.5 flex flex-col justify-between gap-3 hover:border-cyan-400/35 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${ACCENT_BADGE[meta.accent]}`}>
                      {meta.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-medium ${isEmptySlot ? 'text-amber-300' : 'text-slate-400'}`}>
                        {item.id === defaultTrackId
                          ? 'Default'
                          : item.source === 'user'
                            ? 'Saved Track'
                            : hasRealAudio
                              ? 'Library Track'
                              : 'Empty Starter Slot'}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleDefaultTrack(item)}
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border transition ${
                          item.id === defaultTrackId
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                            : 'border-white/10 text-slate-400 hover:text-emerald-200 hover:border-emerald-400/40'
                        }`}
                      >
                        {item.id === defaultTrackId ? 'DEFAULT' : 'Set Default'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(item.id)}
                        title={favoriteIds.includes(item.id) ? 'Remove from Common Favorites' : 'Pin to Common Favorites'}
                        aria-label={favoriteIds.includes(item.id) ? `Unstar ${item.title}` : `Star ${item.title}`}
                        className={`rounded-md p-1 transition ${
                          favoriteIds.includes(item.id)
                            ? 'text-amber-300 bg-amber-500/15'
                            : 'text-slate-500 hover:text-amber-200 hover:bg-white/[0.06]'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${favoriteIds.includes(item.id) ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-100 leading-snug">
                    {item.title}
                  </div>
                  {isEmptySlot && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                      <span>{item.slotHint || 'Upload your own .mp3/.wav'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadCategory(item.category);
                          setUploadTitle(item.title.replace(/^Starter Slot:\s*/i, ''));
                          fileInputRef.current?.click();
                        }}
                        className="shrink-0 font-bold text-amber-100 underline hover:text-white"
                      >
                        Upload
                      </button>
                    </div>
                  )}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-slate-400">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleTogglePlay(item)}
                    className={`vf-stardust-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      isPlaying
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-slate-100'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Stop' : hasRealAudio ? 'Play' : 'Preview Synth'}</span>
                  </button>

                  {onAttachAudioToVideo && (
                    <button
                      type="button"
                      disabled={attachingId === item.id}
                      onClick={() => void handleUseInVideo(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/45 bg-cyan-500/15 hover:bg-cyan-500/25 px-2.5 py-1.5 text-xs font-bold text-cyan-100 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Use</span>
                    </button>
                  )}

                  {hasRealAudio && (
                    <button
                      type="button"
                      onClick={() => handleDownloadTrack(item)}
                      title="Download audio file"
                      aria-label={`Download ${item.title}`}
                      className="rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.12] p-1.5 text-slate-200"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {item.source === 'user' && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteUserTrack(item)}
                      title="Remove from offline library"
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 p-1.5 text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Footer CTA */}
      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
        <Plus className="w-3 h-3 text-cyan-300" />
        <span>
          Upload your favorite SFX, songs, or BGM above — starred tracks stay pinned under Common for fast reuse across edits.
        </span>
      </div>
    </div>
  );
};
