import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AudioLines,
  Download,
  Film,
  Mic,
  Pause,
  Play,
  Sliders,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {type ProgressEntry} from '../data/voiceCatalog';
import {
  computeProgressSummary,
  deleteVideoProjectFromIdb,
  getXpRankTitle,
  loadVideoProjectsFromIdb,
  type StoredRecordingEntry,
  type StoredVideoProject,
} from '../utils/gateAndStorage';
import {
  formatLocaleDate,
  formatLocaleNumber,
  formatLocaleSeconds,
  getUiStrings,
  resolveLocaleSlug,
  tKey,
  tPlural,
} from '../utils/i18n';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {SimpleStepStrip} from './SimplePageGuide';
import {CosmicSceneBackdrop} from './CosmicFeatureScenes';

interface ProgressViewProps {
  uiLanguage: string;
  entries: ProgressEntry[];
  recordings: StoredRecordingEntry[];
  bonusXp?: number;
  onDeleteRecording?: (id: string) => void;
  onOpenVoiceEditor?: (takeId: string) => void;
  onOpenVideoEditor?: (takeId?: string) => void;
  onOpenVideoProject?: (projectId: string) => void;
  onOpenDubbing?: () => void;
}

interface MediaVaultCopy {
  vaultHeading: string;
  vaultSubtitle: string;
  tabAudio: string;
  tabVideos: string;
  emptyAudio: string;
  downloadLabel: string;
  watchVideo: string;
  closePreview: string;
  exportedBadge: string;
  sourceClipBadge: string;
  projectOnlyBadge: string;
  noVideoPlayableHint: string;
  playbackUnavailable: string;
  confirmDeleteBtn: string;
  exportedMixSource: string;
  originalClipSource: string;
  clipsLabel: string;
  captionsLabel: string;
}

function getMediaVaultCopy(uiLanguage: string): MediaVaultCopy {
  const slug = resolveLocaleSlug(uiLanguage);
  if (slug === 'hi') {
    return {
      vaultHeading: 'सेव किए गए ऑडियो और वीडियो',
      vaultSubtitle: 'इस डिवाइस पर सेव की गई आपकी रिकॉर्डिंग, डब किए गए वीडियो और प्रोजेक्ट्स देखें, चलाएं या डाउनलोड करें।',
      tabAudio: 'सेव्ड ऑडियो',
      tabVideos: 'सेव्ड वीडियो',
      emptyAudio: 'अभी तक कोई ऑडियो रिकॉर्डिंग सेव नहीं है। डबिंग स्टूडियो या वॉइस एडिटर से रिकॉर्ड करें।',
      downloadLabel: 'डाउनलोड',
      watchVideo: 'वीडियो देखें',
      closePreview: 'बंद करें',
      exportedBadge: 'एक्सपोर्टेड .WebM',
      sourceClipBadge: 'सेव्ड वीडियो क्लिप',
      projectOnlyBadge: 'प्रोजेक्ट टाइमलाइन',
      noVideoPlayableHint: 'वीडियो प्ले करने के लिए पहले वीडियो एडिटर में प्रोजेक्ट खोलकर क्लिप अपलोड या एक्सपोर्ट करें।',
      playbackUnavailable: 'इस आइटम की ऑडियो/वीडियो फ़ाइल उपलब्ध नहीं है।',
      confirmDeleteBtn: 'हटाएं?',
      exportedMixSource: 'एक्सपोर्टेड मिक्स',
      originalClipSource: 'ओरिजिनल क्लिप',
      clipsLabel: 'क्लिप्स',
      captionsLabel: 'कैप्शन',
    };
  }
  if (slug === 'hi-en') {
    return {
      vaultHeading: 'Saved Audio & Video Vault',
      vaultSubtitle: 'Is device par saved apni audio recordings, dubbed videos aur projects yahin play, watch ya download karein.',
      tabAudio: 'Saved Audio',
      tabVideos: 'Saved Videos',
      emptyAudio: 'Abhi koi audio take saved nahi hai. Dubbing Studio ya Voice Editor mein record karein.',
      downloadLabel: 'Download',
      watchVideo: 'Watch Video',
      closePreview: 'Close',
      exportedBadge: 'Exported .WebM',
      sourceClipBadge: 'Saved Video Clip',
      projectOnlyBadge: 'Timeline Project',
      noVideoPlayableHint: 'Video dekhne ke liye isse Video Editor mein kholkar clip load ya export karein.',
      playbackUnavailable: 'Is item ki media file unavailable hai.',
      confirmDeleteBtn: 'Confirm Delete',
      exportedMixSource: 'Exported Mix',
      originalClipSource: 'Original Clip',
      clipsLabel: 'clips',
      captionsLabel: 'captions',
    };
  }
  return {
    vaultHeading: 'Saved Audio & Video Vault',
    vaultSubtitle: 'Play, watch, download, or reopen your locally saved voice recordings, video clips, and exported edits.',
    tabAudio: 'Saved Audio',
    tabVideos: 'Saved Videos',
    emptyAudio: 'No saved audio takes yet. Record in Dubbing Studio or import audio in Voice Editor.',
    downloadLabel: 'Download',
    watchVideo: 'Watch Video',
    closePreview: 'Close',
    exportedBadge: 'Exported .WebM',
    sourceClipBadge: 'Saved Clip',
    projectOnlyBadge: 'Timeline Project',
    noVideoPlayableHint: 'Open this project in Video Editor to re-attach or export its playable video file.',
    playbackUnavailable: 'Media payload is unavailable for this saved item.',
    confirmDeleteBtn: 'Confirm Delete',
    exportedMixSource: 'Exported Mix',
    originalClipSource: 'Original Clip',
    clipsLabel: 'clips',
    captionsLabel: 'captions',
  };
}

function getFileExtensionFromMime(mime: string | undefined, fallback: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('mp4')) return 'mp4';
  if (m.includes('quicktime') || m.includes('mov')) return 'mov';
  if (m.includes('webm')) return 'webm';
  return fallback;
}

function sanitizeDownloadFilename(rawTitle: string, ext: string): string {
  const base = (rawTitle || 'voiceforge-media')
    .replace(/[^\w\-. ]+/g, '_')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${base || 'voiceforge-media'}.${ext}`;
}

export const ProgressView: React.FC<ProgressViewProps> = React.memo(({
  uiLanguage,
  entries,
  recordings,
  bonusXp = 0,
  onDeleteRecording,
  onOpenVoiceEditor,
  onOpenVideoEditor,
  onOpenVideoProject,
  onOpenDubbing,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const copy = useMemo(() => getMediaVaultCopy(uiLanguage), [uiLanguage]);
  const pageTypo = useMemo(() => getPageTypography('progress'), []);
  const {kpi0, kpi1, kpi2, kpi3, kpi4, vaultTypo, chart1Typo, chart2Typo, tableTypo} = useMemo(
    () => ({
      kpi0: getCardTypography('progress', 0),
      kpi1: getCardTypography('progress', 1),
      kpi2: getCardTypography('progress', 2),
      kpi3: getCardTypography('progress', 3),
      kpi4: getCardTypography('progress', 4),
      vaultTypo: getCardTypography('progress', 8),
      chart1Typo: getCardTypography('progress', 5),
      chart2Typo: getCardTypography('progress', 6),
      tableTypo: getCardTypography('progress', 7),
    }),
    [],
  );

  // Saved Audio & Video Vault state
  const [vaultTab, setVaultTab] = useState<'audio' | 'video'>('audio');
  const [videoProjects, setVideoProjects] = useState<StoredVideoProject[]>([]);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [watchingVideoId, setWatchingVideoId] = useState<string | null>(null);
  const [watchingVideoMode, setWatchingVideoMode] = useState<'exported' | 'original'>('exported');
  const [watchingVideoUrl, setWatchingVideoUrl] = useState<string | null>(null);
  const [vaultNotice, setVaultNotice] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeAudioBlobUrlRef = useRef<string | null>(null);
  const activeVideoBlobUrlRef = useRef<string | null>(null);
  const vaultSectionRef = useRef<HTMLElement | null>(null);

  const revokeAudioUrl = useCallback(() => {
    if (activeAudioBlobUrlRef.current) {
      URL.revokeObjectURL(activeAudioBlobUrlRef.current);
      activeAudioBlobUrlRef.current = null;
    }
    setPlayingAudioUrl(null);
    setPlayingAudioId(null);
  }, []);

  const revokeVideoUrl = useCallback(() => {
    if (activeVideoBlobUrlRef.current) {
      URL.revokeObjectURL(activeVideoBlobUrlRef.current);
      activeVideoBlobUrlRef.current = null;
    }
    setWatchingVideoUrl(null);
    setWatchingVideoId(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadVideoProjectsFromIdb().then((projects) => {
      if (!cancelled) {
        setVideoProjects(projects);
      }
    });
    return () => {
      cancelled = true;
      revokeAudioUrl();
      revokeVideoUrl();
    };
  }, [revokeAudioUrl, revokeVideoUrl]);

  const handleTogglePlayAudio = useCallback((rec: StoredRecordingEntry) => {
    setVaultNotice('');
    if (playingAudioId === rec.id) {
      revokeAudioUrl();
      return;
    }
    revokeAudioUrl();
    if (rec.audioBlob && rec.audioBlob.size > 0) {
      const nextUrl = URL.createObjectURL(rec.audioBlob);
      activeAudioBlobUrlRef.current = nextUrl;
      setPlayingAudioUrl(nextUrl);
      setPlayingAudioId(rec.id);
      return;
    }
    if (rec.audioBase64) {
      const mime = rec.mimeType || 'audio/wav';
      setPlayingAudioUrl(rec.audioBase64.startsWith('data:') ? rec.audioBase64 : `data:${mime};base64,${rec.audioBase64}`);
      setPlayingAudioId(rec.id);
      return;
    }
    setVaultNotice(copy.playbackUnavailable);
  }, [playingAudioId, revokeAudioUrl, copy.playbackUnavailable]);

  const handleDownloadAudio = useCallback((rec: StoredRecordingEntry) => {
    setVaultNotice('');
    let url = '';
    let shouldRevoke = false;
    if (rec.audioBlob && rec.audioBlob.size > 0) {
      url = URL.createObjectURL(rec.audioBlob);
      shouldRevoke = true;
    } else if (rec.audioBase64) {
      const mime = rec.mimeType || 'audio/wav';
      url = rec.audioBase64.startsWith('data:') ? rec.audioBase64 : `data:${mime};base64,${rec.audioBase64}`;
    } else {
      setVaultNotice(copy.playbackUnavailable);
      return;
    }
    const ext = getFileExtensionFromMime(rec.mimeType, 'wav');
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeDownloadFilename(rec.title, ext);
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (shouldRevoke) {
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  }, [copy.playbackUnavailable]);

  const handleOpenVideoPreview = useCallback((proj: StoredVideoProject, preferredMode?: 'exported' | 'original') => {
    setVaultNotice('');
    if (!preferredMode && watchingVideoId === proj.id) {
      revokeVideoUrl();
      return;
    }
    const hasExported = Boolean(proj.exportedVideoBlob && proj.exportedVideoBlob.size > 0);
    const hasOriginal = Boolean(proj.videoBlob && proj.videoBlob.size > 0);
    if (!hasExported && !hasOriginal) {
      setVaultNotice(copy.noVideoPlayableHint);
      return;
    }
    const resolvedMode: 'exported' | 'original' =
      preferredMode === 'original' && hasOriginal
        ? 'original'
        : preferredMode === 'exported' && hasExported
          ? 'exported'
          : hasExported
            ? 'exported'
            : 'original';
    const blob = resolvedMode === 'exported' ? proj.exportedVideoBlob : proj.videoBlob;
    if (!blob) return;

    revokeVideoUrl();
    const nextUrl = URL.createObjectURL(blob);
    activeVideoBlobUrlRef.current = nextUrl;
    setWatchingVideoUrl(nextUrl);
    setWatchingVideoMode(resolvedMode);
    setWatchingVideoId(proj.id);
  }, [watchingVideoId, revokeVideoUrl, copy.noVideoPlayableHint]);

  const handleDownloadVideo = useCallback((proj: StoredVideoProject) => {
    setVaultNotice('');
    const useExported = Boolean(proj.exportedVideoBlob && proj.exportedVideoBlob.size > 0);
    const blob = useExported ? proj.exportedVideoBlob : proj.videoBlob;
    if (!blob || blob.size === 0) {
      setVaultNotice(copy.noVideoPlayableHint);
      return;
    }
    const mime = useExported ? proj.exportedMimeType : proj.videoMimeType;
    const ext = getFileExtensionFromMime(mime || proj.videoFileName, useExported ? 'webm' : 'mp4');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeDownloadFilename(proj.title || proj.videoFileName, ext);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, [copy.noVideoPlayableHint]);

  const handleConfirmDeleteRecording = useCallback((id: string) => {
    if (playingAudioId === id) {
      revokeAudioUrl();
    }
    setConfirmDeleteId(null);
    onDeleteRecording?.(id);
  }, [playingAudioId, revokeAudioUrl, onDeleteRecording]);

  const handleConfirmDeleteVideoProject = useCallback(async (id: string) => {
    if (watchingVideoId === id) {
      revokeVideoUrl();
    }
    setConfirmDeleteId(null);
    await deleteVideoProjectFromIdb(id);
    const refreshed = await loadVideoProjectsFromIdb();
    setVideoProjects(refreshed);
  }, [watchingVideoId, revokeVideoUrl]);

  const summary = useMemo(
    () => computeProgressSummary(entries, recordings, new Date(), bonusXp),
    [entries, recordings, bonusXp],
  );
  const recent = useMemo(() => entries.slice(-10), [entries]);
  const reversedEntries = useMemo(() => [...entries].reverse(), [entries]);
  const levelProgressPct = Math.round(((summary.totalXp % 250) / 250) * 100);

  // SVG chart coordinates
  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const {scorePoints, stabilityPoints} = useMemo(() => {
    const sPts = recent
      .map((item, idx) => {
        const x =
          recent.length === 1
            ? padX + plotW / 2
            : padX + (idx / (recent.length - 1)) * plotW;
        const y = padY + (1 - Math.max(0, Math.min(100, item.score)) / 100) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const stPts = recent
      .map((item, idx) => {
        const x =
          recent.length === 1
            ? padX + plotW / 2
            : padX + (idx / (recent.length - 1)) * plotW;
        const y = padY + (1 - Math.max(0, Math.min(100, item.pitchStability)) / 100) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return {scorePoints: sPts, stabilityPoints: stPts};
  }, [recent, padX, padY, plotW, plotH]);

  return (
    <div className="space-y-6">
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Browse Saved Audio & Videos', active: true},
          {num: 2, label: 'Play or Download Any File'},
          {num: 3, label: 'Track Streak, XP & Scores'},
        ]}
      />
      <div className="space-y-1">
        <h1 className={`${pageTypo.pageHeroClass} text-[clamp(1.65rem,4.8vw,2.25rem)] font-bold leading-tight`}>
          {t.progressHeading}
        </h1>
        <p className={`${pageTypo.bodyClass} text-base leading-relaxed`}>
          {t.progressSubtitle}
        </p>
      </div>

      {/* Summary KPIs — 5 distinct fonts, zero repeat */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div data-cosmic-theme="solar-flare" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_streak" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi0.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiStreak}</div>
            <div className={`${kpi0.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, summary.streakDays)} {tPlural(uiLanguage, 'meta.day', summary.streakDays)}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_xp" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi1.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiXp}</div>
            <div className={`${kpi1.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-emerald`}>
              {formatLocaleNumber(uiLanguage, summary.totalXp)} XP
            </div>
            <div className={`${kpi1.bodyClass} text-xs leading-snug break-words`}>
              {tKey(uiLanguage, 'meta.lvRankLabel', {
                level: formatLocaleNumber(uiLanguage, summary.xpLevel),
                rank: getXpRankTitle(summary.xpLevel, uiLanguage),
              })}
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-400 rounded-sm" style={{width: `${levelProgressPct}%`}} />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setVaultTab('audio');
            vaultSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
          }}
          data-cosmic-theme="sapphire-prism"
          className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5 text-start hover:ring-1 hover:ring-sky-400/50 transition-all"
        >
          <CosmicSceneBackdrop variant="kpi_recordings" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi2.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiRecordings}</div>
            <div className={`${kpi2.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight`}>
              {formatLocaleNumber(uiLanguage, summary.totalRecordings)}
            </div>
          </div>
        </button>
        <div data-cosmic-theme="violet-void" className="vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_score" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi3.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiScore}</div>
            <div className={`${kpi3.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-warm`}>
              {formatLocaleNumber(uiLanguage, summary.avgScore)}/{formatLocaleNumber(uiLanguage, 100)}
            </div>
          </div>
        </div>
        <div data-cosmic-theme="cyan-wave" className="col-span-2 lg:col-span-1 vf-cosmic-surface rounded-xl p-3.5 sm:p-5">
          <CosmicSceneBackdrop variant="kpi_pace" />
          <div className="vf-text-plate-compact space-y-1">
            <div className={`${kpi4.titleClass} text-[clamp(0.88rem,2.5vw,1.05rem)] font-bold leading-snug break-words`}>{t.kpiPace}</div>
            <div className={`${kpi4.valueClass} text-[clamp(1.25rem,4.4vw,1.875rem)] font-extrabold leading-tight vf-ink-ice`}>
              {formatLocaleNumber(uiLanguage, summary.avgWpm)} WPM
            </div>
          </div>
        </div>
      </div>

      {/* Saved Audio & Video Media Vault */}
      <section
        id="saved-media-vault"
        ref={vaultSectionRef}
        data-cosmic-theme="sapphire-prism"
        className="vf-cosmic-surface rounded-xl overflow-hidden"
      >
        <CosmicSceneBackdrop variant="progress_session_log" />
        <div className="px-5 py-4 border-b border-white/[0.08] vf-text-plate-compact rounded-none flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className={`${vaultTypo.titleClass} text-lg sm:text-xl font-bold`}>
              {copy.vaultHeading}
            </h2>
            <p className={`${vaultTypo.bodyClass} text-xs`}>
              {copy.vaultSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setVaultTab('audio');
                setVaultNotice('');
              }}
              aria-pressed={vaultTab === 'audio'}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 vf-font-montserrat text-xs font-bold transition-colors ${
                vaultTab === 'audio'
                  ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                  : 'border-slate-700/80 bg-[#0A1020]/90 text-slate-300 hover:text-white'
              }`}
            >
              <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {copy.tabAudio} ({formatLocaleNumber(uiLanguage, recordings.length)})
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVaultTab('video');
                setVaultNotice('');
              }}
              aria-pressed={vaultTab === 'video'}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 vf-font-montserrat text-xs font-bold transition-colors ${
                vaultTab === 'video'
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                  : 'border-slate-700/80 bg-[#0A1020]/90 text-slate-300 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {copy.tabVideos} ({formatLocaleNumber(uiLanguage, videoProjects.length)})
              </span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-[#05070E]/80 space-y-4">
          {vaultNotice && (
            <p
              role="status"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs vf-ink-warm"
            >
              {vaultNotice}
            </p>
          )}

          {vaultTab === 'audio' && (
            recordings.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] vf-cosmic-subcard p-6 text-center space-y-3">
                <p className={`${vaultTypo.bodyClass} text-sm vf-ink-light`}>
                  {copy.emptyAudio}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {onOpenDubbing && (
                    <button
                      type="button"
                      onClick={onOpenDubbing}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 vf-font-montserrat text-xs font-extrabold vf-ink-dark"
                    >
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.navDubbing}</span>
                    </button>
                  )}
                  {onOpenVoiceEditor && (
                    <button
                      type="button"
                      onClick={() => onOpenVoiceEditor('')}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 px-3.5 py-1.5 vf-font-montserrat text-xs font-bold text-sky-100"
                    >
                      <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.navVoiceEditor}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {recordings.map((rec) => {
                  const isPlaying = playingAudioId === rec.id && Boolean(playingAudioUrl);
                  const isConfirmingDelete = confirmDeleteId === rec.id;
                  const formattedDate = formatLocaleDate(uiLanguage, rec.timestamp, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div
                      key={rec.id}
                      data-cosmic-theme="cyan-wave"
                      className="rounded-xl border border-white/[0.08] vf-cosmic-subcard p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="vf-text-plate-compact min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`${vaultTypo.titleClass} text-sm sm:text-base font-bold vf-ink-white truncate`}>
                              {rec.title}
                            </span>
                            <span className="rounded border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[11px] vf-font-montserrat font-bold text-sky-200 tabular-nums">
                              {formatLocaleSeconds(uiLanguage, rec.durationSec || 0)}
                            </span>
                          </div>
                          <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${vaultTypo.bodyClass} vf-ink-light`}>
                            <span>{formattedDate}</span>
                            {rec.avgPitchHz > 0 && (
                              <span className="tabular-nums">
                                {formatLocaleNumber(uiLanguage, Math.round(rec.avgPitchHz))} Hz
                              </span>
                            )}
                            {rec.pitchStability > 0 && (
                              <span className="vf-ink-emerald tabular-nums">
                                {formatLocaleNumber(uiLanguage, Math.round(rec.pitchStability))}%
                              </span>
                            )}
                            {rec.peakDb > -60 && (
                              <span className="tabular-nums">
                                {formatLocaleNumber(uiLanguage, Math.round(rec.peakDb))} dB
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePlayAudio(rec)}
                            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 vf-font-montserrat text-xs font-extrabold transition-colors ${
                              isPlaying
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{isPlaying ? t.pauseTakeBtn : t.playTakeBtn}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadAudio(rec)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 hover:bg-slate-700 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-slate-100"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{copy.downloadLabel}</span>
                          </button>

                          {onOpenVoiceEditor && (
                            <button
                              type="button"
                              onClick={() => onOpenVoiceEditor(rec.id)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-cyan-200"
                            >
                              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{t.navVoiceEditor}</span>
                            </button>
                          )}

                          {onOpenVideoEditor && (
                            <button
                              type="button"
                              onClick={() => onOpenVideoEditor(rec.id)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-amber-200"
                            >
                              <Film className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{t.navVideoEditor}</span>
                            </button>
                          )}

                          {onDeleteRecording && (
                            isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteRecording(rec.id)}
                                  className="min-h-[34px] rounded-lg bg-red-600 hover:bg-red-500 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-white"
                                >
                                  {copy.confirmDeleteBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200"
                                >
                                  {t.cancelBtn}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={t.deleteBtn}
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-red-500/30 bg-red-950/30 hover:bg-red-900/50 p-1.5 text-red-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {isPlaying && playingAudioUrl && (
                        <div className="pt-2 border-t border-white/[0.07]">
                          <audio
                            controls
                            autoPlay
                            src={playingAudioUrl}
                            onEnded={revokeAudioUrl}
                            className="w-full h-9"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {vaultTab === 'video' && (
            videoProjects.length === 0 ? (
              <div className="rounded-xl border border-white/[0.07] vf-cosmic-subcard p-6 text-center space-y-3">
                <p className={`${vaultTypo.bodyClass} text-sm vf-ink-light`}>
                  {tKey(uiLanguage, 'videoEditor.noSavedProjects')}
                </p>
                {onOpenVideoEditor && (
                  <button
                    type="button"
                    onClick={() => onOpenVideoEditor()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 vf-font-montserrat text-xs font-extrabold vf-ink-dark"
                  >
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.navVideoEditor}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {videoProjects.map((proj) => {
                  const hasExported = Boolean(proj.exportedVideoBlob && proj.exportedVideoBlob.size > 0);
                  const hasOriginal = Boolean(proj.videoBlob && proj.videoBlob.size > 0);
                  const hasPlayableMedia = hasExported || hasOriginal;
                  const isWatching = watchingVideoId === proj.id && Boolean(watchingVideoUrl);
                  const isConfirmingDelete = confirmDeleteId === proj.id;
                  const formattedUpdated = formatLocaleDate(uiLanguage, proj.updatedAt, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={proj.id}
                      data-cosmic-theme="violet-void"
                      className="rounded-xl border border-white/[0.08] vf-cosmic-subcard p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="vf-text-plate-compact min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`${vaultTypo.titleClass} text-sm sm:text-base font-bold vf-ink-white truncate`}>
                              {proj.title}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] vf-font-montserrat font-bold ${
                                hasExported
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                  : hasOriginal
                                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                    : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                              }`}
                            >
                              {hasExported
                                ? copy.exportedBadge
                                : hasOriginal
                                  ? copy.sourceClipBadge
                                  : copy.projectOnlyBadge}
                            </span>
                          </div>
                          <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${vaultTypo.bodyClass} vf-ink-light`}>
                            <span>{proj.videoFileName}</span>
                            <span>
                              {formatLocaleNumber(uiLanguage, proj.segments.length)} {copy.clipsLabel}
                            </span>
                            {proj.captions.length > 0 && (
                              <span>
                                {formatLocaleNumber(uiLanguage, proj.captions.length)} {copy.captionsLabel}
                              </span>
                            )}
                            <span>{formattedUpdated}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {hasPlayableMedia && (
                            <button
                              type="button"
                              onClick={() => handleOpenVideoPreview(proj)}
                              className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 vf-font-montserrat text-xs font-extrabold transition-colors ${
                                isWatching
                                  ? 'bg-slate-700 hover:bg-slate-600 text-white'
                                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              }`}
                            >
                              {isWatching ? (
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>{isWatching ? copy.closePreview : copy.watchVideo}</span>
                            </button>
                          )}

                          {hasPlayableMedia && (
                            <button
                              type="button"
                              onClick={() => handleDownloadVideo(proj)}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 hover:bg-slate-700 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-slate-100"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{copy.downloadLabel}</span>
                            </button>
                          )}

                          {(onOpenVideoProject || onOpenVideoEditor) && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenVideoProject ? onOpenVideoProject(proj.id) : onOpenVideoEditor?.()
                              }
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-sky-200"
                            >
                              <Film className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{tKey(uiLanguage, 'videoEditor.loadBtn')}</span>
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDeleteVideoProject(proj.id)}
                                className="min-h-[34px] rounded-lg bg-red-600 hover:bg-red-500 px-2.5 py-1.5 vf-font-montserrat text-xs font-bold text-white"
                              >
                                {copy.confirmDeleteBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200"
                              >
                                {t.cancelBtn}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={t.deleteBtn}
                              onClick={() => setConfirmDeleteId(proj.id)}
                              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-red-500/30 bg-red-950/30 hover:bg-red-900/50 p-1.5 text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isWatching && watchingVideoUrl && (
                        <div className="pt-2 border-t border-white/[0.08] space-y-2">
                          {hasExported && hasOriginal && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenVideoPreview(proj, 'exported')}
                                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                                  watchingVideoMode === 'exported'
                                    ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-100'
                                    : 'bg-slate-800 border border-slate-700 text-slate-300'
                                }`}
                              >
                                {copy.exportedMixSource}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenVideoPreview(proj, 'original')}
                                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                                  watchingVideoMode === 'original'
                                    ? 'bg-sky-500/25 border border-sky-400/50 text-sky-100'
                                    : 'bg-slate-800 border border-slate-700 text-slate-300'
                                }`}
                              >
                                {copy.originalClipSource}
                              </button>
                            </div>
                          )}
                          <video
                            controls
                            autoPlay
                            playsInline
                            src={watchingVideoUrl}
                            className="w-full max-h-80 rounded-lg bg-black border border-white/10"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart: Score Growth & Pitch Stability */}
        <section data-cosmic-theme="emerald-crown" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_constellation_chart" />
          <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
            <h2 className={`${chart1Typo.titleClass} text-lg font-bold`}>
              {t.chartScoreTitle}
            </h2>
            <div className={`flex items-center gap-4 text-xs ${chart1Typo.bodyClass}`}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-amber-400" />
                {tKey(uiLanguage, 'progress.chartLegendScore')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded bg-emerald-400" />
                {tKey(uiLanguage, 'progress.chartLegendStability')}
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-hidden rounded-lg vf-cosmic-subcard vf-ltr-media p-3">
            <CosmicSceneBackdrop variant="progress_constellation_chart" accentIndex={1} />
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-48"
              role="img"
              aria-label={tKey(uiLanguage, 'progress.chartAria')}
            >
              {[25, 50, 75, 100].map((val) => {
                const y = padY + (1 - val / 100) * plotH;
                return (
                  <g key={val}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="rgba(148,163,184,0.12)"
                      strokeWidth="1"
                    />
                    <text x="4" y={y + 4} fill="#E2E8F0" fontSize="10" fontFamily='"Montserrat", sans-serif' fontWeight="600">
                      {val}
                    </text>
                  </g>
                );
              })}

              {recent.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2.2"
                    strokeDasharray="4 3"
                    points={stabilityPoints}
                  />
                  <polyline
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2.8"
                    points={scorePoints}
                  />
                </>
              )}

                      {recent.map((item, idx) => {
                const x =
                  recent.length === 1
                    ? padX + plotW / 2
                    : padX + (idx / (recent.length - 1)) * plotW;
                const y = padY + (1 - Math.max(0, Math.min(100, item.score)) / 100) * plotH;
                const locDate = formatLocaleDate(uiLanguage, item.timestamp, {month: 'short', day: 'numeric'});
                return (
                  <g key={item.id}>
                    <circle cx={x} cy={y} r="4" fill="#F59E0B" stroke="#090C12" strokeWidth="1.5" />
                    <text
                      x={x}
                      y={height - 4}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="10"
                      fontFamily='"Montserrat", "Noto Sans", sans-serif'
                    >
                      {locDate}
                    </text>
                  </g>
                );
              })}
            </svg>

            {recent.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center pointer-events-none">
                <p className={`vf-text-plate-compact ${chart1Typo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'progress.chartEmptyScore')}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Bar Chart: WPM Over Time */}
        <section data-cosmic-theme="cyan-wave" className="vf-cosmic-surface rounded-xl p-5 space-y-4">
          <CosmicSceneBackdrop variant="progress_wpm_ionosphere" />
          <div className="vf-text-plate-compact flex items-center justify-between gap-2">
            <h2 className={`${chart2Typo.titleClass} text-lg font-bold`}>
              {t.chartWpmTitle}
            </h2>
            <span className={`text-xs ${chart2Typo.valueClass} vf-ink-warm`}>{tKey(uiLanguage, 'progress.chartWpmScale')}</span>
          </div>

          <div className="h-54 rounded-lg vf-cosmic-subcard vf-ltr-media p-4 flex items-end gap-3">
            <CosmicSceneBackdrop variant="progress_wpm_ionosphere" accentIndex={1} />
            {recent.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-center">
                <p className={`vf-text-plate-compact ${chart2Typo.bodyClass} text-xs`}>
                  {tKey(uiLanguage, 'progress.chartEmptyWpm')}
                </p>
              </div>
            ) : (
              recent.map((item) => {
                const barPct = Math.max(12, Math.min(100, Math.round((item.wpm / 200) * 100)));
                const locDate = formatLocaleDate(uiLanguage, item.timestamp, {month: 'short', day: 'numeric'});
                return (
                  <div key={item.id} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className={`${chart2Typo.valueClass} text-[11px] tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, item.wpm)}
                    </span>
                    <div className="w-full max-w-[36px] rounded-t-md bg-cyan-400/85" style={{height: `${barPct}%`}} />
                    <span className={`${chart2Typo.bodyClass} text-[10px] truncate max-w-full`}>
                      {locDate}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Session History Table */}
      <section data-cosmic-theme="sapphire-prism" className="vf-cosmic-surface rounded-xl overflow-hidden">
        <CosmicSceneBackdrop variant="progress_session_log" />
        <div className="px-5 py-4 border-b border-white/[0.07] vf-text-plate-compact rounded-none flex flex-wrap items-center justify-between gap-2">
          <h2 className={`${tableTypo.titleClass} text-lg font-bold`}>{t.sessionLogTitle}</h2>
          {recordings.length > 0 && entries.length === 0 && (
            <span className={`text-xs ${tableTypo.kickerClass}`}>
              {tPlural(uiLanguage, 'meta.savedRecording', recordings.length)} ·{' '}
              {tKey(uiLanguage, 'progress.awaitingCoachSummary', {
                count: formatLocaleNumber(uiLanguage, recordings.length),
              })}
            </span>
          )}
        </div>
        <div className="overflow-x-auto bg-[#05070E]/75">
          <table className="w-full text-start text-sm">
            <thead className={`border-b border-white/[0.08] bg-[#060912]/90 text-xs ${tableTypo.kickerClass}`}>
              <tr>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColDate')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColScene')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColGenre')}</th>
                <th className="px-5 py-3 font-bold">{tKey(uiLanguage, 'progress.tableColLang')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColPace')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColStability')}</th>
                <th className="px-5 py-3 font-bold text-end">{tKey(uiLanguage, 'progress.tableColScore')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-800/80 ${tableTypo.bodyClass}`}>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm vf-ink-light">
                    {tKey(uiLanguage, 'progress.tableEmpty')}
                  </td>
                </tr>
              ) : (
                reversedEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/35">
                    <td className={`${tableTypo.valueClass} px-5 py-3 text-xs vf-ink-light whitespace-nowrap`}>
                      {formatLocaleDate(uiLanguage, row.timestamp, {month: 'short', day: 'numeric'})}
                    </td>
                    <td className="px-5 py-3 font-semibold vf-ink-white">{row.title}</td>
                    <td className="px-5 py-3 vf-ink-light">{row.genreName}</td>
                    <td className="px-5 py-3 vf-ink-ice">{row.language}</td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.wpm)}
                    </td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} vf-ink-emerald tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.pitchStability)}%
                    </td>
                    <td className={`px-5 py-3 text-end ${tableTypo.valueClass} font-bold vf-ink-warm tabular-nums`}>
                      {formatLocaleNumber(uiLanguage, row.score)}/{formatLocaleNumber(uiLanguage, 100)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
});
