import React, {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  ExternalLink,
  Film,
  Gift,
  Lock,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Swords,
  ThumbsUp,
  Timer,
  Trophy,
  Upload,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import {SUPPORTED_LANGUAGES, VOICE_GENRES} from '../data/voiceCatalog';
import {
  analyzeVocalPerformanceFrames,
  base64ToBytes,
  formatLocalizedStudioError,
  inspectAndNormalizeMicStream,
  inspectAudioBufferAudibility,
  pickSupportedRecordingMimeType,
} from '../utils/audioAnalysis';
import type {StoredRecordingEntry} from '../utils/gateAndStorage';
import {getUiStrings} from '../utils/i18n';
import {Tactile3DButton} from './Studio3DControls';
import {CosmicProcessSimulation, useCosmicSimulation} from './CosmicProcessSimulation';
import {CosmicSceneBackdrop, type CosmicThemeName, type CosmicSceneVariant} from './CosmicFeatureScenes';
import {cosmicAudio} from '../utils/cosmicAudioEngine';
import {getCardTypography, getPageTypography} from '../utils/cosmicTypography';
import {SimpleStepStrip} from './SimplePageGuide';
import {
  ARENA_FORMAT_META,
  ARENA_REWARD_CLAIMS_ENABLED,
  REWARD_TIER_SPECS,
  buildArenaLeaderboard,
  castArenaVote,
  computeMatchWinner,
  createArenaRoom,
  createLocalBroadcastTransport,
  createSupabaseRealtimeTransport,
  fillOpenSeatsWithSparringSquad,
  getRewardTierLabel,
  joinArenaRoomByCode,
  loadArenaMatchVideoFromIdb,
  loadArenaState,
  loadArenaStateFromIdb,
  saveArenaMatchVideoToIdb,
  saveArenaState,
  scoreUserTakeForArena,
  submitPlayerPerformance,
  swapPlayerTeam,
  type ArenaFormat,
  type ArenaLeaderboardEntry,
  type ArenaMatch,
  type ArenaRealtimeTransport,
  type ArenaState,
  type ArenaTeamId,
  type ArenaVoteReceipt,
} from '../services/arenaService';
import {
  castOnlineArenaVote,
  createOnlineArenaRoom,
  fetchOnlineArenaLeaderboard,
  fetchOnlineArenaRooms,
  finalizeOnlineArenaMatch,
  joinOnlineArenaRoomByCode,
  openOnlineVoting,
  probeOnlineArenaStatus,
  startOnlineRound,
  subscribeOnlineArenaChanges,
  swapOnlinePlayerTeam,
  uploadAndSubmitOnlineTake,
} from '../services/arenaSupabaseService';

interface ArenaCurrentUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface ArenaViewProps {
  uiLanguage: string;
  storedRecordings: StoredRecordingEntry[];
  userSummary: {
    totalXp: number;
    avgScore: number;
    totalRecordings: number;
  };
  initialRoomCode?: string;
  onAwardXp?: (amount: number) => void;
  currentUser?: ArenaCurrentUser | null;
  onOpenAuth?: () => void;
}

type ArenaSubView = 'lobbies' | 'stage' | 'leaderboard';
type ArenaMode = 'offline' | 'online';

export const ArenaView: React.FC<ArenaViewProps> = React.memo(({
  uiLanguage,
  storedRecordings,
  userSummary,
  initialRoomCode,
  onAwardXp,
  currentUser = null,
  onOpenAuth,
}) => {
  const t = useMemo(() => getUiStrings(uiLanguage), [uiLanguage]);
  const {
    pageTypo,
    lobbiesAsideTypo,
    activeMatchTypo,
    teamATypo,
    teamBTypo,
    boothTypo,
    stageShowcaseTypo,
    scoreboardTypo,
    votingTypo,
    rankBannerTypo,
    rulesTypo,
  } = useMemo(
    () => ({
      pageTypo: getPageTypography('arena'),
      lobbiesAsideTypo: getCardTypography('arena', 0),
      activeMatchTypo: getCardTypography('arena', 1),
      teamATypo: getCardTypography('arena', 2),
      teamBTypo: getCardTypography('arena', 3),
      boothTypo: getCardTypography('arena', 4),
      stageShowcaseTypo: getCardTypography('arena', 5),
      scoreboardTypo: getCardTypography('arena', 6),
      votingTypo: getCardTypography('arena', 7),
      rankBannerTypo: getCardTypography('arena', 8),
      rulesTypo: getCardTypography('arena', 9),
    }),
    [],
  );
  const [arenaState, setArenaState] = useState<ArenaState>(() => loadArenaState());
  const [arenaMode, setArenaMode] = useState<ArenaMode>('offline');
  const [onlineStatus, setOnlineStatus] = useState<{
    probed: boolean;
    configured: boolean;
    schemaReady: boolean;
    reason?: string;
  }>({probed: false, configured: false, schemaReady: false});
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineMatches, setOnlineMatches] = useState<ArenaMatch[]>([]);
  const [onlineActiveMatchId, setOnlineActiveMatchId] = useState<string>('');
  const [onlineVotedMap, setOnlineVotedMap] = useState<Record<string, ArenaVoteReceipt>>({});
  const [onlineLeaderboard, setOnlineLeaderboard] = useState<ArenaLeaderboardEntry[]>([]);
  const [onlineUserEntry, setOnlineUserEntry] = useState<ArenaLeaderboardEntry | null>(null);
  const [roomOnlineCount, setRoomOnlineCount] = useState(0);
  const [attachedVideos, setAttachedVideos] = useState<Record<string, {url: string; fileName: string}>>({});
  const stageAudioElRef = useRef<HTMLAudioElement | null>(null);
  const attachedVideosRef = useRef<Record<string, {url: string; fileName: string}>>({});
  const [subView, setSubView] = useState<ArenaSubView>('lobbies');
  const [formatFilter, setFormatFilter] = useState<ArenaFormat | 'all'>('all');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [statusBanner, setStatusBanner] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Create room modal/panel state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newRoomTitle, setNewRoomTitle] = useState('Midnight Studio Clash');
  const [newRoomFormat, setNewRoomFormat] = useState<ArenaFormat>('2v2');
  const [newRoomGenre, setNewRoomGenre] = useState(VOICE_GENRES[0]?.name || 'Anime & Character Dubbing');
  const [newRoomLanguage, setNewRoomLanguage] = useState(uiLanguage || 'English');
  const [newRoomTimer, setNewRoomTimer] = useState(90);
  const [newRoomScript, setNewRoomScript] = useState(
    'HERO: Stand your ground — hold every syllable cleanly under pressure!\nRIVAL: Let us hear if your breath lasts to the final beat!',
  );
  const [newRoomFillBots, setNewRoomFillBots] = useState(true);

  // Handle customization
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleDraft, setHandleDraft] = useState(arenaState.localUserHandle);

  // Arena Live Recording & Submission State
  const [isRecordingTake, setIsRecordingTake] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [selectedStudioTakeId, setSelectedStudioTakeId] = useState('');
  const [isScoringTake, setIsScoringTake] = useState(false);
  const arenaScoreSim = useCosmicSimulation(
    isScoringTake,
    false,
    statusBanner?.type === 'err',
  );

  // Match Stage Player State
  const [playingTeam, setPlayingTeam] = useState<ArenaTeamId | null>(null);
  const [stageAudioKind, setStageAudioKind] = useState<'real_remote' | 'real_local' | 'bot_synth' | 'empty' | null>(null);
  const [stageProgressSec, setStageProgressSec] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  // Leaderboard Filters
  const [lbScope, setLbScope] = useState<'global' | 'seasonal' | 'solo_1v1' | 'squads'>('global');
  const [lbSearch, setLbSearch] = useState('');
  const deferredLbSearch = useDeferredValue(lbSearch);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const roundTimerRef = useRef<number | null>(null);
  const stageRafRef = useRef<number | null>(null);
  const stageProgressRef = useRef<number>(0);
  const playingTeamRef = useRef<ArenaTeamId | null>(null);
  const stageAudioCtxRef = useRef<AudioContext | null>(null);
  const stageAnalyserRef = useRef<AnalyserNode | null>(null);
  const stageFreqBufRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const localTransportRef = useRef<ArenaRealtimeTransport | null>(null);

  // Hydrate newer state from IndexedDB on mount and handle invite code deep-links
  useEffect(() => {
    let cancelled = false;
    void loadArenaStateFromIdb().then((idbState) => {
      if (cancelled || !idbState) return;
      setArenaState((prev) => {
        // Merge only if IDB has at least as many matches/points
        if (idbState.localArenaPoints >= prev.localArenaPoints && idbState.matches?.length > 0) {
          return idbState;
        }
        return prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (initialRoomCode && initialRoomCode.trim()) {
      setArenaState((prev) => {
        const res = joinArenaRoomByCode(prev, initialRoomCode);
        if (res.ok) {
          saveArenaState(res.state);
          return res.state;
        }
        return prev;
      });
      setSubView('lobbies');
    }
  }, [initialRoomCode]);

  // Commit helper handles offline BroadcastChannel persistence & sync

  const commitState = useCallback((next: ArenaState, broadcastMatch?: ArenaMatch) => {
    setArenaState(next);
    saveArenaState(next);
    if (broadcastMatch && localTransportRef.current) {
      localTransportRef.current.broadcastMatchState(broadcastMatch);
    }
  }, []);

  const onlineUserHandle = useMemo(() => {
    const meta = currentUser?.user_metadata;
    const fromMeta =
      (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta?.name === 'string' && meta.name.trim()) ||
      '';
    if (fromMeta) return fromMeta.slice(0, 22);
    if (currentUser?.email) return currentUser.email.split('@')[0].slice(0, 22);
    return arenaState.localUserHandle;
  }, [currentUser, arenaState.localUserHandle]);

  const refreshOnlineArena = useCallback(async () => {
    setOnlineLoading(true);
    try {
      const [roomsRes, lbRes] = await Promise.all([
        fetchOnlineArenaRooms(currentUser?.id),
        fetchOnlineArenaLeaderboard(currentUser?.id, deferredLbSearch),
      ]);
      if (roomsRes.ok) {
        setOnlineMatches(roomsRes.matches);
        setOnlineVotedMap(roomsRes.votedMatchMap);
        setOnlineActiveMatchId((prev) =>
          prev && roomsRes.matches.some((m) => m.id === prev)
            ? prev
            : roomsRes.matches[0]?.id || '',
        );
      }
      if (lbRes.ok) {
        setOnlineLeaderboard(lbRes.entries);
        setOnlineUserEntry(lbRes.currentUserEntry);
      }
    } finally {
      setOnlineLoading(false);
    }
  }, [currentUser?.id, deferredLbSearch]);

  // Probe Supabase Online Arena schema once on mount (auto-switch when live schema is ready)
  useEffect(() => {
    let cancelled = false;
    void probeOnlineArenaStatus().then((probe) => {
      if (cancelled) return;
      setOnlineStatus({probed: true, ...probe});
      if (probe.configured && probe.schemaReady) {
        setArenaMode('online');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load & subscribe to live Supabase Realtime updates when Online mode is active
  useEffect(() => {
    if (arenaMode !== 'online' || !onlineStatus.schemaReady) return;
    void refreshOnlineArena();
    const unsub = subscribeOnlineArenaChanges(() => {
      void refreshOnlineArena();
    });
    return unsub;
  }, [arenaMode, onlineStatus.schemaReady, refreshOnlineArena]);

  const isOnline = arenaMode === 'online' && onlineStatus.schemaReady;
  const activeMatchesPool = isOnline ? onlineMatches : arenaState.matches;
  const effectiveUserId = isOnline && currentUser?.id ? currentUser.id : arenaState.localUserId;

  // Bind BroadcastChannel strictly inside explicit Solo Sparring (Offline) mode
  useEffect(() => {
    if (isOnline) return;
    if (!localTransportRef.current) {
      localTransportRef.current = createLocalBroadcastTransport();
    }
    const transport = localTransportRef.current;
    const unsub = transport.onRemoteMatchUpdate((remoteMatch) => {
      setArenaState((prev) => {
        const exists = prev.matches.some((m) => m.id === remoteMatch.id);
        const nextMatches = exists
          ? prev.matches.map((m) => (m.id === remoteMatch.id ? remoteMatch : m))
          : [remoteMatch, ...prev.matches];
        return {...prev, matches: nextMatches};
      });
    });
    return unsub;
  }, [isOnline]);

  const activeMatch = useMemo(() => {
    const targetId = isOnline ? onlineActiveMatchId : arenaState.activeMatchId;
    return (
      activeMatchesPool.find((m) => m.id === targetId) ||
      activeMatchesPool[0]
    );
  }, [isOnline, onlineActiveMatchId, arenaState.activeMatchId, activeMatchesPool]);

  const effectiveVideoUrl = activeMatch
    ? attachedVideos[activeMatch.id]?.url || activeMatch.customVideoUrl
    : undefined;

  // Connect room-scoped Supabase Realtime + Presence transport in Live Online mode
  useEffect(() => {
    if (!isOnline || !activeMatch?.roomCode) {
      setRoomOnlineCount(0);
      return;
    }
    const transport = createSupabaseRealtimeTransport({
      currentUserId: currentUser?.id || null,
      displayName: onlineUserHandle,
      onPresenceChange: (count) => {
        setRoomOnlineCount(count);
      },
    });
    const unsubUpdate = transport.onRemoteMatchUpdate((remoteMatch) => {
      setOnlineMatches((prev) => {
        const exists = prev.some((m) => m.id === remoteMatch.id);
        return exists
          ? prev.map((m) => (m.id === remoteMatch.id ? remoteMatch : m))
          : [remoteMatch, ...prev];
      });
    });
    const disconnect = transport.connectRoom(activeMatch.roomCode);
    return () => {
      unsubUpdate();
      disconnect();
    };
  }, [isOnline, activeMatch?.roomCode, currentUser?.id, onlineUserHandle]);

  // Rehydrate attached local match video blob from IndexedDB on mount/switch
  useEffect(() => {
    const matchId = activeMatch?.id;
    if (!matchId || attachedVideosRef.current[matchId]) return;
    let cancelled = false;
    void loadArenaMatchVideoFromIdb(matchId).then((saved) => {
      if (cancelled || !saved) return;
      const url = URL.createObjectURL(saved.blob);
      attachedVideosRef.current = {
        ...attachedVideosRef.current,
        [matchId]: {url, fileName: saved.fileName},
      };
      setAttachedVideos((prev) => ({
        ...prev,
        [matchId]: {url, fileName: saved.fileName},
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [activeMatch?.id]);

  // Revoke any cached object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(attachedVideosRef.current).forEach((entry) => {
        URL.revokeObjectURL(entry.url);
      });
    };
  }, []);

  const filteredMatches = useMemo(() => {
    if (formatFilter === 'all') return activeMatchesPool;
    return activeMatchesPool.filter((m) => m.format === formatFilter);
  }, [activeMatchesPool, formatFilter]);

  const activeHybrid = useMemo(
    () => (activeMatch ? computeMatchWinner(activeMatch) : null),
    [activeMatch],
  );

  const localSlotInActive = useMemo(
    () =>
      activeMatch?.players.find(
        (p) => p.isLocalUser || p.id === effectiveUserId,
      ),
    [activeMatch, effectiveUserId],
  );

  const {entries: offlineLeaderboardEntries, currentUserEntry: offlineUserEntry} = useMemo(
    () =>
      buildArenaLeaderboard(arenaState, userSummary, {
        scope: lbScope,
        search: deferredLbSearch,
      }),
    [
      arenaState.localUserHandle,
      arenaState.localSquadTag,
      arenaState.localArenaPoints,
      arenaState.localWins,
      arenaState.localMatches,
      userSummary,
      lbScope,
      deferredLbSearch,
    ],
  );

  const leaderboardEntries = isOnline ? onlineLeaderboard : offlineLeaderboardEntries;
  const currentUserEntry = useMemo(() => {
    if (isOnline && onlineUserEntry) return onlineUserEntry;
    if (isOnline) {
      return {
        ...offlineUserEntry,
        rank: 0,
        handle: onlineUserHandle,
        arenaPoints: 0,
        wins: 0,
        matches: 0,
        winRate: 0,
        isLocalUser: true,
      };
    }
    return offlineUserEntry;
  }, [isOnline, onlineUserEntry, onlineUserHandle, offlineUserEntry]);

  // Live Round Countdown Ticker when match.status === 'live'
  useEffect(() => {
    if (roundTimerRef.current) {
      window.clearInterval(roundTimerRef.current);
      roundTimerRef.current = null;
    }
    if (!activeMatch || activeMatch.status !== 'live') return;

    roundTimerRef.current = window.setInterval(() => {
      if (document.documentElement.dataset.vfTransitioning === 'true') return;
      setArenaState((prev) => {
        const cur = prev.matches.find((m) => m.id === prev.activeMatchId);
        if (!cur || cur.status !== 'live') return prev;
        const nextLeft = Math.max(0, cur.currentRoundSecLeft - 1);
        const nextStatus = nextLeft === 0 ? 'voting' : 'live';
        const nextMatch: ArenaMatch = {
          ...cur,
          currentRoundSecLeft: nextLeft,
          status: nextStatus,
          winnerTeam: nextStatus === 'voting' ? computeMatchWinner(cur).winnerTeam : cur.winnerTeam,
        };
        const nextState = {
          ...prev,
          matches: prev.matches.map((m) => (m.id === cur.id ? nextMatch : m)),
        };
        if (nextLeft === 0) saveArenaState(nextState);
        return nextState;
      });
    }, 1000);

    return () => {
      if (roundTimerRef.current) {
        window.clearInterval(roundTimerRef.current);
        roundTimerRef.current = null;
      }
    };
  }, [activeMatch?.id, activeMatch?.status]);

  // Cleanup recording / stage playback audio on unmount
  const stopStagePlayback = useCallback(() => {
    if (stageRafRef.current) {
      cancelAnimationFrame(stageRafRef.current);
      stageRafRef.current = null;
    }
    playingTeamRef.current = null;
    stageProgressRef.current = 0;
    stageAnalyserRef.current = null;
    stageFreqBufRef.current = null;
    if (stageAudioCtxRef.current && stageAudioCtxRef.current.state !== 'closed') {
      void stageAudioCtxRef.current.close();
      stageAudioCtxRef.current = null;
    }
    if (stageAudioElRef.current) {
      stageAudioElRef.current.pause();
      stageAudioElRef.current = null;
    }
    if (stageVideoRef.current && !stageVideoRef.current.paused) {
      stageVideoRef.current.pause();
    }
    setPlayingTeam(null);
    setStageAudioKind(null);
    setStageProgressSec(0);
  }, []);

  useEffect(() => {
    return () => {
      stopStagePlayback();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [stopStagePlayback]);

  useEffect(() => {
    cosmicAudio.setMicRecordingActive(isRecordingTake);
    return () => {
      cosmicAudio.setMicRecordingActive(false);
    };
  }, [isRecordingTake]);

  const drawStageFrame = useCallback(
    (progressSec: number, activeTeam: ArenaTeamId | null) => {
      if (subView !== 'stage' || !activeMatch || effectiveVideoUrl) return;
      const canvas = stageCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#090C12');
      bg.addColorStop(1, '#11151E');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const activePlayers = activeMatch.players.filter((p) =>
        activeTeam ? p.team === activeTeam : true,
      );
      const activeLead =
        activePlayers[Math.floor(progressSec / 2.2) % Math.max(1, activePlayers.length)];

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const barCount = 36;
      const barGap = 6;
      const barWidth = (w - 120 - barGap * (barCount - 1)) / barCount;
      const centerY = h * 0.52;

      const analyser = stageAnalyserRef.current;
      const freqBuf = stageFreqBufRef.current;
      if (activeTeam && analyser && freqBuf) {
        analyser.getByteFrequencyData(freqBuf);
      }

      for (let i = 0; i < barCount; i++) {
        let amp = 8;
        if (activeTeam && analyser && freqBuf && freqBuf.length > 0) {
          const binIdx = Math.min(freqBuf.length - 1, Math.floor((i / barCount) * (freqBuf.length * 0.75)));
          const norm = freqBuf[binIdx] / 255;
          amp = 10 + norm * 92;
        }
        const isTeamA = activeTeam === 'A' || (!activeTeam && i < barCount / 2);
        ctx.fillStyle = isTeamA ? 'rgba(245, 158, 11, 0.85)' : 'rgba(52, 211, 153, 0.82)';
        const x = 60 + i * (barWidth + barGap);
        ctx.beginPath();
        ctx.roundRect(x, centerY - amp / 2, barWidth, amp, 3);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(17, 21, 30, 0.88)';
      ctx.fillRect(24, 20, w - 48, 44);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.strokeRect(24, 20, w - 48, 44);

      ctx.font = '700 14px "Oswald", "Montserrat", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(
        `${activeMatch.title} · ${activeMatch.format.toUpperCase()} Showcase`,
        40,
        47,
      );

      ctx.font = '700 13px "Montserrat", sans-serif';
      ctx.fillStyle = activeTeam === 'B' ? '#34D399' : '#FBBF24';
      const labelRight = activeTeam
        ? `TEAM ${activeTeam} · ${progressSec.toFixed(1)}s`
        : `READY · ${activeMatch.videoDurationSec}s CLIP`;
      const mWidth = ctx.measureText(labelRight).width;
      ctx.fillText(labelRight, w - 40 - mWidth, 47);

      const lineText =
        activeLead?.lineDelivered ||
        activeMatch.sceneScript.split('\n')[0] ||
        activeMatch.promptTitle;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.beginPath();
      ctx.roundRect(40, h - 88, w - 80, 62, 8);
      ctx.fill();

      ctx.font = '700 13px "Montserrat", sans-serif';
      ctx.fillStyle = activeLead?.team === 'B' ? '#34D399' : '#FBBF24';
      ctx.fillText(
        activeLead
          ? `Team ${activeLead.team} · ${activeLead.handle} (${activeLead.aiScore?.overall ?? '--'} AI)`
          : 'Arena Showcase',
        58,
        h - 64,
      );

      ctx.font = '500 15px "Playfair Display", "Raleway", serif';
      ctx.fillStyle = '#FFFFFF';
      const clippedLine = lineText.length > 74 ? `${lineText.slice(0, 71)}...` : lineText;
      ctx.fillText(clippedLine, 58, h - 40);
    },
    [subView, activeMatch, effectiveVideoUrl],
  );

  // Draw static stage frame when paused/opened, and run rAF loop only while playingTeam is active
  useEffect(() => {
    drawStageFrame(stageProgressRef.current, playingTeam);
  }, [drawStageFrame, playingTeam]);

  // Play real team audio (user's AudioBuffer if available, else WebAudio formant showcase voice)
  const handlePlayTeamStage = async (team: ArenaTeamId) => {
    if (!activeMatch) return;
    if (playingTeam === team) {
      stopStagePlayback();
      return;
    }
    stopStagePlayback();

    playingTeamRef.current = team;
    stageProgressRef.current = 0;
    setPlayingTeam(team);
    setStageProgressSec(0);

    // Sync custom uploaded video element if attached
    if (stageVideoRef.current && effectiveVideoUrl) {
      stageVideoRef.current.currentTime = 0;
      void stageVideoRef.current.play().catch(() => {});
    }

    const teamPlayers = activeMatch.players.filter((p) => p.team === team);
    const remoteAudioSlot = teamPlayers.find((p) => p.audioUrl);
    const localSubmitted = teamPlayers.find((p) => p.isLocalUser && p.takeId);
    const matchingRec = localSubmitted?.takeId
      ? storedRecordings.find((r) => r.id === localSubmitted.takeId)
      : undefined;

    if (remoteAudioSlot?.audioUrl) {
      setStageAudioKind('real_remote');
    } else if (matchingRec && (matchingRec.audioBlob || matchingRec.audioBase64)) {
      setStageAudioKind('real_local');
    } else if (teamPlayers.some((p) => p.isSparringBot)) {
      setStageAudioKind('bot_synth');
    } else {
      setStageAudioKind('empty');
    }

    try {
      const ctx = new AudioContext();
      stageAudioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(ctx.destination);
      stageAnalyserRef.current = analyser;
      stageFreqBufRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      if (remoteAudioSlot?.audioUrl) {
        try {
          const resp = await fetch(remoteAudioSlot.audioUrl);
          if (!resp.ok) throw new Error('Audio fetch failed');
          const ab = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(ab.slice(0));
          const src = ctx.createBufferSource();
          src.buffer = decoded;
          src.connect(analyser);
          src.start();
        } catch {
          const el = new Audio(remoteAudioSlot.audioUrl);
          stageAudioElRef.current = el;
          void el.play().catch(() => {});
        }
      } else if (matchingRec && (matchingRec.audioBlob || matchingRec.audioBase64)) {
        const ab = matchingRec.audioBlob
          ? await matchingRec.audioBlob.arrayBuffer()
          : (base64ToBytes(matchingRec.audioBase64 || '').buffer as ArrayBuffer);
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(analyser);
        src.start();
      } else if (teamPlayers.some((p) => p.isSparringBot)) {
        // Expressive multi-syllable WebAudio showcase cadence strictly for offline sparring bots
        const leadPitch = teamPlayers[0]?.synthPitchHz || (team === 'A' ? 145 : 172);
        const now = ctx.currentTime;
        const phrases = [0, 0.45, 0.9, 1.5, 2.0, 2.55, 3.2, 3.85];
        phrases.forEach((offsetSec, idx) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          const f0 = leadPitch * (1 + Math.sin(idx * 0.9) * 0.14);
          osc.frequency.setValueAtTime(f0, now + offsetSec);
          osc.frequency.linearRampToValueAtTime(f0 * 1.08, now + offsetSec + 0.18);
          osc.frequency.linearRampToValueAtTime(f0 * 0.92, now + offsetSec + 0.36);

          filter.type = 'bandpass';
          filter.frequency.value = team === 'A' ? 780 : 980;
          filter.Q.value = 3.2;

          gain.gain.setValueAtTime(0.0001, now + offsetSec);
          gain.gain.exponentialRampToValueAtTime(0.11, now + offsetSec + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offsetSec + 0.38);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(analyser);
          osc.start(now + offsetSec);
          osc.stop(now + offsetSec + 0.4);
        });
      }
    } catch {
      // Visual stage still advances smoothly even if WebAudio blocked
    }

    const totalDur = Math.max(5, Math.min(20, activeMatch.videoDurationSec || 10));
    const startTs = performance.now();
    let lastUiSync = 0;

    const animateStage = (nowTs: number) => {
      if (playingTeamRef.current !== team) return;
      if (document.documentElement.dataset.vfTransitioning === 'true') {
        stageRafRef.current = requestAnimationFrame(animateStage);
        return;
      }
      const elapsed = (nowTs - startTs) / 1000;
      if (elapsed >= totalDur) {
        stopStagePlayback();
        return;
      }
      stageProgressRef.current = elapsed;
      drawStageFrame(elapsed, team);
      if (nowTs - lastUiSync >= 200) {
        lastUiSync = nowTs;
        setStageProgressSec(elapsed);
      }
      stageRafRef.current = requestAnimationFrame(animateStage);
    };

    stageRafRef.current = requestAnimationFrame(animateStage);
  };

  // Create Custom Room Handler (Online Supabase or Offline Local)
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newRoomTitle.trim();
    if (cleanTitle.length < 3) {
      setStatusBanner({
        type: 'err',
        text: 'Please enter a room name (at least 3 characters) before launching a battle room.',
      });
      return;
    }

    if (isOnline) {
      if (!currentUser?.id) {
        setStatusBanner({type: 'err', text: 'Sign in with Google / account to create a live online room.'});
        onOpenAuth?.();
        return;
      }
      const res = await createOnlineArenaRoom(
        {
          title: cleanTitle,
          format: newRoomFormat,
          promptTitle: `${newRoomGenre} Challenge`,
          sceneScript: newRoomScript,
          sceneGenre: newRoomGenre,
          targetLanguage: newRoomLanguage,
          roundTimerSec: newRoomTimer,
        },
        currentUser.id,
        onlineUserHandle,
      );
      if (!res.ok) {
        setStatusBanner({type: 'err', text: res.reason || 'Failed to create online room.'});
        return;
      }
      setShowCreateForm(false);
      await refreshOnlineArena();
      if (res.roomId) setOnlineActiveMatchId(res.roomId);
      setStatusBanner({
        type: 'ok',
        text: `Live online room "${cleanTitle}" created! Share Invite Code: ${res.roomCode} across any device.`,
      });
      onAwardXp?.(15);
      return;
    }

    const {state: nextState, createdMatch} = createArenaRoom(arenaState, {
      title: cleanTitle,
      format: newRoomFormat,
      promptTitle: `${newRoomGenre} Challenge`,
      sceneScript: newRoomScript,
      sceneGenre: newRoomGenre,
      targetLanguage: newRoomLanguage,
      roundTimerSec: newRoomTimer,
      fillSparringBots: newRoomFillBots,
    });
    commitState(nextState, createdMatch);
    setShowCreateForm(false);
    setStatusBanner({
      type: 'ok',
      text: `Created offline ${createdMatch.format.toUpperCase()} room "${createdMatch.title}" (Code: ${createdMatch.roomCode}).`,
    });
    onAwardXp?.(15);
  };

  // Join by Room Code (Online Supabase or Offline Local)
  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOnline) {
      const res = await joinOnlineArenaRoomByCode(joinCodeInput, currentUser?.id || '', onlineUserHandle);
      if (!res.ok) {
        setStatusBanner({type: 'err', text: res.reason || 'Could not join online room.'});
        return;
      }
      await refreshOnlineArena();
      if (res.matchId) setOnlineActiveMatchId(res.matchId);
      setJoinCodeInput('');
      setStatusBanner({type: 'ok', text: res.reason || `Joined live online room ${joinCodeInput.toUpperCase()}!`});
      return;
    }
    const res = joinArenaRoomByCode(arenaState, joinCodeInput);
    if (!res.ok) {
      setStatusBanner({type: 'err', text: res.reason || 'Could not join room.'});
      return;
    }
    const joinedMatch = res.state.matches.find((m) => m.id === res.matchId);
    commitState(res.state, joinedMatch);
    setJoinCodeInput('');
    setStatusBanner({
      type: 'ok',
      text: res.reason || `Joined Arena room ${joinedMatch?.roomCode || ''}.`,
    });
  };

  // Copy Invite Link
  const handleCopyInviteLink = () => {
    if (!activeMatch) return;
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?arena=${activeMatch.roomCode}`
        : `https://voice-forge.in/?arena=${activeMatch.roomCode}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(base).catch(() => {});
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
    setStatusBanner({
      type: 'ok',
      text: `Copied invite link & code (${activeMatch.roomCode}) to clipboard.`,
    });
  };

  const scoreAndSubmitArenaAudio = async (
    ab: ArrayBuffer,
    meta: {
      takeId?: string;
      takeTitle: string;
      fallbackPitch?: number;
      audioBlob?: Blob;
      mimeType?: string;
      xp: number;
      formatSuccess: (s: ReturnType<typeof scoreUserTakeForArena>) => string;
    },
  ) => {
    if (!activeMatch) return;
    const ctx = new AudioContext();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(ab.slice(0));
    } finally {
      void ctx.close();
    }
    const ch0 = decoded.getChannelData(0);
    const audibility = inspectAudioBufferAudibility(ch0, decoded.sampleRate);
    if (!audibility.isUsable) {
      throw new Error(
        formatLocalizedStudioError(
          audibility.isTooShort ? 'short_audio' : 'silent_audio',
          uiLanguage,
        ),
      );
    }
    const diag = analyzeVocalPerformanceFrames(ch0, decoded.sampleRate);
    const aiScore = scoreUserTakeForArena(diag, {
      targetDurationSec: activeMatch.videoDurationSec,
      targetPitchHz: 155,
    });

    if (isOnline) {
      if (!currentUser?.id) {
        onOpenAuth?.();
        throw new Error('Sign in with Google / account first to upload & submit your take online.');
      }
      const uploadBlob =
        meta.audioBlob || new Blob([ab], {type: meta.mimeType || 'audio/webm'});
      const upRes = await uploadAndSubmitOnlineTake({
        match: activeMatch,
        userId: currentUser.id,
        handle: onlineUserHandle,
        audioBlob: uploadBlob,
        mimeType: meta.mimeType || uploadBlob.type || 'audio/webm',
        takeTitle: meta.takeTitle,
        durationSec: decoded.duration,
        pitchHz: diag.avgPitchHz || meta.fallbackPitch || 155,
        lineDelivered: activeMatch.sceneScript.split('\n')[0] || activeMatch.promptTitle,
        aiScore,
      });
      if (!upRes.ok) {
        throw new Error(upRes.reason || 'Failed to upload online Arena take.');
      }
      await refreshOnlineArena();
      setStatusBanner({type: 'ok', text: meta.formatSuccess(aiScore)});
      setSubView('stage');
      onAwardXp?.(meta.xp);
      return;
    }

    const updatedState = submitPlayerPerformance(arenaState, activeMatch.id, arenaState.localUserId, {
      takeId: meta.takeId,
      takeTitle: meta.takeTitle,
      audioDurationSec: decoded.duration,
      synthPitchHz: diag.avgPitchHz || meta.fallbackPitch || 155,
      lineDelivered: activeMatch.sceneScript.split('\n')[0] || activeMatch.promptTitle,
      aiScore,
    });
    const localBlobUrl = meta.audioBlob ? URL.createObjectURL(meta.audioBlob) : undefined;
    const patchedState = localBlobUrl
      ? {
          ...updatedState,
          matches: updatedState.matches.map((m) =>
            m.id === activeMatch.id
              ? {
                  ...m,
                  players: m.players.map((p) =>
                    p.isLocalUser ? {...p, audioUrl: localBlobUrl} : p,
                  ),
                }
              : m,
          ),
        }
      : updatedState;
    commitState(patchedState, patchedState.matches.find((m) => m.id === activeMatch.id));
    setStatusBanner({type: 'ok', text: meta.formatSuccess(aiScore)});
    setSubView('stage');
    onAwardXp?.(meta.xp);
  };

  // Live Mic Recording Inside Arena
  const handleStartArenaRecording = async () => {
    if (!activeMatch || isRecordingTake) return;
    setStatusBanner(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      const diag = inspectAndNormalizeMicStream(stream);
      console.info('[VoiceForge Arena Mic]', {
        trackCount: diag.trackCount,
        enabled: diag.enabled,
        readyState: diag.readyState,
        muted: diag.muted,
        deviceLabel: diag.deviceLabel,
      });
      if (!diag.hasActiveAudioTrack) {
        stream.getTracks().forEach((tr) => tr.stop());
        setStatusBanner({
          type: 'err',
          text: formatLocalizedStudioError(diag.issueCode || 'mic_unavailable', uiLanguage),
        });
        return;
      }
      micStreamRef.current = stream;
      audioChunksRef.current = [];

      const nextMatches = arenaState.matches.map((m) =>
        m.id === activeMatch.id
          ? {
              ...m,
              status: m.status === 'lobby' ? ('live' as const) : m.status,
              players: m.players.map((p) =>
                p.isLocalUser ? {...p, status: 'recording' as const, micMuted: false} : p,
              ),
            }
          : m,
      );
      commitState({...arenaState, matches: nextMatches});

      const mimeType = pickSupportedRecordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, {mimeType})
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        if (recTimerRef.current) {
          window.clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        stream.getTracks().forEach((tr) => tr.stop());
        micStreamRef.current = null;
        setIsRecordingTake(false);

        const blob = new Blob(audioChunksRef.current, {type: recorder.mimeType || 'audio/webm'});
        setIsScoringTake(true);
        try {
          await scoreAndSubmitArenaAudio(await blob.arrayBuffer(), {
            takeTitle: `${isOnline ? onlineUserHandle : arenaState.localUserHandle} Live Arena Take`,
            audioBlob: blob,
            mimeType: recorder.mimeType || 'audio/webm',
            xp: 30,
            formatSuccess: (aiScore) =>
              `${isOnline ? 'Uploaded & submitted live online!' : 'Live Arena take analyzed & submitted!'} AI Score: ${aiScore.overall}/100 (${aiScore.breakCount} vocal breaks).`,
          });
        } catch (err) {
          setStatusBanner({
            type: 'err',
            text:
              err instanceof Error && err.message
                ? err.message
                : formatLocalizedStudioError('decode_failed', uiLanguage),
          });
        } finally {
          setIsScoringTake(false);
        }
      };

      recorder.start();
      setIsRecordingTake(true);
      setRecordingSec(0);
      recTimerRef.current = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: formatLocalizedStudioError('mic_denied', uiLanguage),
      });
      void err;
    }
  };

  const handleStopArenaRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  // Submit Selected Saved Studio Recording into Arena Match
  const handleSubmitStudioTake = async () => {
    if (!activeMatch || !selectedStudioTakeId) {
      setStatusBanner({type: 'err', text: 'Select a saved Voice & Dub Forge Studio recording first.'});
      return;
    }
    const rec = storedRecordings.find((r) => r.id === selectedStudioTakeId);
    if (!rec) return;

    setIsScoringTake(true);
    setStatusBanner(null);
    try {
      const ab = rec.audioBlob
        ? await rec.audioBlob.arrayBuffer()
        : rec.audioBase64
          ? (base64ToBytes(rec.audioBase64).buffer as ArrayBuffer)
          : null;
      if (!ab) {
        setStatusBanner({type: 'err', text: 'Selected recording has no decodable audio payload.'});
        return;
      }
      await scoreAndSubmitArenaAudio(ab, {
        takeId: rec.id,
        takeTitle: rec.title,
        fallbackPitch: rec.avgPitchHz,
        audioBlob: rec.audioBlob || new Blob([ab], {type: rec.mimeType || 'audio/webm'}),
        mimeType: rec.mimeType || 'audio/webm',
        xp: 25,
        formatSuccess: (aiScore) =>
          `Submitted "${rec.title}"! AI Voice Recognition Score: ${aiScore.overall}/100 (Constancy ${aiScore.constancy}%, Breaks: ${aiScore.breakCount}).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text:
          err instanceof Error && err.message
            ? err.message
            : formatLocalizedStudioError('decode_failed', uiLanguage),
      });
    } finally {
      setIsScoringTake(false);
    }
  };

  // Attach Local Match Video to Showcase Stage (persisted in IndexedDB when <= 50 MB)
  const handleAttachMatchVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeMatch) return;
    const prevEntry = attachedVideosRef.current[activeMatch.id];
    if (prevEntry) URL.revokeObjectURL(prevEntry.url);
    const url = URL.createObjectURL(file);
    attachedVideosRef.current = {
      ...attachedVideosRef.current,
      [activeMatch.id]: {url, fileName: file.name},
    };
    setAttachedVideos((prev) => ({
      ...prev,
      [activeMatch.id]: {url, fileName: file.name},
    }));

    const persisted = await saveArenaMatchVideoToIdb(activeMatch.id, file, file.name);
    if (!isOnline) {
      const nextMatches = arenaState.matches.map((m) =>
        m.id === activeMatch.id
          ? {
              ...m,
              customVideoUrl: url,
              videoTrackTitle: file.name,
              videoFileName: file.name,
              videoNeedsReattach: !persisted,
            }
          : m,
      );
      commitState({...arenaState, matches: nextMatches});
    } else {
      setOnlineMatches((prev) =>
        prev.map((m) =>
          m.id === activeMatch.id
            ? {
                ...m,
                customVideoUrl: url,
                videoTrackTitle: file.name,
                videoFileName: file.name,
                videoNeedsReattach: !persisted,
              }
            : m,
        ),
      );
    }

    setStatusBanner({
      type: 'ok',
      text: persisted
        ? `Attached & cached match video "${file.name}" on this device.`
        : `Attached "${file.name}" for this session (over 50 MB, so you may need to re-attach it after refresh).`,
    });
    setSubView('stage');
  };

  // Vote Handler with Anti-Duplicate Guard (DB UNIQUE constraint in Online mode)
  const handleVoteForTeam = async (team: ArenaTeamId) => {
    if (!activeMatch) return;
    if (isOnline) {
      if (!currentUser?.id) {
        setStatusBanner({type: 'err', text: 'Sign in with Google / account to cast a verified online vote.'});
        onOpenAuth?.();
        return;
      }
      const res = await castOnlineArenaVote(activeMatch.id, team, currentUser.id);
      if (!res.ok) {
        setStatusBanner({type: 'err', text: res.reason || 'Vote failed.'});
        return;
      }
      await refreshOnlineArena();
      setStatusBanner({
        type: 'ok',
        text: `Verified vote saved for Team ${team} in Supabase!`,
      });
      onAwardXp?.(10);
      return;
    }
    const res = castArenaVote(arenaState, activeMatch.id, team, arenaState.localUserId);
    if (!res.ok) {
      setStatusBanner({type: 'err', text: res.reason || 'Vote failed.'});
      return;
    }
    const updatedMatch = res.state.matches.find((m) => m.id === activeMatch.id);
    commitState(res.state, updatedMatch);
    setStatusBanner({
      type: 'ok',
      text: `Vote recorded for Team ${team}! Hybrid winner recalculated (60% AI Voice + 40% Community Votes).`,
    });
    onAwardXp?.(10);
  };

  const userVoteReceipt = activeMatch
    ? (isOnline ? onlineVotedMap[activeMatch.id] : arenaState.votedMatchMap[activeMatch.id])
    : undefined;

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto pb-16 overflow-x-hidden">
      {/* Online Supabase Multiplayer vs Solo Sparring (Offline) Mode Switcher */}
      <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <strong className="font-bold text-amber-200">
            {isOnline
              ? 'Live Online Arena (Supabase Realtime + Presence)'
              : 'Solo Sparring (Offline)'}
          </strong>
          <p className="text-[11px] text-amber-100/85">
            {isOnline
              ? 'Real cross-device rooms, uploaded voice takes, DB-locked voting, live room presence, and SQL-ranked leaderboard.'
              : onlineStatus.probed && !onlineStatus.schemaReady
                ? onlineStatus.reason || 'Run supabase/arena_schema.sql in Supabase SQL Editor once to enable Live Online mode.'
                : 'Runs locally in your browser with AI sparring bots (synthesized preview tones). Switch to Live Online Arena for real multiplayer rooms.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-white/15 bg-[#090C12]/90 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setArenaMode('online')}
              className={`px-2.5 py-1 rounded-md font-bold transition ${
                isOnline ? 'bg-emerald-500 text-[#05070E]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Live Online Arena
            </button>
            <button
              type="button"
              onClick={() => setArenaMode('offline')}
              className={`px-2.5 py-1 rounded-md font-bold transition ${
                !isOnline ? 'bg-amber-400 text-[#05070E]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Solo Sparring (Offline)
            </button>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => void refreshOnlineArena()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200"
            >
              <RefreshCw className={`w-3 h-3 ${onlineLoading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          )}
          {!currentUser && onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1 rounded-lg bg-white text-slate-950 hover:bg-slate-200 px-3 py-1.5 text-[11px] font-extrabold"
            >
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Arena Header */}
      <SimpleStepStrip
        steps={[
          {num: 1, label: 'Create or Join Room', active: subView === 'lobbies'},
          {num: 2, label: 'Record or Upload Take'},
          {num: 3, label: 'Listen, Vote & Rank', active: subView !== 'lobbies'},
        ]}
        modeHint={isOnline ? 'Live Online' : 'Solo Sparring (Offline)'}
      />

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div className="vf-text-plate-compact space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className={`${pageTypo.kickerClass} font-bold`}>{arenaState.seasonTitle}</span>
            <span aria-hidden="true" className="vf-ink-light">·</span>
            <span className="vf-font-raleway vf-ink-light">
              {isOnline ? 'Live Online Multiplayer' : 'Solo Sparring (Offline)'}
            </span>
            <span aria-hidden="true" className="vf-ink-light">·</span>
            <span className={`${pageTypo.statClass} vf-ink-emerald font-bold`}>
              {isOnline && currentUserEntry.rank === 0
                ? 'Unranked (0 pts)'
                : `Your Rank #${currentUserEntry.rank} (${currentUserEntry.arenaPoints} pts)`}
            </span>
          </div>
          <h1 className={`${pageTypo.pageHeroClass} text-3xl sm:text-4xl font-bold`}>
            {isOnline ? 'Live Online Arena' : 'Solo Sparring (Offline)'}
          </h1>
          <p className={`${pageTypo.bodyClass} text-xs sm:text-sm leading-relaxed max-w-3xl`}>
            {isOnline
              ? 'Cross-device 1v1 to 8v8 voice battles · real Supabase audio uploads, DB-locked voting & SQL-ranked leaderboard'
              : t.arenaSubtitle ||
                'Offline 1v1 to 8v8 sparring battles · AI vocal scoring & local practice preview (bots use synthesized tones)'}
          </p>
        </div>

        {/* Profile Tag + Segmented Sub-View Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
          {editingHandle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = handleDraft.trim() || 'StudioPerformer';
                const nextMatches = arenaState.matches.map((m) => ({
                  ...m,
                  players: m.players.map((p) =>
                    p.isLocalUser ? {...p, handle: clean, avatarTag: clean.slice(0, 2).toUpperCase()} : p,
                  ),
                }));
                commitState({...arenaState, localUserHandle: clean, matches: nextMatches});
                setEditingHandle(false);
              }}
              className="flex items-center gap-1.5"
            >
              <label htmlFor="arena-handle-input" className="sr-only">
                Performer handle
              </label>
              <input
                id="arena-handle-input"
                name="arenaHandle"
                type="text"
                maxLength={22}
                value={handleDraft}
                onChange={(e) => setHandleDraft(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#11151E] px-2.5 py-1.5 text-xs text-slate-100 w-36"
              />
              <button
                type="submit"
                className="min-h-[34px] px-2.5 rounded-lg bg-amber-500 vf-ink-dark vf-font-montserrat text-xs font-extrabold"
              >
                Save
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setHandleDraft(arenaState.localUserHandle);
                setEditingHandle(true);
              }}
              className="min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#11151E] hover:border-slate-700 px-3 py-1.5 text-xs vf-ink-light whitespace-nowrap"
            >
              <span className="h-6 w-6 rounded bg-amber-500/20 text-amber-300 vf-font-montserrat font-extrabold flex items-center justify-center">
                {arenaState.localUserHandle.slice(0, 2).toUpperCase()}
              </span>
              <span className="vf-font-poppins font-semibold vf-ink-white">{arenaState.localUserHandle}</span>
              <span className="vf-ink-warm vf-font-montserrat font-bold">Edit</span>
            </button>
          )}

          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-lg border border-white/[0.08] vf-cosmic-subcard w-full sm:w-auto">
            <CosmicSceneBackdrop variant="arena_subnav_bar" />
            <Tactile3DButton
              type="button"
              icon="arena"
              iconSize="xs"
              variant={subView === 'lobbies' ? 'amber' : 'dark'}
              onClick={() => setSubView('lobbies')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <span>{t.arenaRoomsTab || 'Match Lobbies (1v1–8v8)'}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="film"
              iconSize="xs"
              variant={subView === 'stage' ? 'amber' : 'dark'}
              onClick={() => setSubView('stage')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <span>{t.arenaStageTab || 'Match Stage & Voting'}</span>
            </Tactile3DButton>
            <Tactile3DButton
              type="button"
              icon="progress"
              iconSize="xs"
              variant={subView === 'leaderboard' ? 'amber' : 'dark'}
              vfxTone="emerald"
              onClick={() => setSubView('leaderboard')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <span>{t.arenaLeaderboardTab || 'Leaderboard & Rewards'}</span>
            </Tactile3DButton>
          </div>
        </div>
      </div>

      <CosmicProcessSimulation
        active={isScoringTake}
        phase={arenaScoreSim.phase}
        theme="star_ignite"
        compact
        label="Auditing Arena Vocal Submission..."
        sublabel="Measuring pitch constancy, break avoidance, emotion energy & match sync"
      />

      {/* Feedback Banner */}
      {statusBanner && (
        <div
          role={statusBanner.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 text-xs sm:text-sm ${
            statusBanner.type === 'err'
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="Dismiss notification"
            className="p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-VIEW 1: DISCORD-STYLE SQUAD & BATTLE ROOM LOBBIES     */}
      {/* ========================================================= */}
      <div>
      {subView === 'lobbies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (4 cols): Discord Channel List + Join Code + Create Room */}
          <aside
            data-cosmic-theme="indigo-warp"
            className="lg:col-span-4 vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 space-y-4"
          >
            <CosmicSceneBackdrop variant="arena_lobbies_aside" />
            <div className="vf-text-plate-compact flex items-center justify-between gap-2">
              <h2 className={`${lobbiesAsideTypo.titleClass} text-base font-bold`}>
                {t.arenaLobbiesTitle || 'Match Lobbies'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs vf-font-montserrat font-extrabold vf-ink-dark whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showCreateForm ? (t.arenaCloseFormBtn || 'Close Form') : (t.arenaNewRoomBtn || 'New Room')}</span>
              </button>
            </div>

            {/* Format Filter Tabs */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-1 rounded-lg vf-cosmic-subcard border border-white/[0.08]">
              <CosmicSceneBackdrop variant="arena_filter_bar" />
              {(['all', '1v1', '2v2', '4v4', '8v8'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormatFilter(fmt)}
                  className={`flex-1 min-w-[46px] shrink-0 px-2.5 py-1.5 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    formatFilter === fmt
                      ? 'bg-slate-800 text-amber-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {fmt === 'all' ? 'All' : fmt.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Create Custom Room Drawer */}
            {showCreateForm && (
              <form
                onSubmit={handleCreateRoom}
                className="rounded-lg border border-amber-500/35 vf-cosmic-subcard p-3.5 space-y-3 text-xs"
              >
                <CosmicSceneBackdrop variant="arena_create_form" />
                <div className="font-semibold text-amber-300">Create Custom Battle Room</div>
                <div>
                  <label htmlFor="arena-new-room-title" className="block text-[11px] text-slate-400 mb-1">
                    Room Name
                  </label>
                  <input
                    id="arena-new-room-title"
                    name="newRoomTitle"
                    type="text"
                    required
                    value={newRoomTitle}
                    onChange={(e) => setNewRoomTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#11151E] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="arena-new-room-format" className="block text-[11px] text-slate-400 mb-1">
                      Match Format
                    </label>
                    <select
                      id="arena-new-room-format"
                      name="newRoomFormat"
                      value={newRoomFormat}
                      onChange={(e) => setNewRoomFormat(e.target.value as ArenaFormat)}
                      className="w-full rounded-lg border border-slate-700 bg-[#11151E] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="1v1">1v1 Solo Duel</option>
                      <option value="2v2">2v2 Duo Scene</option>
                      <option value="4v4">4v4 Squad Clash</option>
                      <option value="8v8">8v8 Grand Cast War</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="arena-new-room-timer" className="block text-[11px] text-slate-400 mb-1">
                      Round Timer
                    </label>
                    <select
                      id="arena-new-room-timer"
                      name="newRoomTimer"
                      value={newRoomTimer}
                      onChange={(e) => setNewRoomTimer(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-[#11151E] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value={60}>60 seconds</option>
                      <option value={90}>90 seconds</option>
                      <option value={120}>120 seconds</option>
                      <option value={180}>180 seconds</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="arena-new-room-genre" className="block text-[11px] text-slate-400 mb-1">
                      Scene Genre
                    </label>
                    <select
                      id="arena-new-room-genre"
                      name="newRoomGenre"
                      value={newRoomGenre}
                      onChange={(e) => setNewRoomGenre(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#11151E] px-2 py-1.5 text-xs text-slate-100"
                    >
                      {VOICE_GENRES.map((g) => (
                        <option key={g.id} value={g.name}>
                          {g.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="arena-new-room-lang" className="block text-[11px] text-slate-400 mb-1">
                      Language
                    </label>
                    <select
                      id="arena-new-room-lang"
                      name="newRoomLanguage"
                      value={newRoomLanguage}
                      onChange={(e) => setNewRoomLanguage(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#11151E] px-2 py-1.5 text-xs text-slate-100"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.name}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="arena-new-room-script" className="block text-[11px] text-slate-400 mb-1">
                    Challenge Prompt / Dialogue Lines
                  </label>
                  <textarea
                    id="arena-new-room-script"
                    name="newRoomScript"
                    rows={3}
                    value={newRoomScript}
                    onChange={(e) => setNewRoomScript(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#11151E] p-2 text-xs text-slate-100"
                  />
                </div>

                {!isOnline && (
                  <label htmlFor="arena-new-room-fill-bots" className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      id="arena-new-room-fill-bots"
                      name="fillSparringBots"
                      type="checkbox"
                      checked={newRoomFillBots}
                      onChange={(e) => setNewRoomFillBots(e.target.checked)}
                      className="rounded border-slate-700 bg-[#11151E] text-amber-500"
                    />
                    <span>Fill open squad seats with AI sparring bots (offline synth preview)</span>
                  </label>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-xs vf-font-montserrat font-extrabold vf-ink-dark"
                >
                  Launch {newRoomFormat.toUpperCase()} Battle Room
                </button>
              </form>
            )}

            {/* Join via Invite Code */}
            <form onSubmit={handleJoinByCode} className="flex gap-2">
              <label htmlFor="arena-join-code" className="sr-only">
                Join Arena room by invite code
              </label>
              <input
                id="arena-join-code"
                name="joinRoomCode"
                type="text"
                placeholder="Invite code (e.g. VF-8V8-999)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-[#090C12] px-2.5 py-2 text-xs text-slate-100 font-mono"
              />
              <button
                type="submit"
                className="min-h-[36px] px-3 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 text-xs font-semibold text-amber-300 whitespace-nowrap"
              >
                Join
              </button>
            </form>

            {/* Discord-style Room List */}
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {filteredMatches.map((m, idx) => {
                const isSelected = activeMatch?.id === m.id;
                const cap = ARENA_FORMAT_META[m.format].maxPlayers;
                const roomTypo = getCardTypography('arena', idx);
                const formatThemeMap: Record<ArenaFormat, CosmicThemeName> = {
                  '1v1': 'crimson-duel',
                  '2v2': 'solar-flare',
                  '4v4': 'violet-void',
                  '8v8': 'cyan-wave',
                };
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-cosmic-theme={formatThemeMap[m.format]}
                    onClick={() => {
                      if (isOnline) setOnlineActiveMatchId(m.id);
                      else commitState({...arenaState, activeMatchId: m.id});
                    }}
                    className={`w-full text-left rounded-lg border p-3 transition-colors vf-cosmic-subcard ${
                      isSelected
                        ? 'border-amber-500/75 bg-amber-500/12'
                        : 'border-white/[0.08] hover:border-sky-400/35'
                    }`}
                  >
                    <CosmicSceneBackdrop variant="arena_lobby_card" accentIndex={idx} />
                    <div className="vf-text-plate-compact">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`${roomTypo.titleClass} text-xs sm:text-sm font-bold leading-snug text-left break-words`}>
                        {m.title}
                      </span>
                      <span className={`${roomTypo.valueClass} vf-ink-warm text-[11px] shrink-0`}>
                        {m.format.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] vf-ink-light mt-1 vf-font-montserrat tabular-nums">
                      <span>{m.roomCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {m.players.length}/{cap} voices
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          m.status === 'voting'
                            ? 'vf-ink-emerald font-bold'
                            : m.status === 'live'
                              ? 'vf-ink-warm font-bold'
                              : 'vf-ink-light'
                        }
                      >
                        {m.status === 'lobby'
                          ? 'Open Lobby'
                          : m.status === 'live'
                            ? 'Live Round'
                            : m.status === 'voting'
                              ? 'Voting Live'
                              : 'Completed'}
                      </span>
                    </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Column (8 cols): Active Discord-Style Squad Lobby & Booth */}
          {activeMatch && (
            <div className="lg:col-span-8 space-y-6">
              {/* Room Info & Host Controls Bar */}
              <div
                data-cosmic-theme="crimson-duel"
                className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
              >
                <CosmicSceneBackdrop variant="arena_battle_collision" />
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="vf-text-plate-compact space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs vf-ink-light">
                      <span className={`${activeMatchTypo.kickerClass} font-bold`}>
                        {ARENA_FORMAT_META[activeMatch.format].label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeMatch.sceneGenre}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeMatch.targetLanguage}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`${activeMatchTypo.valueClass} vf-ink-warm`}>{activeMatch.roomCode}</span>
                    </div>
                    <h2 className={`${activeMatchTypo.titleClass} text-xl font-bold`}>
                      {activeMatch.title}
                    </h2>
                    <p className={`${activeMatchTypo.bodyClass} text-xs`}>
                      Host: {activeMatch.hostHandle} · Win Bonus +{ARENA_FORMAT_META[activeMatch.format].winPoints} Arena Pts
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isOnline && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-xs vf-font-montserrat tabular-nums font-bold text-emerald-300">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        <span>{roomOnlineCount} live in room</span>
                      </div>
                    )}
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#090C12] px-3 py-2 text-xs vf-font-montserrat tabular-nums font-bold vf-ink-warm">
                      <Timer className="w-3.5 h-3.5" />
                      <span>{activeMatch.currentRoundSecLeft}s</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyInviteLink}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                      <span>{copiedCode ? 'Copied Link' : 'Invite Link'}</span>
                    </button>

                    <Tactile3DButton
                      type="button"
                      icon="film"
                      iconSize="xs"
                      variant="amber"
                      onClick={() => setSubView('stage')}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs whitespace-nowrap"
                    >
                      <span>Open Stage &amp; Vote</span>
                    </Tactile3DButton>
                  </div>
                </div>

                {/* Host & Squad Quick Toolbar */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.07]">
                  {!localSlotInActive && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isOnline) {
                          void joinOnlineArenaRoomByCode(activeMatch.roomCode, currentUser?.id || '', onlineUserHandle).then(async (res) => {
                            if (res.ok) {
                              await refreshOnlineArena();
                              setStatusBanner({type: 'ok', text: res.reason || `Joined "${activeMatch.title}" online!`});
                            } else {
                              setStatusBanner({type: 'err', text: res.reason || 'Unable to join room.'});
                            }
                          });
                          return;
                        }
                        const res = joinArenaRoomByCode(arenaState, activeMatch.roomCode);
                        if (res.ok) {
                          commitState(res.state, res.state.matches.find((m) => m.id === activeMatch.id));
                          setStatusBanner({
                            type: 'ok',
                            text: res.reason || `Joined "${activeMatch.title}"!`,
                          });
                        } else {
                          setStatusBanner({
                            type: 'err',
                            text: res.reason || 'Unable to join this room right now.',
                          });
                        }
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs vf-font-montserrat font-extrabold vf-ink-dark"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Join Open Seat</span>
                    </button>
                  )}

                  {localSlotInActive && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (isOnline && currentUser?.id) {
                            void swapOnlinePlayerTeam(activeMatch, currentUser.id).then(async (res) => {
                              if (!res.ok) {
                                setStatusBanner({type: 'err', text: res.reason || 'Team swap blocked.'});
                                return;
                              }
                              await refreshOnlineArena();
                            });
                            return;
                          }
                          const res = swapPlayerTeam(arenaState, activeMatch.id, localSlotInActive.id);
                          if (!res.ok) {
                            setStatusBanner({type: 'err', text: res.reason || 'Team swap blocked.'});
                            return;
                          }
                          commitState(res.state, res.state.matches.find((m) => m.id === activeMatch.id));
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200"
                      >
                        <Users className="w-3.5 h-3.5 text-amber-400" />
                        <span>Swap to Team {localSlotInActive.team === 'A' ? 'B' : 'A'}</span>
                      </button>

                      {!isOnline && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextMatches = arenaState.matches.map((m) =>
                              m.id === activeMatch.id
                                ? {
                                    ...m,
                                    players: m.players.map((p) =>
                                      p.id === localSlotInActive.id
                                        ? {
                                            ...p,
                                            micMuted: !p.micMuted,
                                            status: !p.micMuted
                                              ? ('ready' as const)
                                              : ('mic_active' as const),
                                          }
                                        : p,
                                    ),
                                  }
                                : m,
                            );
                            commitState({...arenaState, matches: nextMatches});
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200"
                        >
                          {localSlotInActive.micMuted ? (
                            <MicOff className="w-3.5 h-3.5 text-red-400" />
                          ) : (
                            <Mic className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          <span>{localSlotInActive.micMuted ? 'Unmute Mic' : 'Mic Live'}</span>
                        </button>
                      )}
                    </>
                  )}

                  {!isOnline && activeMatch.players.length < ARENA_FORMAT_META[activeMatch.format].maxPlayers && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = fillOpenSeatsWithSparringSquad(arenaState, activeMatch.id);
                        commitState(next, next.matches.find((m) => m.id === activeMatch.id));
                        setStatusBanner({
                          type: 'ok',
                          text: `Filled all ${ARENA_FORMAT_META[activeMatch.format].maxPlayers} slots for ${activeMatch.format.toUpperCase()} squad battle.`,
                        });
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-amber-300"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Fill Open Seats ({activeMatch.format.toUpperCase()})</span>
                    </button>
                  )}

                  {isOnline && activeMatch.status !== 'completed' && currentUser?.id && (
                    <button
                      type="button"
                      onClick={() => {
                        void finalizeOnlineArenaMatch(activeMatch.id).then(async (res) => {
                          if (!res.ok) {
                            setStatusBanner({type: 'err', text: res.reason || 'Could not finalize match.'});
                            return;
                          }
                          await refreshOnlineArena();
                          setStatusBanner({
                            type: 'ok',
                            text: `Match finalized on Supabase! Winner: ${res.winnerTeam === 'draw' ? 'Draw' : `Team ${res.winnerTeam}`}. Points awarded.`,
                          });
                        });
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      <span>Finalize Match &amp; Award Points</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isOnline && (activeMatch.status === 'voting' || activeMatch.status === 'completed')}
                    onClick={() => {
                      if (isOnline) {
                        if (activeMatch.status === 'lobby') {
                          void startOnlineRound(activeMatch.id, activeMatch.roundTimerSec).then(async (res) => {
                            if (!res.ok) {
                              setStatusBanner({type: 'err', text: res.reason || 'Could not start online round.'});
                              return;
                            }
                            await refreshOnlineArena();
                            setStatusBanner({type: 'ok', text: 'Live round started! Submit your vocal take before time runs out.'});
                          });
                          return;
                        }
                        void openOnlineVoting(activeMatch.id).then(async (res) => {
                          if (!res.ok) {
                            setStatusBanner({type: 'err', text: res.reason || 'Could not advance room to voting.'});
                            return;
                          }
                          await refreshOnlineArena();
                          setStatusBanner({type: 'ok', text: 'Room advanced to Voting stage!'});
                        });
                        return;
                      }
                      const nextStatus =
                        activeMatch.status === 'lobby'
                          ? ('live' as const)
                          : activeMatch.status === 'live'
                            ? ('voting' as const)
                            : ('lobby' as const);
                      const nextMatches = arenaState.matches.map((m) =>
                        m.id === activeMatch.id
                          ? {
                              ...m,
                              status: nextStatus,
                              currentRoundSecLeft:
                                nextStatus === 'lobby' ? m.roundTimerSec : m.currentRoundSecLeft,
                            }
                          : m,
                      );
                      commitState({...arenaState, matches: nextMatches});
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 ml-auto disabled:opacity-40"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {activeMatch.status === 'lobby'
                        ? 'Start Live Round'
                        : activeMatch.status === 'live'
                          ? 'Advance to Voting'
                          : isOnline
                            ? activeMatch.status === 'completed'
                              ? 'Match Completed'
                              : 'Voting Active'
                            : 'Reopen Lobby'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Discord-Style Team A vs Team B Voice Channel Rosters (supports 1v1 up to 8v8) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(['A', 'B'] as const).map((teamId) => {
                  const capPerTeam = ARENA_FORMAT_META[activeMatch.format].teamSize;
                  const teamPlayers = activeMatch.players
                    .filter((p) => p.team === teamId)
                    .sort((a, b) => a.seatIndex - b.seatIndex);
                  const teamAvg =
                    teamId === 'A' ? activeHybrid?.teamA.aiAvg : activeHybrid?.teamB.aiAvg;

                  const teamTypo = teamId === 'A' ? teamATypo : teamBTypo;
                  return (
                    <div
                      key={teamId}
                      data-cosmic-theme={teamId === 'A' ? 'crimson-duel' : 'cyan-wave'}
                      className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-4 space-y-3"
                    >
                      <CosmicSceneBackdrop variant={teamId === 'A' ? 'arena_team_a' : 'arena_team_b'} />
                      <div className="vf-text-plate-compact flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`${teamTypo.titleClass} text-sm font-bold ${
                              teamId === 'A' ? 'vf-ink-warm' : 'vf-ink-emerald'
                            }`}
                          >
                            Team {teamId} Voice Channel
                          </span>
                          <span className={`${teamTypo.valueClass} text-xs vf-ink-light`}>
                            {teamPlayers.length}/{capPerTeam}
                          </span>
                        </div>
                        <span className={`${teamTypo.valueClass} text-xs vf-ink-white`}>
                          AI Avg: {teamAvg ? `${teamAvg}` : '--'}
                        </span>
                      </div>

                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {Array.from({length: capPerTeam}, (_, seatIdx) => {
                          const slot = teamPlayers.find((p) => p.seatIndex === seatIdx);
                          if (!slot) {
                            return (
                              <div
                                key={`empty-${teamId}-${seatIdx}`}
                                className="flex items-center justify-between rounded-lg border border-dashed border-sky-400/25 vf-cosmic-subcard px-3 py-2 text-xs text-slate-500"
                              >
                                <CosmicSceneBackdrop variant="arena_lobby_card" accentIndex={seatIdx + (teamId === 'A' ? 10 : 20)} />
                                <span>Seat {seatIdx + 1} · Open Voice Slot</span>
                                <span className="font-mono text-[11px]">Waiting</span>
                              </div>
                            );
                          }

                          const statusText =
                            slot.status === 'recording'
                              ? 'Recording Live'
                              : slot.status === 'mic_active'
                                ? 'Mic Active'
                                : slot.status === 'submitted'
                                  ? 'Take Submitted'
                                  : 'Ready';

                          return (
                            <div
                              key={slot.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs vf-cosmic-subcard ${
                                slot.isLocalUser
                                  ? 'border-amber-500/45 bg-amber-500/10'
                                  : 'border-white/[0.08]'
                              }`}
                            >
                              <CosmicSceneBackdrop variant="arena_lobby_card" accentIndex={seatIdx + (teamId === 'A' ? 10 : 20)} />
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`h-7 w-7 rounded-md font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                    teamId === 'A'
                                      ? 'bg-amber-500/15 text-amber-300'
                                      : 'bg-emerald-500/15 text-emerald-300'
                                  }`}
                                >
                                  {slot.avatarTag}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-100 leading-snug">
                                    <span className="break-words">{slot.handle}</span>
                                    {slot.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                                  </div>
                                  <div className="text-[11px] text-slate-400 leading-snug break-words">
                                    {statusText}
                                    <span aria-hidden="true"> · </span>
                                    <span className="font-mono tabular-nums">{slot.arenaPoints} pts</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {slot.aiScore ? (
                                  <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400">
                                    {slot.aiScore.overall}/100
                                  </span>
                                ) : slot.micMuted ? (
                                  <MicOff className="w-3.5 h-3.5 text-red-400" />
                                ) : (
                                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Performer Stage Submission Booth (Live Record, Saved Studio Take, or Match Video) */}
              <div
                data-cosmic-theme="gold-core"
                className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
              >
                <CosmicSceneBackdrop variant="arena_submission_booth" />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="vf-text-plate-compact">
                    <h3 className={`${boothTypo.titleClass} text-lg font-bold`}>
                      {t.arenaSubmitTitle || 'Submit Performance'}
                    </h3>
                    <p className={`${boothTypo.bodyClass} text-xs`}>
                      {t.arenaSubmitDesc || 'Perform the challenge prompt below via live mic or select a saved Studio take to compute your AI Voice Recognition score.'}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <input
                      ref={videoUploadInputRef}
                      id="arena-match-video-upload"
                      name="arenaMatchVideo"
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      aria-label="Upload match video clip"
                      onChange={handleAttachMatchVideo}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => videoUploadInputRef.current?.click()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span>{t.arenaAttachVideoBtn || 'Attach Stage Video (.MP4/.WebM)'}</span>
                    </button>
                  </div>
                </div>

                {!effectiveVideoUrl && activeMatch.videoNeedsReattach && (
                  <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    Re-attach video after refresh: &ldquo;{activeMatch.videoFileName || 'previous match clip'}&rdquo; was not cached across reload. Click Attach Stage Video to restore it.
                  </div>
                )}

                {/* Challenge Prompt Script */}
                <div className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5 text-xs">
                  <CosmicSceneBackdrop variant="arena_script_preview" />
                  <div className="vf-text-plate-compact vf-ink-white vf-font-poppins whitespace-pre-line leading-relaxed">
                    {activeMatch.sceneScript}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  {/* Option 1: Live Arena Mic Record */}
                  <div className="flex items-center gap-3">
                    {isRecordingTake ? (
                      <button
                        type="button"
                        onClick={handleStopArenaRecording}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-red-500 hover:bg-red-400 px-4 text-xs sm:text-sm font-bold text-white"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span className="font-mono tabular-nums">
                          {t.arenaStopScoreBtn || 'Stop & Score Take'} ({recordingSec}s)
                        </span>
                      </button>
                    ) : (
                      <Tactile3DButton
                        type="button"
                        icon="mic"
                        iconSize="xs"
                        variant="amber"
                        disabled={isScoringTake}
                        onClick={() => void handleStartArenaRecording()}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg px-4 text-xs sm:text-sm font-bold disabled:opacity-40"
                      >
                        <span>{isScoringTake ? 'Scoring Vocal Audio...' : (t.arenaRecordLiveBtn || 'Record Live Arena Take')}</span>
                      </Tactile3DButton>
                    )}
                  </div>

                  {/* Option 2: Submit Saved Studio Take */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <label htmlFor="arena-studio-take-select" className="sr-only">
                      Select saved Voice &amp; Dub Forge take to submit
                    </label>
                    <select
                      id="arena-studio-take-select"
                      name="arenaStudioTake"
                      value={selectedStudioTakeId}
                      onChange={(e) => setSelectedStudioTakeId(e.target.value)}
                      className="flex-1 min-w-0 max-w-full min-h-[42px] rounded-lg border border-slate-700 bg-[#090C12] px-3 text-xs text-slate-100 font-mono"
                    >
                      <option value="">
                        -- Or pick from {storedRecordings.length} Saved Studio Takes --
                      </option>
                      {storedRecordings.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.durationSec?.toFixed(1) || '0'}s)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!selectedStudioTakeId || isScoringTake}
                      onClick={() => void handleSubmitStudioTake()}
                      className="min-h-[42px] w-full sm:w-auto px-3.5 rounded-lg border border-slate-700 bg-[#090C12] hover:bg-slate-800 text-xs font-semibold text-amber-300 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      {t.arenaSubmitTakeBtn || 'Submit Take'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-VIEW 2: MATCH VIDEO SHOWCASE + HYBRID SCORING & VOTE  */}
      {/* ========================================================= */}
      {subView === 'stage' && activeMatch && activeHybrid && (
        <div className="space-y-6">
          {/* Quick Match Selector Strip */}
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {activeMatchesPool.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  stopStagePlayback();
                  if (isOnline) setOnlineActiveMatchId(m.id);
                  else commitState({...arenaState, activeMatchId: m.id});
                }}
                className={`min-h-[38px] shrink-0 px-3.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeMatch.id === m.id
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.07] bg-[#11151E] text-slate-400 hover:text-slate-100'
                }`}
              >
                {m.format.toUpperCase()} · {m.title}
              </button>
            ))}
          </div>

          {/* Main Stage Grid: Video Showcase (7 cols) + Hybrid Scoreboard & Voting (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left (7 cols): Match Performance Video + Team A / Team B Audio Switcher */}
            <div
              data-cosmic-theme="crimson-duel"
              className="lg:col-span-7 vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
            >
              <CosmicSceneBackdrop variant="arena_battle_collision" />
              <div className="vf-text-plate-compact flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className={`${stageShowcaseTypo.kickerClass} text-xs`}>
                    {activeMatch.format.toUpperCase()} Match Showcase · {activeMatch.videoTrackTitle}
                  </div>
                  <h2 className={`${stageShowcaseTypo.titleClass} text-xl font-bold`}>
                    {activeMatch.title}
                  </h2>
                </div>
                <span className={`${stageShowcaseTypo.valueClass} vf-ink-warm text-xs font-bold`}>
                  {activeMatch.status === 'completed'
                    ? 'Final Result Locked'
                    : activeMatch.status === 'voting'
                      ? 'Voting Open'
                      : 'Stage Preview'}
                </span>
              </div>

              {/* Video / Canvas Stage */}
              <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.07] bg-black">
                {effectiveVideoUrl ? (
                  <video
                    ref={stageVideoRef}
                    src={effectiveVideoUrl}
                    controls
                    playsInline
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <canvas
                    ref={stageCanvasRef}
                    width={960}
                    height={540}
                    className="h-full w-full object-contain"
                  />
                )}
              </div>

              {!effectiveVideoUrl && activeMatch.videoNeedsReattach && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  <span>
                    Re-attach video after refresh: &ldquo;{activeMatch.videoFileName || 'previous match clip'}&rdquo; isn&apos;t loaded in memory.
                  </span>
                  <button
                    type="button"
                    onClick={() => videoUploadInputRef.current?.click()}
                    className="underline font-bold shrink-0"
                  >
                    Re-attach
                  </button>
                </div>
              )}

              {stageAudioKind && playingTeam && (
                <div
                  className={`rounded-lg border px-3 py-2 text-[11px] font-semibold flex items-center gap-2 ${
                    stageAudioKind === 'bot_synth'
                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      : stageAudioKind === 'empty'
                        ? 'border-slate-600/60 bg-slate-800/70 text-slate-300'
                        : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {stageAudioKind === 'bot_synth'
                      ? 'Offline Bot Synth Preview — synthesized practice tone, not a real player recording.'
                      : stageAudioKind === 'empty'
                        ? `No audio recording submitted by Team ${playingTeam} yet.`
                        : `Playing Real Human Voice Recording (Team ${playingTeam})`}
                  </span>
                </div>
              )}

              {/* Stage Playback Controls (Compare Team A vs Team B Performance) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3.5">
                <CosmicSceneBackdrop variant="arena_score_panel" />
                <div className="flex flex-wrap items-center gap-2">
                  {(['A', 'B'] as const).map((tId) => {
                    const isPlayingTeam = playingTeam === tId;
                    const activeCls = tId === 'A' ? 'bg-amber-500 vf-ink-dark' : 'bg-emerald-500 vf-ink-dark';
                    const idleCls =
                      tId === 'A'
                        ? 'border border-amber-500/40 bg-amber-500/15 vf-ink-warm hover:bg-amber-500/25'
                        : 'border border-emerald-500/40 bg-emerald-500/15 vf-ink-emerald hover:bg-emerald-500/25';
                    return (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => void handlePlayTeamStage(tId)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs vf-font-montserrat font-extrabold whitespace-nowrap transition-colors ${
                          isPlayingTeam ? activeCls : idleCls
                        }`}
                      >
                        {isPlayingTeam ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlayingTeam ? `Pause Team ${tId}` : `Play Team ${tId}`}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="vf-text-plate-compact flex items-center gap-2 text-xs vf-font-montserrat tabular-nums vf-ink-white font-bold">
                  <Volume2 className="w-4 h-4 text-amber-400" />
                  <span>
                    {stageProgressSec.toFixed(1)}s / {activeMatch.videoDurationSec}s
                  </span>
                </div>
              </div>

              {/* Per-Performer AI Voice Recognition Roster Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {(['A', 'B'] as const).map((tId) => {
                  const list = activeMatch.players.filter((p) => p.team === tId && p.aiScore);
                  const auditTypo = tId === 'A' ? teamATypo : teamBTypo;
                  return (
                    <div key={tId} className="rounded-lg border border-white/[0.08] vf-cosmic-subcard p-3 space-y-2">
                      <CosmicSceneBackdrop variant="arena_score_panel" accentIndex={tId === 'A' ? 1 : 2} />
                      <div className="vf-text-plate-compact space-y-2">
                      <div
                        className={`${auditTypo.titleClass} text-sm font-bold ${
                          tId === 'A' ? 'vf-ink-warm' : 'vf-ink-emerald'
                        }`}
                      >
                        Team {tId} Performer AI Audits ({list.length})
                      </div>
                      {list.length === 0 ? (
                        <p className="text-[11px] vf-ink-light">
                          Waiting for Team {tId} takes to be submitted.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                          {list.map((p) => (
                            <div
                              key={p.id}
                              className="border-b border-white/[0.07]/80 last:border-b-0 pb-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between font-bold vf-ink-white">
                                <span className={auditTypo.bodyClass}>{p.handle}</span>
                                <span className={`${auditTypo.valueClass} vf-ink-warm`}>
                                  {p.aiScore!.overall}/100
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-x-2 vf-ink-light vf-font-montserrat tabular-nums mt-0.5">
                                <span>Constancy {p.aiScore!.constancy}%</span>
                                <span>Emotion {p.aiScore!.emotionControl}%</span>
                                <span>Sync {p.aiScore!.timingSync}%</span>
                                <span>Breaks {p.aiScore!.breakCount}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right (5 cols): Hybrid Score Breakdown + Anti-Duplicate Community Voting */}
            <div className="lg:col-span-5 space-y-4">
              {/* Final Hybrid Winner Card */}
              <div
                data-cosmic-theme="crimson-duel"
                className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
              >
                <CosmicSceneBackdrop variant="arena_battle_collision" />
                <div className="vf-text-plate-compact flex items-center justify-between">
                  <h3 className={`${scoreboardTypo.titleClass} text-lg font-bold`}>
                    Match Scoreboard
                  </h3>
                  <span className={`${scoreboardTypo.kickerClass} text-[11px] font-bold`}>
                    60% AI Voice + 40% Votes
                  </span>
                </div>

                {/* Combined Score Bars */}
                <div className="space-y-3">
                  {(['A', 'B'] as const).map((tId) => {
                    const stats = tId === 'A' ? activeHybrid.teamA : activeHybrid.teamB;
                    return (
                      <div key={tId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-bold ${tId === 'A' ? 'text-amber-400' : 'text-emerald-400'}`}>
                            Team {tId} Hybrid Score
                          </span>
                          <span className="font-mono tabular-nums font-bold text-slate-100">
                            {stats.hybridTotal.toFixed(1)} pts
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded bg-[#090C12] overflow-hidden">
                          <div
                            className={`h-full transition-all ${tId === 'A' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                            style={{width: `${Math.min(100, stats.hybridTotal)}%`}}
                          />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>AI Recognition: {stats.aiAvg}/100</span>
                          <span>
                            Community Votes: {stats.voteCount} ({stats.voteSharePct}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Winner Verdict Strip */}
                <div className="rounded-lg border border-amber-500/35 vf-cosmic-subcard p-3.5 flex items-center justify-between">
                  <CosmicSceneBackdrop variant="arena_score_panel" accentIndex={3} />
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span>
                      {activeHybrid.winnerTeam === 'draw'
                        ? 'Match Tied — Next Vote Breaks Draw'
                        : `Leading / Winner: Team ${activeHybrid.winnerTeam}`}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    {activeHybrid.totalVotes} total votes
                  </span>
                </div>
              </div>

              {/* Community & Peer Voting Card */}
              <div
                data-cosmic-theme="emerald-crown"
                className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
              >
                <CosmicSceneBackdrop variant="arena_reward_vault" />
                <div className="vf-text-plate-compact space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className={`${votingTypo.titleClass} text-lg font-bold`}>
                      Community &amp; Peer Voting
                    </h3>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  </div>
                  <p className={`${votingTypo.bodyClass} text-xs`}>
                    Listen to both teams above before voting. Duplicate-vote prevention enforces 1 verified vote per session per match.
                  </p>
                </div>

                {userVoteReceipt ? (
                  <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/75 p-3.5 space-y-1 text-xs">
                    <div className="flex items-center gap-2 font-bold vf-ink-emerald">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Vote Locked for Team {userVoteReceipt.votedTeam}</span>
                    </div>
                    <p className="vf-ink-light vf-font-poppins">
                      Your single-session vote was recorded cleanly. Duplicate voting on this match is blocked.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {(['A', 'B'] as const).map((tId) => (
                      <button
                        key={tId}
                        type="button"
                        disabled={activeMatch.status === 'lobby'}
                        onClick={() => void handleVoteForTeam(tId)}
                        className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs vf-font-montserrat font-extrabold vf-ink-dark disabled:opacity-40 transition-colors ${
                          tId === 'A' ? 'bg-amber-500 hover:bg-amber-400' : 'bg-emerald-500 hover:bg-emerald-400'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                        <span>Vote Team {tId}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeMatch.status === 'lobby' && (
                  <p className="text-[11px] text-amber-300">
                    This match is still in Lobby setup — submit a take or start the round to unlock voting.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUB-VIEW 3: GLOBAL & SEASONAL LEADERBOARD + REWARDS       */}
      {/* ========================================================= */}
      {subView === 'leaderboard' && (
        <div className="space-y-6">
          {/* Current User Rank Card */}
          <div
            data-cosmic-theme="gold-core"
            className="vf-cosmic-surface rounded-xl border border-amber-500/35 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <CosmicSceneBackdrop variant="arena_reward_crown" />
            <div className="vf-text-plate-compact space-y-1">
              <div className={`${rankBannerTypo.kickerClass} text-xs font-bold`}>
                Your Active Season Standing · {arenaState.seasonTitle}
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className={`${rankBannerTypo.titleClass} text-3xl sm:text-4xl font-bold tabular-nums`}>
                  {isOnline && currentUserEntry.rank === 0 ? 'Unranked' : `Rank #${currentUserEntry.rank}`}
                </span>
                <span className={`${rankBannerTypo.subtitleClass} text-sm font-medium`}>
                  {currentUserEntry.handle} · {isOnline && currentUserEntry.rank === 0 ? 'Play your first live match to rank' : getRewardTierLabel(currentUserEntry.rewardTier)}
                </span>
              </div>
              <div className="flex flex-wrap gap-4 text-xs vf-font-montserrat tabular-nums vf-ink-light pt-1">
                <span>Arena Points: {currentUserEntry.arenaPoints}</span>
                <span>Win Rate: {currentUserEntry.winRate}% ({currentUserEntry.wins}W/{currentUserEntry.matches}M)</span>
                <span>Studio XP: {currentUserEntry.xp}</span>
                <span>Avg AI Score: {currentUserEntry.avgAiScore}/100</span>
              </div>
            </div>

            <div
              title="Prize claims are disabled in Practice Arena until live backend verification launches."
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/15 px-4 py-2 text-xs vf-font-montserrat font-bold text-amber-200 whitespace-nowrap shrink-0"
            >
              <Gift className="w-4 h-4" />
              <span>Practice Milestones Only ({ARENA_REWARD_CLAIMS_ENABLED ? 'Claims Open' : 'Claims Disabled'})</span>
            </div>
          </div>

          {/* 3-Tier Practice Milestone Breakdown (No Real Cash / Gift Claims Active) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {REWARD_TIER_SPECS.map((spec, tierIdx) => {
              const isUserTier = currentUserEntry.rewardTier === spec.tier;
              const tierTypo = getCardTypography('arena', 5 + tierIdx);
              const tierTheme: CosmicThemeName =
                spec.tier === 'physical_gifts'
                  ? 'solar-flare'
                  : spec.tier === 'cash_prize'
                    ? 'emerald-crown'
                    : 'plasma-fusion';
              const tierVariant: CosmicSceneVariant =
                spec.tier === 'physical_gifts'
                  ? 'arena_reward_crown'
                  : spec.tier === 'cash_prize'
                    ? 'arena_reward_vault'
                    : 'arena_reward_comet';
              return (
                <div
                  key={spec.tier}
                  data-cosmic-theme={tierTheme}
                  className={`vf-cosmic-surface rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                    isUserTier
                      ? 'border-amber-500/60'
                      : 'border-white/[0.09]'
                  }`}
                >
                  <CosmicSceneBackdrop variant={tierVariant} />
                  <div className="vf-text-plate-compact space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className={`${tierTypo.valueClass} vf-ink-warm text-xs font-bold`}>
                        {spec.rankRange}
                      </span>
                      {spec.tier === 'physical_gifts' ? (
                        <Award className="w-4 h-4 text-amber-400" />
                      ) : spec.tier === 'cash_prize' ? (
                        <Trophy className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Gift className="w-4 h-4 text-sky-400" />
                      )}
                    </div>
                    <h3 className={`${tierTypo.titleClass} text-lg font-bold`}>
                      {spec.title}
                    </h3>
                    <p className="text-xs font-bold vf-ink-emerald">{spec.rewardSummary}</p>
                    <ul className={`${tierTypo.bodyClass} space-y-1 text-xs list-disc pl-4`}>
                      {spec.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
                    <p className="vf-text-plate-compact text-[11px] vf-ink-light">{spec.eligibilityRule}</p>
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[36px] rounded-lg border border-slate-700/80 bg-[#090C12]/70 text-xs vf-font-montserrat font-bold text-slate-400 cursor-not-allowed opacity-75"
                    >
                      {isUserTier ? 'Current Practice Badge (Claims Disabled)' : 'Practice Preview Only (Claims Disabled)'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ranked Leaderboard Table */}
          <div
            data-cosmic-theme="indigo-warp"
            className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-4"
          >
            <CosmicSceneBackdrop variant="progress_session_log" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg vf-cosmic-subcard border border-white/[0.08]">
                <CosmicSceneBackdrop variant="arena_filter_bar" accentIndex={1} />
                {(
                  [
                    {id: 'global', label: t.arenaGlobalLadder || 'Global Ladder'},
                    {id: 'seasonal', label: t.arenaSeason4 || 'Season 4'},
                    {id: 'solo_1v1', label: t.arena1v1Solo || '1v1 Solo'},
                    {id: 'squads', label: t.arenaSquads || 'Squads (2v2–8v8)'},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLbScope(tab.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-md text-xs vf-font-montserrat whitespace-nowrap transition-colors ${
                      lbScope === tab.id
                        ? 'bg-amber-500 vf-ink-dark font-extrabold'
                        : 'vf-ink-light font-semibold hover:vf-ink-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <label htmlFor="arena-leaderboard-search" className="sr-only">
                  Search leaderboard handle or squad
                </label>
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="arena-leaderboard-search"
                  name="leaderboardSearch"
                  type="text"
                  placeholder="Search performer or squad..."
                  value={lbSearch}
                  onChange={(e) => setLbSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#090C12] pl-8 pr-3 py-2 text-xs vf-ink-white vf-font-poppins"
                />
              </div>
            </div>

            <div className="vf-text-plate-compact overflow-x-auto max-w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.12] vf-font-oswald uppercase tracking-wider vf-ink-warm">
                    <th className="py-2.5 pr-3 font-bold">Rank</th>
                    <th className="py-2.5 pr-3 font-bold">Performer &amp; Squad</th>
                    <th className="py-2.5 pr-3 font-bold">Format</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Win Rate</th>
                    <th className="py-2.5 pr-3 font-bold text-right">AI Avg</th>
                    <th className="py-2.5 pr-3 font-bold text-right">Arena Pts</th>
                    <th className="py-2.5 font-bold">Reward Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {leaderboardEntries.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs vf-ink-light">
                        {isOnline
                          ? 'No finalized online matches yet — complete a live match and click Finalize Match to appear on the SQL leaderboard.'
                          : 'No matching performers found.'}
                      </td>
                    </tr>
                  )}
                  {leaderboardEntries.map((row) => (
                    <tr
                      key={row.userId}
                      className={
                        row.isLocalUser
                          ? 'bg-amber-500/15 vf-ink-white'
                          : 'hover:bg-[#090C12]/70 vf-ink-light'
                      }
                    >
                      <td className="py-3 pr-3 vf-font-montserrat tabular-nums font-extrabold vf-ink-warm">
                        #{row.rank}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="vf-font-poppins font-bold vf-ink-white">
                          {row.handle}
                          {row.isLocalUser ? ' (You)' : ''}
                        </div>
                        <div className="text-[11px] vf-font-raleway vf-ink-light">
                          [{row.squadTag}] · {row.region}
                        </div>
                      </td>
                      <td className="py-3 pr-3 vf-font-oswald tracking-wide vf-ink-white">
                        {row.bestFormat.toUpperCase()}
                      </td>
                      <td className="py-3 pr-3 text-right vf-font-montserrat tabular-nums vf-ink-white">
                        {row.winRate}%
                      </td>
                      <td className="py-3 pr-3 text-right vf-font-montserrat tabular-nums vf-ink-emerald font-bold">
                        {row.avgAiScore}/100
                      </td>
                      <td className="py-3 pr-3 text-right vf-font-montserrat tabular-nums font-extrabold vf-ink-white">
                        {row.arenaPoints}
                      </td>
                      <td className="py-3 text-xs">
                        <span
                          className={
                            row.rewardTier === 'physical_gifts'
                              ? 'text-amber-300 font-semibold'
                              : row.rewardTier === 'cash_prize'
                                ? 'text-emerald-300 font-semibold'
                                : row.rewardTier === 'gift_voucher'
                                  ? 'text-sky-300'
                                  : 'text-slate-500'
                          }
                        >
                          {row.rewardTier === 'physical_gifts'
                            ? 'Top 1–10 Mythic Badge'
                            : row.rewardTier === 'cash_prize'
                              ? 'Top 11–100 Master Badge'
                              : row.rewardTier === 'gift_voucher'
                                ? 'Top 101–1000 Pro Badge'
                                : 'Contender'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Transparent Season Rules & Fair-Play Info Panel */}
          <div
            data-cosmic-theme="emerald-crown"
            className="vf-cosmic-surface rounded-xl border border-white/[0.09] p-5 space-y-3"
          >
            <CosmicSceneBackdrop variant="byok_vault_shield" />
            <div className="vf-text-plate-compact space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3 className={`${rulesTypo.titleClass} text-lg font-bold`}>
                Season Scoring &amp; Fair-Play Rules
              </h3>
            </div>
            <div className={`${rulesTypo.bodyClass} grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed`}>
              <div className="space-y-2">
                <p>
                  <strong className="vf-ink-white">1. Hybrid Winner Formula:</strong> Matches combine <span className="vf-font-montserrat font-bold vf-ink-warm">60% AI Voice Score</span> (constancy, zero breaks, emotion, sync) with <span className="vf-font-montserrat font-bold vf-ink-emerald">40% Community Votes</span>.
                </p>
                <p>
                  <strong className="vf-ink-white">2. Arena Points &amp; XP:</strong> 1v1 wins earn +45 pts, 2v2 +65 pts, 4v4 +95 pts, and 8v8 +140 pts—plus Studio XP toward your rank.
                </p>
              </div>
              <div className="space-y-2">
                <p>
                  <strong className="vf-ink-white">3. One Vote Per Session:</strong> Each match enforces a single verified session vote. Duplicate votes and spoofing are blocked during Season audits.
                </p>
                <p>
                  <strong className="vf-ink-white">4. Demo Badge Tiers:</strong> Top 1–10 Mythic, Top 11–100 Master, and Top 101–1000 Pro badges are local practice previews only—no real cash, vouchers, or physical prizes are active.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[11px] vf-ink-light">
              <span>
                Sync: {isOnline
                  ? 'Supabase Realtime (Postgres Changes + Presence)'
                  : 'BroadcastChannel + IndexedDB (Solo Sparring Offline)'}
              </span>
              <span className="inline-flex items-center gap-1 vf-ink-light">
                <ExternalLink className="w-3 h-3" />
                <span>voice-forge.in Arena Rules</span>
              </span>
            </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
});
