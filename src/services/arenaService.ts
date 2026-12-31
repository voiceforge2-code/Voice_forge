import {isSupabaseConfigured, supabase} from '../lib/supabase';
import type {VocalAcousticDiagnostics} from '../utils/audioAnalysis';

export type ArenaFormat = '1v1' | '2v2' | '4v4' | '8v8';
export type ArenaTeamId = 'A' | 'B';
export type ArenaMatchStatus = 'lobby' | 'live' | 'voting' | 'completed';
export type ArenaSlotStatus = 'ready' | 'recording' | 'mic_active' | 'waiting' | 'submitted';
export type ArenaRewardTier = 'physical_gifts' | 'cash_prize' | 'gift_voucher' | 'contender';

export interface ArenaFormatConfig {
  id: ArenaFormat;
  label: string;
  teamSize: number;
  maxPlayers: number;
  winPoints: number;
  participationPoints: number;
  description: string;
}

export const ARENA_FORMAT_META: Record<ArenaFormat, ArenaFormatConfig> = {
  '1v1': {
    id: '1v1',
    label: '1v1 Solo Duel',
    teamSize: 1,
    maxPlayers: 2,
    winPoints: 45,
    participationPoints: 15,
    description: 'Head-to-head character duel scored on vocal constancy, breaks, and community votes.',
  },
  '2v2': {
    id: '2v2',
    label: '2v2 Duo Scene',
    teamSize: 2,
    maxPlayers: 4,
    winPoints: 65,
    participationPoints: 20,
    description: 'Two-actor dialogue exchange balancing hero & rival cues across both teams.',
  },
  '4v4': {
    id: '4v4',
    label: '4v4 Squad Clash',
    teamSize: 4,
    maxPlayers: 8,
    winPoints: 95,
    participationPoints: 30,
    description: 'Four-voice ensemble showdown with alternating scene beats and squad average scoring.',
  },
  '8v8': {
    id: '8v8',
    label: '8v8 Grand Cast War',
    teamSize: 8,
    maxPlayers: 16,
    winPoints: 140,
    participationPoints: 45,
    description: 'Full 16-player cast showcase combining multi-voice harmony, pacing sync, and peer voting.',
  },
};

export interface ArenaAiBreakdown {
  constancy: number;
  emotionControl: number;
  timingSync: number;
  delivery: number;
  overall: number;
  breakCount: number;
  modelLabel: string;
}

export interface ArenaPlayerSlot {
  id: string;
  handle: string;
  avatarTag: string;
  team: ArenaTeamId;
  seatIndex: number;
  isHost: boolean;
  isLocalUser: boolean;
  isSparringBot: boolean;
  rankTier: string;
  arenaPoints: number;
  winRate: number;
  status: ArenaSlotStatus;
  micMuted: boolean;
  takeId?: string;
  takeTitle?: string;
  lineDelivered?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  synthPitchHz?: number;
  pitchContour?: number[];
  aiScore?: ArenaAiBreakdown;
}

export interface ArenaMatch {
  id: string;
  roomCode: string;
  title: string;
  format: ArenaFormat;
  promptTitle: string;
  sceneScript: string;
  sceneGenre: string;
  targetLanguage: string;
  storyboardImage: string;
  roundTimerSec: number;
  currentRoundSecLeft: number;
  status: ArenaMatchStatus;
  hostHandle: string;
  createdAt: string;
  updatedAt: string;
  players: ArenaPlayerSlot[];
  videoTrackTitle: string;
  videoDurationSec: number;
  customVideoUrl?: string;
  videoFileName?: string;
  videoNeedsReattach?: boolean;
  votes: {
    teamA: number;
    teamB: number;
  };
  hybridScoreWeights: {
    aiWeight: number;
    voteWeight: number;
  };
  winnerTeam?: ArenaTeamId | 'draw';
}

export interface ArenaLeaderboardEntry {
  rank: number;
  userId: string;
  handle: string;
  region: string;
  squadTag: string;
  arenaPoints: number;
  xp: number;
  wins: number;
  matches: number;
  winRate: number;
  bestFormat: ArenaFormat;
  avgAiScore: number;
  avgBreakFreeRate: number;
  seasonBadge: string;
  rewardTier: ArenaRewardTier;
  isLocalUser?: boolean;
}

export interface ArenaVoteReceipt {
  matchId: string;
  votedTeam: ArenaTeamId;
  votedAt: string;
  voterId: string;
}

export interface ArenaRewardClaim {
  id: string;
  tier: ArenaRewardTier;
  rankAtClaim: number;
  recipientName: string;
  contactEmail: string;
  deliveryDetail: string;
  claimedAt: string;
  status: 'submitted_pending_audit' | 'verified';
}

export interface ArenaState {
  seasonNumber: number;
  seasonTitle: string;
  seasonEndsLabel: string;
  localUserId: string;
  localUserHandle: string;
  localSquadTag: string;
  localArenaPoints: number;
  localWins: number;
  localMatches: number;
  matches: ArenaMatch[];
  activeMatchId: string;
  votedMatchMap: Record<string, ArenaVoteReceipt>;
  rewardClaims: ArenaRewardClaim[];
}

export interface HybridTeamScoreSummary {
  aiAvg: number;
  voteCount: number;
  voteSharePct: number;
  hybridTotal: number;
}

export interface MatchHybridResult {
  teamA: HybridTeamScoreSummary;
  teamB: HybridTeamScoreSummary;
  winnerTeam: ArenaTeamId | 'draw';
  totalVotes: number;
}

/**
 * Adapter contract ready for drop-in Supabase Realtime or Firebase Firestore multiplayer sync.
 */
export interface ArenaRealtimeTransport {
  readonly transportName: string;
  connectRoom(roomCode: string): () => void;
  broadcastMatchState(match: ArenaMatch): void;
  onRemoteMatchUpdate(listener: (match: ArenaMatch) => void): () => void;
}

export interface SupabasePresenceMember {
  userId: string;
  displayName: string;
  joinedAt: string;
}

export interface SupabaseRealtimeTransportOptions {
  currentUserId?: string | null;
  displayName?: string;
  onPresenceChange?: (count: number, members: SupabasePresenceMember[]) => void;
}

function genreToStoryboard(genre: string): string {
  const low = (genre || '').toLowerCase();
  if (low.includes('anime')) return '/images/scene_anime_summit_1795026142133.jpg';
  if (low.includes('doc')) return '/images/scene_doc_fjord_1795026142616.jpg';
  if (low.includes('noir') || low.includes('trailer')) return '/images/scene_noir_rain_1795026141593.jpg';
  return '/images/hero_dubbing_studio_1795026140984.jpg';
}

export function createSupabaseRealtimeTransport(
  options: SupabaseRealtimeTransportOptions = {},
): ArenaRealtimeTransport {
  const listeners = new Set<(match: ArenaMatch) => void>();

  const fetchAndEmitRoom = async (roomCode: string) => {
    if (!isSupabaseConfigured()) return;
    const norm = roomCode.trim().toUpperCase();
    if (!norm) return;
    try {
      const {data: roomRow, error: roomErr} = await supabase
        .from('arena_rooms')
        .select('*')
        .eq('room_code', norm)
        .maybeSingle();
      if (roomErr || !roomRow) return;

      const r = roomRow as Record<string, unknown>;
      const roomId = String(r.id);

      const [{data: playersData}, {data: votesData}] = await Promise.all([
        supabase.from('arena_players').select('*').eq('room_id', roomId),
        supabase.from('arena_votes').select('room_id, voter_user_id, team, created_at').eq('room_id', roomId),
      ]);

      const players: ArenaPlayerSlot[] = ((playersData || []) as Array<Record<string, unknown>>)
        .map((row) => {
          const uid = String(row.user_id || '');
          const name = String(row.display_name || 'Contender');
          const isHost = Boolean(row.is_host);
          return {
            id: uid,
            handle: name,
            avatarTag: name.slice(0, 2).toUpperCase(),
            team: (row.team === 'B' ? 'B' : 'A') as ArenaTeamId,
            seatIndex: Number(row.seat_index) || 0,
            isHost,
            isLocalUser: Boolean(options.currentUserId && uid === options.currentUserId),
            isSparringBot: false,
            rankTier: isHost ? 'Room Host' : 'Live Contender',
            arenaPoints: 0,
            winRate: 0,
            status: (row.status as ArenaSlotStatus) || 'ready',
            micMuted: false,
            takeTitle: row.take_title ? String(row.take_title) : undefined,
            lineDelivered: row.line_delivered ? String(row.line_delivered) : undefined,
            audioUrl: row.audio_url ? String(row.audio_url) : undefined,
            audioDurationSec: row.audio_duration_sec ? Number(row.audio_duration_sec) : undefined,
            synthPitchHz: row.synth_pitch_hz ? Number(row.synth_pitch_hz) : undefined,
            aiScore: (row.ai_score as ArenaAiBreakdown | null) || undefined,
          };
        })
        .sort((a, b) => (a.team === b.team ? a.seatIndex - b.seatIndex : a.team.localeCompare(b.team)));

      let teamA = 0;
      let teamB = 0;
      for (const v of (votesData || []) as Array<{team?: string}>) {
        if (v.team === 'A') teamA += 1;
        else if (v.team === 'B') teamB += 1;
      }

      const status = (r.status as ArenaMatchStatus) || 'lobby';
      const roundTimerSec = Number(r.round_timer_sec) || 90;
      const roundEndsAtStr = typeof r.round_ends_at === 'string' ? r.round_ends_at : null;
      const roundEndsAtMs = roundEndsAtStr ? Date.parse(roundEndsAtStr) : NaN;
      const currentRoundSecLeft =
        status === 'completed'
          ? 0
          : status === 'live' && Number.isFinite(roundEndsAtMs)
            ? Math.max(0, Math.ceil((roundEndsAtMs - Date.now()) / 1000))
            : roundTimerSec;

      const sceneGenre = String(r.scene_genre || 'Anime & Character Dubbing');
      const match: ArenaMatch = {
        id: roomId,
        roomCode: String(r.room_code || norm),
        title: String(r.title || 'Live Arena Room'),
        format: (r.format as ArenaFormat) || '1v1',
        promptTitle: String(r.prompt_title || 'Arena Challenge'),
        sceneScript: String(r.script_text || ''),
        sceneGenre,
        targetLanguage: String(r.target_language || 'English'),
        storyboardImage: genreToStoryboard(sceneGenre),
        roundTimerSec,
        currentRoundSecLeft,
        status,
        hostHandle: String(r.host_handle || 'Host'),
        createdAt: String(r.created_at || new Date().toISOString()),
        updatedAt: String(r.updated_at || new Date().toISOString()),
        players,
        videoTrackTitle: String(r.video_track_title || 'Arena Stage Clip'),
        videoDurationSec: Number(r.video_duration_sec) || 14,
        votes: {teamA, teamB},
        hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
        winnerTeam: (r.winner_team as ArenaTeamId | 'draw' | null) || undefined,
      };
      if (!match.winnerTeam && match.status !== 'lobby') {
        match.winnerTeam = computeMatchWinner(match).winnerTeam;
      }
      listeners.forEach((fn) => fn(match));
    } catch {
      // Keep UI resilient if transient network error occurs
    }
  };

  return {
    transportName: 'Supabase Realtime (Postgres Changes + Presence)',
    connectRoom: (roomCode: string) => {
      if (!isSupabaseConfigured()) return () => {};
      const norm = roomCode.trim().toUpperCase();
      if (!norm) return () => {};

      const presenceKey =
        options.currentUserId || `spectator-${Math.random().toString(36).slice(2, 10)}`;
      const channel = supabase.channel(`vf_arena_room_${norm}`, {
        config: {presence: {key: presenceKey}},
      });

      channel
        .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_rooms'}, () => {
          void fetchAndEmitRoom(norm);
        })
        .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_players'}, () => {
          void fetchAndEmitRoom(norm);
        })
        .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_votes'}, () => {
          void fetchAndEmitRoom(norm);
        })
        .on('presence', {event: 'sync'}, () => {
          const state = channel.presenceState<SupabasePresenceMember>();
          const members: SupabasePresenceMember[] = [];
          Object.values(state).forEach((entries) => {
            if (Array.isArray(entries) && entries.length > 0) {
              const first = entries[0];
              members.push({
                userId: first.userId || presenceKey,
                displayName: first.displayName || 'Viewer',
                joinedAt: first.joinedAt || new Date().toISOString(),
              });
            }
          });
          options.onPresenceChange?.(members.length, members);
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void channel.track({
              userId: presenceKey,
              displayName: options.displayName || 'StudioPerformer',
              joinedAt: new Date().toISOString(),
            });
            void fetchAndEmitRoom(norm);
          }
        });

      return () => {
        options.onPresenceChange?.(0, []);
        void supabase.removeChannel(channel);
      };
    },
    broadcastMatchState: () => {
      // Online state is authoritative in Postgres; mutations flow via Supabase queries & RPCs.
    },
    onRemoteMatchUpdate: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function createLocalBroadcastTransport(): ArenaRealtimeTransport {
  let channel: BroadcastChannel | null = null;
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    try {
      channel = new BroadcastChannel('voiceforge_arena_realtime_v1');
    } catch {
      channel = null;
    }
  }
  const listeners = new Set<(match: ArenaMatch) => void>();

  if (channel) {
    channel.onmessage = (ev: MessageEvent<{type?: string; match?: ArenaMatch}>) => {
      if (ev.data?.type === 'MATCH_SYNC' && ev.data.match) {
        listeners.forEach((fn) => fn(ev.data.match!));
      }
    };
  }

  return {
    transportName: channel ? 'BroadcastChannel + IndexedDB (Realtime-Ready Adapter)' : 'Local Storage Sync Adapter',
    connectRoom: () => () => {},
    broadcastMatchState: (match: ArenaMatch) => {
      try {
        channel?.postMessage({type: 'MATCH_SYNC', match});
      } catch {
        // ignore channel serialization errors
      }
    },
    onRemoteMatchUpdate: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const ARENA_REWARD_CLAIMS_ENABLED = false;

export const REWARD_TIER_SPECS: Array<{
  tier: ArenaRewardTier;
  rankRange: string;
  title: string;
  rewardSummary: string;
  items: string[];
  eligibilityRule: string;
}> = [
  {
    tier: 'physical_gifts',
    rankRange: 'Top 1 – 10',
    title: 'Mythic Voice Tier (Practice Badge)',
    rewardSummary: 'Local Practice Milestone — No Real Prizes',
    items: [
      'Mythic Performer Profile Badge (local browser only)',
      'Practice Arena Highlight Tag',
      'Bonus Local XP Milestone Recognition',
    ],
    eligibilityRule: 'Local practice preview only. Physical gift claims are disabled until a verified backend launches.',
  },
  {
    tier: 'cash_prize',
    rankRange: 'Top 11 – 100',
    title: 'Master Voice Tier (Practice Badge)',
    rewardSummary: 'Local Practice Milestone — No Cash Payouts',
    items: [
      'Master Performer Profile Badge (local browser only)',
      'Practice Streak Recognition',
      'Bonus Local XP Milestone Recognition',
    ],
    eligibilityRule: 'Local practice preview only. Cash payouts and prize claims are disabled until a verified backend launches.',
  },
  {
    tier: 'gift_voucher',
    rankRange: 'Top 101 – 1000',
    title: 'Pro Contender Tier (Practice Badge)',
    rewardSummary: 'Local Practice Milestone — No Vouchers',
    items: [
      'Contender Profile Badge (local browser only)',
      'Match Practice Completion History',
      'Local XP Progress Tracking',
    ],
    eligibilityRule: 'Local practice preview only. Voucher claims are disabled until a verified backend launches.',
  },
];

export function getRewardTierForRank(rank: number): ArenaRewardTier {
  if (!Number.isFinite(rank) || rank <= 0) return 'contender';
  if (rank <= 10) return 'physical_gifts';
  if (rank <= 100) return 'cash_prize';
  if (rank <= 1000) return 'gift_voucher';
  return 'contender';
}

export function getRewardTierLabel(tier: ArenaRewardTier): string {
  switch (tier) {
    case 'physical_gifts':
      return 'Mythic Practice Badge (Top 1–10)';
    case 'cash_prize':
      return 'Master Practice Badge (Top 11–100)';
    case 'gift_voucher':
      return 'Pro Practice Badge (Top 101–1000)';
    default:
      return 'Contender Tier (Local Practice)';
  }
}

export function computeHybridTeamScore(
  aiAvg: number,
  teamVotes: number,
  totalVotes: number,
  weights: {aiWeight: number; voteWeight: number} = {aiWeight: 0.6, voteWeight: 0.4},
): HybridTeamScoreSummary {
  const safeAi = Number.isFinite(aiAvg) ? Math.max(0, Math.min(100, aiAvg)) : 0;
  const safeVotes = Math.max(0, Math.round(teamVotes || 0));
  const safeTotal = Math.max(0, Math.round(totalVotes || 0));
  const voteSharePct =
    safeTotal > 0 ? Math.round((safeVotes / safeTotal) * 1000) / 10 : 50;
  const wSum = weights.aiWeight + weights.voteWeight || 1;
  const normAiW = weights.aiWeight / wSum;
  const normVoteW = weights.voteWeight / wSum;
  const hybridTotal = Math.round((safeAi * normAiW + voteSharePct * normVoteW) * 10) / 10;

  return {
    aiAvg: Math.round(safeAi * 10) / 10,
    voteCount: safeVotes,
    voteSharePct,
    hybridTotal,
  };
}

export function computeMatchWinner(match: ArenaMatch): MatchHybridResult {
  const teamAScores = match.players
    .filter((p) => p.team === 'A' && p.aiScore)
    .map((p) => p.aiScore!.overall);
  const teamBScores = match.players
    .filter((p) => p.team === 'B' && p.aiScore)
    .map((p) => p.aiScore!.overall);

  const avgA =
    teamAScores.length > 0
      ? teamAScores.reduce((a, b) => a + b, 0) / teamAScores.length
      : 0;
  const avgB =
    teamBScores.length > 0
      ? teamBScores.reduce((a, b) => a + b, 0) / teamBScores.length
      : 0;

  const totalVotes = Math.max(0, (match.votes.teamA || 0) + (match.votes.teamB || 0));
  const teamA = computeHybridTeamScore(
    avgA,
    match.votes.teamA || 0,
    totalVotes,
    match.hybridScoreWeights,
  );
  const teamB = computeHybridTeamScore(
    avgB,
    match.votes.teamB || 0,
    totalVotes,
    match.hybridScoreWeights,
  );

  let winnerTeam: ArenaTeamId | 'draw' = 'draw';
  if (Math.abs(teamA.hybridTotal - teamB.hybridTotal) >= 0.2) {
    winnerTeam = teamA.hybridTotal > teamB.hybridTotal ? 'A' : 'B';
  }

  return {
    teamA,
    teamB,
    winnerTeam,
    totalVotes,
  };
}

/**
 * Computes real AI Voice Recognition scoring for an Arena performance from client PCM diagnostics.
 */
export function scoreUserTakeForArena(
  diagnostics: VocalAcousticDiagnostics,
  options?: {
    targetDurationSec?: number;
    targetPitchHz?: number;
    modelLabel?: string;
  },
): ArenaAiBreakdown {
  const breakPenalty = Math.min(35, diagnostics.breakEvents.length * 7);
  const constancy = Math.round(
    Math.max(30, Math.min(100, diagnostics.constancyScore * 0.85 + diagnostics.pitchStability * 0.15)),
  );
  const emotionControl = Math.round(
    Math.max(
      25,
      Math.min(
        100,
        94 -
          breakPenalty +
          Math.min(12, diagnostics.dynamicRangeDb * 0.5) -
          Math.max(0, diagnostics.strainIndex - 65) * 0.3,
      ),
    ),
  );

  let timingSync = 82;
  if (options?.targetDurationSec && options.targetDurationSec > 0 && diagnostics.durationSec > 0) {
    const ratio = diagnostics.durationSec / options.targetDurationSec;
    const diff = Math.abs(1 - ratio);
    timingSync = Math.round(Math.max(40, Math.min(100, 96 - diff * 55)));
  } else {
    timingSync = Math.round(Math.max(45, Math.min(100, 65 + diagnostics.activeSpeechRatio * 45)));
  }

  let pitchBonus = 0;
  if (options?.targetPitchHz && diagnostics.avgPitchHz > 0) {
    const semisOff = Math.abs(12 * Math.log2(diagnostics.avgPitchHz / options.targetPitchHz));
    pitchBonus = semisOff <= 3 ? 6 : semisOff <= 6 ? 2 : -6;
  }

  const distancePenalty =
    diagnostics.micDistanceStatus === 'optimal'
      ? 4
      : diagnostics.micDistanceStatus === 'too_close_clipping'
        ? -10
        : -8;
  const delivery = Math.round(
    Math.max(
      35,
      Math.min(
        100,
        diagnostics.breathSupportScore * 0.6 +
          diagnostics.chestWarmthRatio * 0.4 +
          pitchBonus +
          distancePenalty,
      ),
    ),
  );

  const overall = Math.round(
    constancy * 0.3 + emotionControl * 0.3 + timingSync * 0.2 + delivery * 0.2,
  );

  return {
    constancy,
    emotionControl,
    timingSync,
    delivery,
    overall,
    breakCount: diagnostics.breakEvents.length,
    modelLabel: options?.modelLabel || 'VoiceForge Acoustic Engine',
  };
}

export function castArenaVote(
  state: ArenaState,
  matchId: string,
  team: ArenaTeamId,
  voterId: string = state.localUserId,
): {ok: boolean; reason?: string; state: ArenaState} {
  if (state.votedMatchMap[matchId]) {
    return {
      ok: false,
      reason: `Duplicate vote blocked: you already voted for Team ${state.votedMatchMap[matchId].votedTeam} in this match.`,
      state,
    };
  }

  const target = state.matches.find((m) => m.id === matchId);
  if (!target) {
    return {ok: false, reason: 'Match not found.', state};
  }
  if (target.status === 'lobby') {
    return {
      ok: false,
      reason: 'Voting opens once teams submit takes and enter Voting or Completed stage.',
      state,
    };
  }

  const nextMatches = state.matches.map((m) => {
    if (m.id !== matchId) return m;
    const nextVotes = {
      teamA: m.votes.teamA + (team === 'A' ? 1 : 0),
      teamB: m.votes.teamB + (team === 'B' ? 1 : 0),
    };
    const updatedMatch: ArenaMatch = {
      ...m,
      votes: nextVotes,
      updatedAt: new Date().toISOString(),
    };
    const hybrid = computeMatchWinner(updatedMatch);
    return {
      ...updatedMatch,
      winnerTeam: hybrid.winnerTeam,
    };
  });

  const nextState: ArenaState = {
    ...state,
    matches: nextMatches,
    votedMatchMap: {
      ...state.votedMatchMap,
      [matchId]: {
        matchId,
        votedTeam: team,
        votedAt: new Date().toISOString(),
        voterId,
      },
    },
  };

  return {ok: true, state: nextState};
}

function buildBotSlot(
  seedIdx: number,
  team: ArenaTeamId,
  seatIndex: number,
  format: ArenaFormat,
  submitted: boolean,
  lineText?: string,
): ArenaPlayerSlot {
  const handles = [
    'KaitoVA',
    'MinaEcho',
    'RohanDubs',
    'SoraNocturne',
    'ElenaResonance',
    'DevCrimson',
    'YukiFoley',
    'MarcusSubBass',
    'AriaAnime',
    'VikramStage',
    'HanaSoprano',
    'NoahADR',
    'TaraVibe',
    'LeoTenor',
    'NiaWhisper',
    'KenjiThunder',
  ];
  const squads = ['Apex', 'Crimson', 'Kuro', 'Pulse', 'Velvet', 'Titan'];
  const idx = (seedIdx + (team === 'B' ? 8 : 0) + seatIndex) % handles.length;
  const handle = handles[idx];
  const constancy = 78 + ((idx * 7 + seatIndex * 3) % 19);
  const emotionControl = 75 + ((idx * 11 + seatIndex * 5) % 22);
  const timingSync = 80 + ((idx * 5 + seatIndex * 7) % 18);
  const delivery = 77 + ((idx * 9 + seatIndex * 2) % 20);
  const overall = Math.round(
    constancy * 0.3 + emotionControl * 0.3 + timingSync * 0.2 + delivery * 0.2,
  );
  const basePitch = team === 'A' ? 132 + (seatIndex % 4) * 28 : 148 + (seatIndex % 4) * 26;

  return {
    id: `slot-${format}-${team}-${seatIndex}-${handle.toLowerCase()}`,
    handle,
    avatarTag: handle.slice(0, 2).toUpperCase(),
    team,
    seatIndex,
    isHost: false,
    isLocalUser: false,
    isSparringBot: true,
    rankTier: overall >= 90 ? 'Diamond Voice' : overall >= 83 ? 'Platinum Booth' : 'Gold Contender',
    arenaPoints: 1450 + idx * 95,
    winRate: 54 + (idx % 28),
    status: submitted ? 'submitted' : seatIndex === 0 ? 'mic_active' : 'ready',
    micMuted: false,
    takeTitle: submitted ? `${handle} Arena Cut (${squads[idx % squads.length]})` : undefined,
    lineDelivered:
      lineText ||
      (team === 'A'
        ? 'Hold the perimeter! We move on my breath mark!'
        : 'You think a shaky line can stop us? Listen closely!'),
    audioDurationSec: 5.8 + (seatIndex % 3) * 0.9,
    synthPitchHz: basePitch,
    pitchContour: Array.from({length: 14}, (_, k) =>
      Math.round(basePitch + Math.sin(k * 0.7 + idx) * 16),
    ),
    aiScore: submitted
      ? {
          constancy,
          emotionControl,
          timingSync,
          delivery,
          overall,
          breakCount: overall >= 87 ? 0 : 1,
          modelLabel: 'VoiceForge Acoustic Engine',
        }
      : undefined,
  };
}

export function createArenaRoom(
  state: ArenaState,
  params: {
    title: string;
    format: ArenaFormat;
    promptTitle: string;
    sceneScript: string;
    sceneGenre: string;
    targetLanguage: string;
    roundTimerSec?: number;
    fillSparringBots?: boolean;
  },
): {state: ArenaState; createdMatch: ArenaMatch} {
  const cfg = ARENA_FORMAT_META[params.format];
  const nowIso = new Date().toISOString();
  const suffix = Math.floor(100 + Math.random() * 899);
  const roomCode = `VF-${params.format.toUpperCase()}-${suffix}`;
  const matchId = `arena-${Date.now()}-${suffix}`;

  const localPlayer: ArenaPlayerSlot = {
    id: state.localUserId,
    handle: state.localUserHandle,
    avatarTag: state.localUserHandle.slice(0, 2).toUpperCase(),
    team: 'A',
    seatIndex: 0,
    isHost: true,
    isLocalUser: true,
    isSparringBot: false,
    rankTier: state.localArenaPoints >= 2200 ? 'Master Director' : 'Arena Contender',
    arenaPoints: state.localArenaPoints,
    winRate:
      state.localMatches > 0 ? Math.round((state.localWins / state.localMatches) * 100) : 0,
    status: 'ready',
    micMuted: false,
  };

  const players: ArenaPlayerSlot[] = [localPlayer];
  if (params.fillSparringBots) {
    for (let s = 1; s < cfg.teamSize; s++) {
      players.push(buildBotSlot(suffix + s, 'A', s, params.format, false));
    }
    for (let s = 0; s < cfg.teamSize; s++) {
      players.push(buildBotSlot(suffix + s + 3, 'B', s, params.format, false));
    }
  } else {
    // Seed 1 sparring opponent in Team B so 1v1 or squad room is immediately playable
    players.push(buildBotSlot(suffix + 2, 'B', 0, params.format, false));
  }

  const createdMatch: ArenaMatch = {
    id: matchId,
    roomCode,
    title: params.title.trim() || `${cfg.label} Room`,
    format: params.format,
    promptTitle: params.promptTitle.trim() || 'Dramatic Confrontation Beat',
    sceneScript:
      params.sceneScript.trim() ||
      'COMMANDER: Hold your breath anchor — every syllable lands on frame!',
    sceneGenre: params.sceneGenre || 'Anime & Character Dubbing',
    targetLanguage: params.targetLanguage || 'English',
    storyboardImage: '/images/scene_anime_summit_1795026142133.jpg',
    roundTimerSec: Math.max(30, Math.min(300, params.roundTimerSec || 90)),
    currentRoundSecLeft: Math.max(30, Math.min(300, params.roundTimerSec || 90)),
    status: 'lobby',
    hostHandle: state.localUserHandle,
    createdAt: nowIso,
    updatedAt: nowIso,
    players,
    videoTrackTitle: `${params.promptTitle.trim() || 'Arena Stage'} · Cut A`,
    videoDurationSec: 12,
    votes: {teamA: 0, teamB: 0},
    hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
  };

  const nextState: ArenaState = {
    ...state,
    matches: [createdMatch, ...state.matches],
    activeMatchId: createdMatch.id,
  };

  return {state: nextState, createdMatch};
}

export function fillOpenSeatsWithSparringSquad(
  state: ArenaState,
  matchId: string,
): ArenaState {
  const nextMatches = state.matches.map((m) => {
    if (m.id !== matchId) return m;
    const cfg = ARENA_FORMAT_META[m.format];
    const nextPlayers = [...m.players];

    (['A', 'B'] as const).forEach((team) => {
      const takenSeats = new Set(
        nextPlayers.filter((p) => p.team === team).map((p) => p.seatIndex),
      );
      for (let s = 0; s < cfg.teamSize; s++) {
        if (!takenSeats.has(s)) {
          nextPlayers.push(
            buildBotSlot(
              m.roomCode.length + s * 3,
              team,
              s,
              m.format,
              m.status !== 'lobby',
            ),
          );
        }
      }
    });

    return {
      ...m,
      players: nextPlayers,
      updatedAt: new Date().toISOString(),
    };
  });

  return {...state, matches: nextMatches};
}

export function joinArenaRoomByCode(
  state: ArenaState,
  roomCodeInput: string,
): {ok: boolean; reason?: string; state: ArenaState; matchId?: string} {
  const norm = roomCodeInput.trim().toUpperCase();
  if (!norm) {
    return {ok: false, reason: 'Enter a room invite code (e.g. VF-2V2-408).', state};
  }
  const found = state.matches.find(
    (m) => m.roomCode.toUpperCase() === norm || m.id.toUpperCase() === norm,
  );
  if (!found) {
    return {ok: false, reason: `No Arena room found for code "${norm}".`, state};
  }

  const alreadyIn = found.players.some((p) => p.isLocalUser || p.id === state.localUserId);
  if (alreadyIn) {
    return {ok: true, state: {...state, activeMatchId: found.id}, matchId: found.id};
  }

  const cfg = ARENA_FORMAT_META[found.format];
  const teamACount = found.players.filter((p) => p.team === 'A').length;
  const teamBCount = found.players.filter((p) => p.team === 'B').length;
  const targetTeam: ArenaTeamId | null =
    teamACount < cfg.teamSize ? 'A' : teamBCount < cfg.teamSize ? 'B' : null;

  if (!targetTeam) {
    // Allow joining as spectator on active room even if 100% full
    return {
      ok: true,
      state: {...state, activeMatchId: found.id},
      matchId: found.id,
      reason: 'Room roster is full — joined in Spectator & Voting mode.',
    };
  }

  const takenSeats = new Set(
    found.players.filter((p) => p.team === targetTeam).map((p) => p.seatIndex),
  );
  let openSeat = 0;
  while (takenSeats.has(openSeat) && openSeat < cfg.teamSize) openSeat++;

  const joinedSlot: ArenaPlayerSlot = {
    id: state.localUserId,
    handle: state.localUserHandle,
    avatarTag: state.localUserHandle.slice(0, 2).toUpperCase(),
    team: targetTeam,
    seatIndex: openSeat,
    isHost: false,
    isLocalUser: true,
    isSparringBot: false,
    rankTier: 'Arena Contender',
    arenaPoints: state.localArenaPoints,
    winRate:
      state.localMatches > 0 ? Math.round((state.localWins / state.localMatches) * 100) : 0,
    status: 'ready',
    micMuted: false,
  };

  const nextMatches = state.matches.map((m) =>
    m.id === found.id
      ? {...m, players: [...m.players, joinedSlot], updatedAt: new Date().toISOString()}
      : m,
  );
  return {
    ok: true,
    state: {...state, matches: nextMatches, activeMatchId: found.id},
    matchId: found.id,
  };
}

export function swapPlayerTeam(
  state: ArenaState,
  matchId: string,
  playerId: string,
): {ok: boolean; reason?: string; state: ArenaState} {
  const match = state.matches.find((m) => m.id === matchId);
  if (!match) return {ok: false, reason: 'Room not found.', state};
  const player = match.players.find((p) => p.id === playerId);
  if (!player) return {ok: false, reason: 'Player not in room.', state};

  const targetTeam: ArenaTeamId = player.team === 'A' ? 'B' : 'A';
  const cfg = ARENA_FORMAT_META[match.format];
  const targetPlayers = match.players.filter((p) => p.team === targetTeam);
  if (targetPlayers.length >= cfg.teamSize) {
    return {ok: false, reason: `Team ${targetTeam} is already full (${cfg.teamSize}/${cfg.teamSize}).`, state};
  }
  const takenSeats = new Set(targetPlayers.map((p) => p.seatIndex));
  let seatIndex = 0;
  while (takenSeats.has(seatIndex) && seatIndex < cfg.teamSize) seatIndex++;

  const nextMatches = state.matches.map((m) => {
    if (m.id !== matchId) return m;
    return {
      ...m,
      players: m.players.map((p) =>
        p.id === playerId ? {...p, team: targetTeam, seatIndex} : p,
      ),
      updatedAt: new Date().toISOString(),
    };
  });

  return {ok: true, state: {...state, matches: nextMatches}};
}

export function submitPlayerPerformance(
  state: ArenaState,
  matchId: string,
  playerId: string,
  submission: {
    takeId?: string;
    takeTitle: string;
    audioDurationSec: number;
    synthPitchHz?: number;
    pitchContour?: number[];
    lineDelivered?: string;
    aiScore: ArenaAiBreakdown;
  },
): ArenaState {
  let awardWinPointDelta = 0;
  let awardMatchesDelta = 0;
  let awardWinsDelta = 0;

  const nextMatches = state.matches.map((m) => {
    if (m.id !== matchId) return m;
    const cfg = ARENA_FORMAT_META[m.format];

    // Ensure opponent team has AI-scored takes so hybrid match comparison is immediate & fair
    const updatedPlayers = m.players.map((p) => {
      if (p.id === playerId) {
        return {
          ...p,
          status: 'submitted' as ArenaSlotStatus,
          takeId: submission.takeId,
          takeTitle: submission.takeTitle,
          audioDurationSec: submission.audioDurationSec,
          synthPitchHz: submission.synthPitchHz ?? 155,
          pitchContour: submission.pitchContour,
          lineDelivered: submission.lineDelivered || m.sceneScript,
          aiScore: submission.aiScore,
        };
      }
      if (p.isSparringBot && !p.aiScore) {
        const bot = buildBotSlot(
          m.roomCode.length + p.seatIndex,
          p.team,
          p.seatIndex,
          m.format,
          true,
          p.lineDelivered,
        );
        return {...p, status: 'submitted' as ArenaSlotStatus, takeTitle: bot.takeTitle, aiScore: bot.aiScore, pitchContour: bot.pitchContour};
      }
      return p;
    });

    const nextMatch: ArenaMatch = {
      ...m,
      status: m.status === 'lobby' ? 'voting' : m.status,
      players: updatedPlayers,
      updatedAt: new Date().toISOString(),
    };
    const hybrid = computeMatchWinner(nextMatch);
    nextMatch.winnerTeam = hybrid.winnerTeam;

    if (m.status === 'lobby') {
      const localPlayer = updatedPlayers.find((p) => p.id === playerId);
      awardMatchesDelta = 1;
      if (localPlayer && hybrid.winnerTeam === localPlayer.team) {
        awardWinsDelta = 1;
        awardWinPointDelta = cfg.winPoints;
      } else {
        awardWinPointDelta = cfg.participationPoints;
      }
    }

    return nextMatch;
  });

  return {
    ...state,
    localArenaPoints: state.localArenaPoints + awardWinPointDelta,
    localWins: state.localWins + awardWinsDelta,
    localMatches: state.localMatches + awardMatchesDelta,
    matches: nextMatches,
  };
}

export function buildSeededArenaMatches(localUserId: string, localUserHandle: string): ArenaMatch[] {
  const now = Date.now();
  const ts = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();

  // 1. Live 1v1 Voting Match
  const match1v1: ArenaMatch = {
    id: 'match-1v1-tokyo',
    roomCode: 'VF-1V1-804',
    title: 'Tokyo Rooftop Showdown',
    format: '1v1',
    promptTitle: 'Rain-Soaked Final Oath',
    sceneScript:
      'HERO: Even if the sky tears open tonight, my voice will reach the bottom floor — stand down!',
    sceneGenre: 'Anime & Character Dubbing',
    targetLanguage: 'English',
    storyboardImage: '/images/scene_anime_summit_1795026142133.jpg',
    roundTimerSec: 90,
    currentRoundSecLeft: 42,
    status: 'voting',
    hostHandle: 'KaitoVA',
    createdAt: ts(18),
    updatedAt: ts(2),
    players: [
      buildBotSlot(1, 'A', 0, '1v1', true, 'Even if the sky tears open tonight, my voice reaches every floor!'),
      buildBotSlot(2, 'B', 0, '1v1', true, 'You call that projection? Let me show you real resonance under pressure!'),
    ],
    videoTrackTitle: 'Anime Confrontation Cut · 1080p Reference',
    videoDurationSec: 14,
    votes: {teamA: 34, teamB: 29},
    hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
  };
  match1v1.winnerTeam = computeMatchWinner(match1v1).winnerTeam;

  // 2. 2v2 Open Squad Lobby where Local User is seated
  const match2v2: ArenaMatch = {
    id: 'match-2v2-dispatch',
    roomCode: 'VF-2V2-408',
    title: 'Cyberpunk Dispatch Duo Lobby',
    format: '2v2',
    promptTitle: 'Orbital Breach Comms',
    sceneScript:
      'CAPTAIN: Seal Sector 4 before the telemetry drops!\nENGINEER: Holding airflow steady — rerouting relay now!',
    sceneGenre: 'Video Game Combat & Comms',
    targetLanguage: 'English',
    storyboardImage: '/images/hero_dubbing_studio_1795026140984.jpg',
    roundTimerSec: 120,
    currentRoundSecLeft: 120,
    status: 'lobby',
    hostHandle: localUserHandle,
    createdAt: ts(8),
    updatedAt: ts(1),
    players: [
      {
        id: localUserId,
        handle: localUserHandle,
        avatarTag: localUserHandle.slice(0, 2).toUpperCase(),
        team: 'A',
        seatIndex: 0,
        isHost: true,
        isLocalUser: true,
        isSparringBot: false,
        rankTier: 'Arena Contender',
        arenaPoints: 0,
        winRate: 0,
        status: 'ready',
        micMuted: false,
      },
      buildBotSlot(4, 'A', 1, '2v2', false),
      buildBotSlot(5, 'B', 0, '2v2', false),
      buildBotSlot(6, 'B', 1, '2v2', false),
    ],
    videoTrackTitle: 'Sci-Fi Breach Reel · Cut 02',
    videoDurationSec: 16,
    votes: {teamA: 12, teamB: 10},
    hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
  };

  // 3. 4v4 Squad Clash
  const match4v4: ArenaMatch = {
    id: 'match-4v4-crimson',
    roomCode: 'VF-4V4-912',
    title: 'Shonen 4v4 Ensemble Clash',
    format: '4v4',
    promptTitle: 'Four-Corner Barrier Defense',
    sceneScript:
      'SQUAD LEAD: Anchor breath on count three — sustain pitch across the final crest!',
    sceneGenre: 'Movie Trailer Narration',
    targetLanguage: 'English',
    storyboardImage: '/images/scene_noir_rain_1795026141593.jpg',
    roundTimerSec: 150,
    currentRoundSecLeft: 0,
    status: 'completed',
    hostHandle: 'RohanDubs',
    createdAt: ts(65),
    updatedAt: ts(12),
    players: [
      ...[0, 1, 2, 3].map((s) => buildBotSlot(10 + s, 'A', s, '4v4', true)),
      ...[0, 1, 2, 3].map((s) => buildBotSlot(20 + s, 'B', s, '4v4', true)),
    ],
    videoTrackTitle: 'Trailer Ensemble Cut · 4v4 Finals',
    videoDurationSec: 22,
    votes: {teamA: 88, teamB: 74},
    hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
  };
  match4v4.winnerTeam = computeMatchWinner(match4v4).winnerTeam;

  // 4. 8v8 Grand Cast War
  const match8v8: ArenaMatch = {
    id: 'match-8v8-grand',
    roomCode: 'VF-8V8-999',
    title: 'Grand Studio 8v8 Championship',
    format: '8v8',
    promptTitle: '16-Voice Opera & Action Chorus',
    sceneScript:
      'ENSEMBLE DIRECTOR: Keep full diaphragm projection — zero throat cracking on the crescendo!',
    sceneGenre: 'Documentary & Storytelling',
    targetLanguage: 'English',
    storyboardImage: '/images/scene_doc_fjord_1795026142616.jpg',
    roundTimerSec: 180,
    currentRoundSecLeft: 75,
    status: 'voting',
    hostHandle: 'ElenaResonance',
    createdAt: ts(35),
    updatedAt: ts(3),
    players: [
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((s) => buildBotSlot(30 + s, 'A', s, '8v8', true)),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((s) => buildBotSlot(40 + s, 'B', s, '8v8', true)),
    ],
    videoTrackTitle: 'Grand Championship Stage Video · 8v8',
    videoDurationSec: 28,
    votes: {teamA: 194, teamB: 205},
    hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
  };
  match8v8.winnerTeam = computeMatchWinner(match8v8).winnerTeam;

  return [match2v2, match1v1, match4v4, match8v8];
}

const SEEDED_RANK_TEMPLATES: Array<
  Omit<ArenaLeaderboardEntry, 'rank' | 'rewardTier'> & {baseRankHint: number}
> = [
  {baseRankHint: 1, userId: 'u-top-1', handle: 'KaitoVA', region: 'JP / Global', squadTag: 'KuroAudio', arenaPoints: 3420, xp: 8900, wins: 48, matches: 56, winRate: 86, bestFormat: '1v1', avgAiScore: 95, avgBreakFreeRate: 97, seasonBadge: 'Apex Sovereign'},
  {baseRankHint: 2, userId: 'u-top-2', handle: 'ElenaResonance', region: 'EU', squadTag: 'VelvetVox', arenaPoints: 3290, xp: 8410, wins: 44, matches: 54, winRate: 81, bestFormat: '8v8', avgAiScore: 94, avgBreakFreeRate: 96, seasonBadge: 'Grand Cast Captain'},
  {baseRankHint: 3, userId: 'u-top-3', handle: 'RohanDubs', region: 'IN', squadTag: 'MumbaiADR', arenaPoints: 3180, xp: 7920, wins: 41, matches: 52, winRate: 79, bestFormat: '4v4', avgAiScore: 93, avgBreakFreeRate: 95, seasonBadge: 'Director Elite'},
  {baseRankHint: 5, userId: 'u-top-5', handle: 'MinaEcho', region: 'KR', squadTag: 'SeoulPulse', arenaPoints: 2940, xp: 7100, wins: 36, matches: 49, winRate: 73, bestFormat: '2v2', avgAiScore: 91, avgBreakFreeRate: 93, seasonBadge: 'Mythic Practice Tier'},
  {baseRankHint: 8, userId: 'u-top-8', handle: 'MarcusSubBass', region: 'US', squadTag: 'TitanRack', arenaPoints: 2760, xp: 6450, wins: 33, matches: 47, winRate: 70, bestFormat: '1v1', avgAiScore: 90, avgBreakFreeRate: 92, seasonBadge: 'Mythic Practice Tier'},
  {baseRankHint: 14, userId: 'u-cash-14', handle: 'AriaAnime', region: 'SG', squadTag: 'SoraClan', arenaPoints: 2540, xp: 5800, wins: 29, matches: 44, winRate: 66, bestFormat: '2v2', avgAiScore: 89, avgBreakFreeRate: 90, seasonBadge: 'Master Practice Tier'},
  {baseRankHint: 28, userId: 'u-cash-28', handle: 'DevCrimson', region: 'IN', squadTag: 'DelhiStage', arenaPoints: 2380, xp: 5120, wins: 25, matches: 39, winRate: 64, bestFormat: '4v4', avgAiScore: 88, avgBreakFreeRate: 89, seasonBadge: 'Master Practice Tier'},
  {baseRankHint: 62, userId: 'u-cash-62', handle: 'YukiFoley', region: 'JP', squadTag: 'OsakaWave', arenaPoints: 2150, xp: 4590, wins: 22, matches: 36, winRate: 61, bestFormat: '8v8', avgAiScore: 86, avgBreakFreeRate: 88, seasonBadge: 'Master Practice Tier'},
  {baseRankHint: 96, userId: 'u-cash-96', handle: 'NoahADR', region: 'UK', squadTag: 'ThamesDub', arenaPoints: 1990, xp: 4100, wins: 19, matches: 33, winRate: 58, bestFormat: '1v1', avgAiScore: 85, avgBreakFreeRate: 86, seasonBadge: 'Master Practice Tier'},
  {baseRankHint: 140, userId: 'u-vouch-140', handle: 'TaraVibe', region: 'CA', squadTag: 'MapleMic', arenaPoints: 1840, xp: 3650, wins: 16, matches: 29, winRate: 55, bestFormat: '2v2', avgAiScore: 84, avgBreakFreeRate: 85, seasonBadge: 'Pro Practice Tier'},
  {baseRankHint: 310, userId: 'u-vouch-310', handle: 'KenjiThunder', region: 'JP', squadTag: 'KuroAudio', arenaPoints: 1680, xp: 3180, wins: 14, matches: 27, winRate: 52, bestFormat: '4v4', avgAiScore: 82, avgBreakFreeRate: 84, seasonBadge: 'Pro Practice Tier'},
  {baseRankHint: 640, userId: 'u-vouch-640', handle: 'NiaWhisper', region: 'BR', squadTag: 'RioStudio', arenaPoints: 1510, xp: 2620, wins: 11, matches: 24, winRate: 46, bestFormat: '1v1', avgAiScore: 80, avgBreakFreeRate: 82, seasonBadge: 'Pro Practice Tier'},
  {baseRankHint: 920, userId: 'u-vouch-920', handle: 'LeoTenor', region: 'DE', squadTag: 'BerlinBooth', arenaPoints: 1360, xp: 2140, wins: 9, matches: 21, winRate: 43, bestFormat: '8v8', avgAiScore: 79, avgBreakFreeRate: 80, seasonBadge: 'Contender Practice Tier'},
];

/**
 * Builds the global / seasonal leaderboard merging ranked contenders and the live local user.
 * Maps points smoothly across Ranks 1..1000+ so every tier (Top 1-10, 11-100, 101-1000) is inspectable.
 */
export function buildArenaLeaderboard(
  state: ArenaState,
  userSummary: {totalXp: number; avgScore: number; totalRecordings: number},
  filter: {
    scope?: 'global' | 'seasonal' | 'solo_1v1' | 'squads';
    search?: string;
  } = {},
): {entries: ArenaLeaderboardEntry[]; currentUserEntry: ArenaLeaderboardEntry} {
  const userPoints = Math.max(
    1200,
    state.localArenaPoints + Math.round(userSummary.totalXp * 0.25),
  );
  const userWins = state.localWins;
  const userMatches = Math.max(state.localMatches, userWins);
  const userWinRate = userMatches > 0 ? Math.round((userWins / userMatches) * 100) : 0;

  // Estimate full-ladder rank from points using calibrated season curve
  const estimateLadderRank = (pts: number): number => {
    if (pts >= 3420) return 1;
    if (pts >= 3290) return 2;
    if (pts >= 3180) return 3;
    if (pts >= 2700) return Math.min(10, Math.max(4, Math.round(10 - ((pts - 2700) / 480) * 6)));
    if (pts >= 1960) return Math.min(100, Math.max(11, Math.round(100 - ((pts - 1960) / 740) * 89)));
    if (pts >= 1320) return Math.min(1000, Math.max(101, Math.round(1000 - ((pts - 1320) / 640) * 899)));
    return Math.max(1001, Math.round(1001 + (1320 - pts) * 2));
  };

  const userRank = estimateLadderRank(userPoints);
  const currentUserEntry: ArenaLeaderboardEntry = {
    rank: userRank,
    userId: state.localUserId,
    handle: state.localUserHandle,
    region: 'Local Studio',
    squadTag: state.localSquadTag || 'VoiceForge',
    arenaPoints: userPoints,
    xp: userSummary.totalXp,
    wins: userWins,
    matches: userMatches,
    winRate: userWinRate,
    bestFormat: '2v2',
    avgAiScore: userSummary.avgScore > 0 ? userSummary.avgScore : 82,
    avgBreakFreeRate: userSummary.avgScore > 0 ? Math.min(99, userSummary.avgScore + 3) : 84,
    seasonBadge:
      userRank <= 10
        ? 'Mythic Demo Badge'
        : userRank <= 100
          ? 'Master Demo Badge'
          : userRank <= 1000
            ? 'Pro Contender Badge'
            : 'Arena Contender',
    rewardTier: getRewardTierForRank(userRank),
    isLocalUser: true,
  };

  const seasonalFactor = filter.scope === 'seasonal' ? 0.92 : 1;
  const seededRows: ArenaLeaderboardEntry[] = SEEDED_RANK_TEMPLATES.map((tpl) => {
    const pts = Math.round(tpl.arenaPoints * seasonalFactor);
    const rank = tpl.baseRankHint;
    return {
      rank,
      userId: tpl.userId,
      handle: tpl.handle,
      region: tpl.region,
      squadTag: tpl.squadTag,
      arenaPoints: pts,
      xp: Math.round(tpl.xp * seasonalFactor),
      wins: tpl.wins,
      matches: tpl.matches,
      winRate: tpl.winRate,
      bestFormat: tpl.bestFormat,
      avgAiScore: tpl.avgAiScore,
      avgBreakFreeRate: tpl.avgBreakFreeRate,
      seasonBadge: tpl.seasonBadge,
      rewardTier: getRewardTierForRank(rank),
    };
  });

  let merged = [...seededRows, currentUserEntry].sort(
    (a, b) => b.arenaPoints - a.arenaPoints,
  );

  // Ensure displayed ranks strictly increase monotonically with descending arenaPoints
  let prevRank = 0;
  let updatedCurrentUser = currentUserEntry;
  merged = merged.map((entry) => {
    const r = Math.max(prevRank + 1, entry.rank);
    prevRank = r;
    const nextEntry = {
      ...entry,
      rank: r,
      rewardTier: getRewardTierForRank(r),
    };
    if (entry.isLocalUser) {
      updatedCurrentUser = nextEntry;
    }
    return nextEntry;
  });

  if (filter.scope === 'solo_1v1') {
    merged = merged.filter((e) => e.bestFormat === '1v1');
  } else if (filter.scope === 'squads') {
    merged = merged.filter((e) => e.bestFormat !== '1v1');
  }

  const q = (filter.search || '').trim().toLowerCase();
  if (q) {
    merged = merged.filter(
      (e) =>
        e.handle.toLowerCase().includes(q) ||
        e.squadTag.toLowerCase().includes(q) ||
        e.region.toLowerCase().includes(q),
    );
  }

  return {entries: merged, currentUserEntry: updatedCurrentUser};
}

const ARENA_STORAGE_KEY = 'voiceforge_arena_state_v1';
const ARENA_IDB_NAME = 'voiceforge_arena_idb';
const ARENA_IDB_STORE = 'arena_state';
const ARENA_VIDEO_STORE = 'arena_videos';
const MAX_PERSISTED_VIDEO_BYTES = 50 * 1024 * 1024;

function openArenaIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(ARENA_IDB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ARENA_IDB_STORE)) {
          db.createObjectStore(ARENA_IDB_STORE, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(ARENA_VIDEO_STORE)) {
          db.createObjectStore(ARENA_VIDEO_STORE, {keyPath: 'matchId'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveArenaMatchVideoToIdb(
  matchId: string,
  blob: Blob,
  fileName: string,
): Promise<boolean> {
  if (!matchId || !blob || blob.size > MAX_PERSISTED_VIDEO_BYTES) return false;
  const db = await openArenaIdb();
  if (!db) return false;
  try {
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(ARENA_VIDEO_STORE, 'readwrite');
      tx.objectStore(ARENA_VIDEO_STORE).put({
        matchId,
        blob,
        fileName,
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function loadArenaMatchVideoFromIdb(
  matchId: string,
): Promise<{blob: Blob; fileName: string} | null> {
  if (!matchId) return null;
  const db = await openArenaIdb();
  if (!db) return null;
  try {
    return await new Promise<{blob: Blob; fileName: string} | null>((resolve) => {
      const tx = db.transaction(ARENA_VIDEO_STORE, 'readonly');
      const req = tx.objectStore(ARENA_VIDEO_STORE).get(matchId);
      req.onsuccess = () => {
        const rec = req.result as {blob?: Blob; fileName?: string} | undefined;
        if (rec?.blob) {
          resolve({blob: rec.blob, fileName: rec.fileName || 'Attached Match Video'});
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function saveArenaStateToIdb(state: ArenaState): Promise<void> {
  const db = await openArenaIdb();
  if (!db) return;
  const serializable: ArenaState = {
    ...state,
    matches: state.matches.map((m) => ({
      ...m,
      customVideoUrl: undefined,
      videoNeedsReattach: Boolean(m.videoFileName || m.videoNeedsReattach),
    })),
  };
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(ARENA_IDB_STORE, 'readwrite');
      tx.objectStore(ARENA_IDB_STORE).put({id: 'primary', payload: serializable});
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function loadArenaStateFromIdb(): Promise<ArenaState | null> {
  const db = await openArenaIdb();
  if (!db) return null;
  try {
    return await new Promise<ArenaState | null>((resolve) => {
      const tx = db.transaction(ARENA_IDB_STORE, 'readonly');
      const req = tx.objectStore(ARENA_IDB_STORE).get('primary');
      req.onsuccess = () => {
        const record = req.result as {payload?: ArenaState} | undefined;
        resolve(record?.payload || null);
      };
      req.onerror = () => resolve(null);
    });
  } finally {
    db.close();
  }
}

export function createInitialArenaState(): ArenaState {
  const localUserId = 'local-performer-1';
  const localUserHandle = 'StudioPerformer';
  const matches = buildSeededArenaMatches(localUserId, localUserHandle);
  return {
    seasonNumber: 4,
    seasonTitle: 'Season 4: Resonance Clash',
    seasonEndsLabel: 'Ends Dec 31, 2026',
    localUserId,
    localUserHandle,
    localSquadTag: 'VF-Studio',
    localArenaPoints: 0,
    localWins: 0,
    localMatches: 0,
    matches,
    activeMatchId: matches[0].id,
    votedMatchMap: {},
    rewardClaims: [],
  };
}

export function loadArenaState(): ArenaState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialArenaState();
  }
  try {
    const raw = window.localStorage.getItem(ARENA_STORAGE_KEY);
    if (!raw) return createInitialArenaState();
    const parsed = JSON.parse(raw) as Partial<ArenaState>;
    if (!parsed || !Array.isArray(parsed.matches) || parsed.matches.length === 0) {
      return createInitialArenaState();
    }
    const base = createInitialArenaState();
    return {
      ...base,
      ...parsed,
      // Clear transient blob URLs on reload while preserving filename so UI can restore from IDB or notify user
      matches: parsed.matches.map((m) => ({
        ...m,
        customVideoUrl: undefined,
        videoNeedsReattach: Boolean(m.videoFileName || m.videoNeedsReattach),
      })),
      votedMatchMap: parsed.votedMatchMap || {},
      rewardClaims: Array.isArray(parsed.rewardClaims) ? parsed.rewardClaims : [],
    };
  } catch {
    return createInitialArenaState();
  }
}

export function saveArenaState(state: ArenaState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const serializable: ArenaState = {
      ...state,
      matches: state.matches.map((m) => ({
        ...m,
        customVideoUrl: undefined,
        videoNeedsReattach: Boolean(m.videoFileName || m.videoNeedsReattach),
      })),
    };
    window.localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(serializable));
    void saveArenaStateToIdb(serializable);
  } catch {
    // ignore small storage errors cleanly
  }
}

export function submitArenaRewardClaim(
  state: ArenaState,
  claimInput: {
    tier: ArenaRewardTier;
    rankAtClaim: number;
    recipientName: string;
    contactEmail: string;
    deliveryDetail: string;
  },
): {ok: boolean; reason?: string; state: ArenaState} {
  if (claimInput.tier === 'contender') {
    return {
      ok: false,
      reason: 'Reach Rank 1000 or higher to unlock Season Reward claims.',
      state,
    };
  }
  if (!claimInput.recipientName.trim() || !claimInput.contactEmail.includes('@') || !claimInput.deliveryDetail.trim()) {
    return {
      ok: false,
      reason: 'Enter your full name, verified contact email, and shipping address / payout / voucher handle.',
      state,
    };
  }
  const newClaim: ArenaRewardClaim = {
    id: `claim-${Date.now()}`,
    tier: claimInput.tier,
    rankAtClaim: claimInput.rankAtClaim,
    recipientName: claimInput.recipientName.trim(),
    contactEmail: claimInput.contactEmail.trim(),
    deliveryDetail: claimInput.deliveryDetail.trim(),
    claimedAt: new Date().toISOString(),
    status: 'submitted_pending_audit',
  };
  const nextState: ArenaState = {
    ...state,
    rewardClaims: [newClaim, ...state.rewardClaims],
  };
  return {ok: true, state: nextState};
}
