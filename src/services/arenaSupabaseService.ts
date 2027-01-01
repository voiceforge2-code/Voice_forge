/**
 * Real cross-device Supabase Multiplayer Arena adapter.
 * Connects to Postgres (`arena_rooms`, `arena_players`, `arena_votes`, `arena_profiles`,
 * `arena_leaderboard`), Storage (`arena-takes`), RPC (`finalize_arena_match`), and Realtime.
 */

import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {
  ARENA_FORMAT_META,
  computeMatchWinner,
  getRewardTierForRank,
  type ArenaAiBreakdown,
  type ArenaFormat,
  type ArenaLeaderboardEntry,
  type ArenaMatch,
  type ArenaMatchStatus,
  type ArenaPlayerSlot,
  type ArenaSlotStatus,
  type ArenaTeamId,
  type ArenaVoteReceipt,
} from './arenaService';

const ARENA_BUCKET = 'arena-takes';

interface RoomRow {
  id: string;
  room_code: string;
  title: string;
  format: ArenaFormat;
  prompt_title: string;
  script_text: string;
  scene_genre: string;
  target_language: string;
  round_timer_sec: number;
  round_ends_at: string | null;
  status: ArenaMatchStatus;
  host_user_id: string;
  host_handle: string;
  video_track_title: string;
  video_duration_sec: number;
  winner_team: ArenaTeamId | 'draw' | null;
  finalized_at: string | null;
  created_at: string;
  updated_at: string;
}

interface PlayerRow {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  team: ArenaTeamId;
  seat_index: number;
  is_host: boolean;
  status: ArenaSlotStatus;
  take_title: string | null;
  line_delivered: string | null;
  audio_url: string | null;
  audio_duration_sec: number | null;
  synth_pitch_hz: number | null;
  ai_score: ArenaAiBreakdown | null;
}

interface VoteRow {
  room_id: string;
  voter_user_id: string;
  team: ArenaTeamId;
  created_at: string;
}

interface LeaderboardRow {
  rank: number;
  user_id: string;
  display_name: string;
  squad_tag: string;
  region: string;
  arena_points: number;
  wins: number;
  matches: number;
  win_rate: number;
  best_format: ArenaFormat;
  avg_ai_score: number;
}

export interface OnlineArenaProbeResult {
  configured: boolean;
  schemaReady: boolean;
  reason?: string;
}

function getStoryboardForGenre(genre: string): string {
  const low = (genre || '').toLowerCase();
  if (low.includes('anime')) return '/images/scene_anime_summit_1795026142133.jpg';
  if (low.includes('doc')) return '/images/scene_doc_fjord_1795026142616.jpg';
  if (low.includes('noir') || low.includes('trailer')) return '/images/scene_noir_rain_1795026141593.jpg';
  return '/images/hero_dubbing_studio_1795026140984.jpg';
}

function buildAudioExtension(mimeType: string): string {
  const low = (mimeType || '').toLowerCase();
  if (low.includes('wav')) return 'wav';
  if (low.includes('ogg')) return 'ogg';
  if (low.includes('mpeg') || low.includes('mp3')) return 'mp3';
  if (low.includes('mp4') || low.includes('m4a') || low.includes('aac')) return 'm4a';
  return 'webm';
}

export async function probeOnlineArenaStatus(): Promise<OnlineArenaProbeResult> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      schemaReady: false,
      reason: 'Supabase env vars (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY) are not configured on this build.',
    };
  }
  try {
    const {error} = await supabase.from('arena_rooms').select('id').limit(1);
    if (error) {
      return {
        configured: true,
        schemaReady: false,
        reason: `Run supabase/arena_schema.sql in Supabase SQL Editor once to enable live rooms (${error.message}).`,
      };
    }
    return {configured: true, schemaReady: true};
  } catch (err) {
    return {
      configured: true,
      schemaReady: false,
      reason: err instanceof Error ? err.message : 'Unable to reach Supabase Arena tables.',
    };
  }
}

export async function ensureOnlineArenaProfile(
  userId: string,
  displayName: string,
  squadTag = 'VF-Studio',
): Promise<void> {
  if (!isSupabaseConfigured() || !userId) return;
  const cleanName = (displayName || 'StudioPerformer').trim().slice(0, 24) || 'StudioPerformer';
  await supabase.from('arena_profiles').upsert(
    {
      user_id: userId,
      display_name: cleanName,
      squad_tag: squadTag.trim().slice(0, 20) || 'VF-Studio',
    },
    {onConflict: 'user_id'},
  );
}

export async function fetchOnlineArenaRooms(
  currentUserId?: string | null,
): Promise<{
  ok: boolean;
  matches: ArenaMatch[];
  votedMatchMap: Record<string, ArenaVoteReceipt>;
  reason?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {ok: false, matches: [], votedMatchMap: {}, reason: 'Supabase is not configured.'};
  }
  try {
    const {data: roomsData, error: roomsErr} = await supabase
      .from('arena_rooms')
      .select('*')
      .order('created_at', {ascending: false})
      .limit(40);
    if (roomsErr) {
      return {ok: false, matches: [], votedMatchMap: {}, reason: roomsErr.message};
    }
    const rooms = (roomsData || []) as RoomRow[];
    if (rooms.length === 0) {
      return {ok: true, matches: [], votedMatchMap: {}};
    }

    const roomIds = rooms.map((r) => r.id);
    const [{data: playersData}, {data: votesData}] = await Promise.all([
      supabase.from('arena_players').select('*').in('room_id', roomIds),
      supabase.from('arena_votes').select('room_id, voter_user_id, team, created_at').in('room_id', roomIds),
    ]);

    const playersByRoom = new Map<string, ArenaPlayerSlot[]>();
    for (const row of (playersData || []) as PlayerRow[]) {
      const slot: ArenaPlayerSlot = {
        id: row.user_id,
        handle: row.display_name,
        avatarTag: row.display_name.slice(0, 2).toUpperCase(),
        team: row.team,
        seatIndex: row.seat_index,
        isHost: Boolean(row.is_host),
        isLocalUser: Boolean(currentUserId && row.user_id === currentUserId),
        isSparringBot: false,
        rankTier: row.is_host ? 'Room Host' : 'Live Contender',
        arenaPoints: 0,
        winRate: 0,
        status: row.status,
        micMuted: false,
        takeTitle: row.take_title || undefined,
        lineDelivered: row.line_delivered || undefined,
        audioUrl: row.audio_url || undefined,
        audioDurationSec: row.audio_duration_sec ? Number(row.audio_duration_sec) : undefined,
        synthPitchHz: row.synth_pitch_hz ? Number(row.synth_pitch_hz) : undefined,
        aiScore: row.ai_score || undefined,
      };
      const existing = playersByRoom.get(row.room_id) || [];
      existing.push(slot);
      playersByRoom.set(row.room_id, existing);
    }

    const votesByRoom = new Map<string, {teamA: number; teamB: number}>();
    const votedMatchMap: Record<string, ArenaVoteReceipt> = {};
    for (const v of (votesData || []) as VoteRow[]) {
      const cur = votesByRoom.get(v.room_id) || {teamA: 0, teamB: 0};
      if (v.team === 'A') cur.teamA += 1;
      else cur.teamB += 1;
      votesByRoom.set(v.room_id, cur);

      if (currentUserId && v.voter_user_id === currentUserId) {
        votedMatchMap[v.room_id] = {
          matchId: v.room_id,
          votedTeam: v.team,
          votedAt: v.created_at,
          voterId: v.voter_user_id,
        };
      }
    }

    const matches: ArenaMatch[] = rooms.map((r) => {
      const players = (playersByRoom.get(r.id) || []).sort((a, b) =>
        a.team === b.team ? a.seatIndex - b.seatIndex : a.team.localeCompare(b.team),
      );
      const votes = votesByRoom.get(r.id) || {teamA: 0, teamB: 0};
      const roundEndsAtMs = r.round_ends_at ? Date.parse(r.round_ends_at) : NaN;
      const computedSecLeft =
        r.status === 'completed'
          ? 0
          : r.status === 'live' && Number.isFinite(roundEndsAtMs)
            ? Math.max(0, Math.ceil((roundEndsAtMs - Date.now()) / 1000))
            : r.round_timer_sec;
      const baseMatch: ArenaMatch = {
        id: r.id,
        roomCode: r.room_code,
        title: r.title,
        format: r.format,
        promptTitle: r.prompt_title,
        sceneScript: r.script_text,
        sceneGenre: r.scene_genre,
        targetLanguage: r.target_language,
        storyboardImage: getStoryboardForGenre(r.scene_genre),
        roundTimerSec: r.round_timer_sec,
        currentRoundSecLeft: computedSecLeft,
        status: r.status,
        hostHandle: r.host_handle,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        players,
        videoTrackTitle: r.video_track_title,
        videoDurationSec: r.video_duration_sec,
        votes,
        hybridScoreWeights: {aiWeight: 0.6, voteWeight: 0.4},
        winnerTeam: r.winner_team || undefined,
      };
      if (!baseMatch.winnerTeam && baseMatch.status !== 'lobby') {
        baseMatch.winnerTeam = computeMatchWinner(baseMatch).winnerTeam;
      }
      return baseMatch;
    });

    return {ok: true, matches, votedMatchMap};
  } catch (err) {
    return {
      ok: false,
      matches: [],
      votedMatchMap: {},
      reason: err instanceof Error ? err.message : 'Failed to load online Arena rooms.',
    };
  }
}

export async function createOnlineArenaRoom(
  params: {
    title: string;
    format: ArenaFormat;
    promptTitle: string;
    sceneScript: string;
    sceneGenre: string;
    targetLanguage: string;
    roundTimerSec?: number;
  },
  userId: string,
  handle: string,
): Promise<{ok: boolean; roomId?: string; roomCode?: string; reason?: string}> {
  if (!userId) {
    return {ok: false, reason: 'Please sign in with Google / account first to create a live online room.'};
  }
  await ensureOnlineArenaProfile(userId, handle);
  const suffix = Math.floor(1000 + Math.random() * 8999);
  const roomCode = `VF-${params.format.toUpperCase()}-${suffix}`;
  const cleanHandle = handle.trim() || 'Host';

  const {data: roomRow, error: roomErr} = await supabase
    .from('arena_rooms')
    .insert({
      room_code: roomCode,
      title: params.title.trim() || `${ARENA_FORMAT_META[params.format].label} Room`,
      format: params.format,
      prompt_title: params.promptTitle.trim() || 'Live Scene Duel',
      script_text: params.sceneScript.trim(),
      scene_genre: params.sceneGenre || 'Anime & Character Dubbing',
      target_language: params.targetLanguage || 'English',
      round_timer_sec: Math.max(30, Math.min(300, params.roundTimerSec || 90)),
      status: 'lobby',
      host_user_id: userId,
      host_handle: cleanHandle,
      video_track_title: `${params.promptTitle.trim() || 'Arena Stage'} · Live`,
      video_duration_sec: 14,
    })
    .select('id, room_code')
    .single();

  if (roomErr || !roomRow) {
    return {ok: false, reason: roomErr?.message || 'Could not create online room.'};
  }

  const {error: seatErr} = await supabase.from('arena_players').insert({
    room_id: roomRow.id,
    user_id: userId,
    display_name: cleanHandle,
    team: 'A',
    seat_index: 0,
    is_host: true,
    status: 'ready',
  });
  if (seatErr) {
    return {ok: false, reason: seatErr.message};
  }

  return {ok: true, roomId: roomRow.id as string, roomCode: roomRow.room_code as string};
}

export async function joinOnlineArenaRoomByCode(
  roomCodeInput: string,
  userId: string,
  handle: string,
): Promise<{ok: boolean; matchId?: string; reason?: string}> {
  const norm = roomCodeInput.trim().toUpperCase();
  if (!norm) return {ok: false, reason: 'Enter a room invite code (e.g. VF-2V2-4082).'};

  const {data: room, error: roomErr} = await supabase
    .from('arena_rooms')
    .select('id, format, room_code')
    .eq('room_code', norm)
    .maybeSingle();

  if (roomErr) return {ok: false, reason: roomErr.message};
  if (!room) return {ok: false, reason: `No live online room found for code "${norm}".`};

  if (!userId) {
    return {ok: true, matchId: room.id as string, reason: 'Joined as spectator — sign in to take a seat or vote.'};
  }

  await ensureOnlineArenaProfile(userId, handle);
  const {data: existingPlayers} = await supabase
    .from('arena_players')
    .select('user_id, team, seat_index')
    .eq('room_id', room.id);

  const players = (existingPlayers || []) as Array<{user_id: string; team: ArenaTeamId; seat_index: number}>;
  if (players.some((p) => p.user_id === userId)) {
    return {ok: true, matchId: room.id as string};
  }

  const cfg = ARENA_FORMAT_META[room.format as ArenaFormat];
  const teamA = players.filter((p) => p.team === 'A');
  const teamB = players.filter((p) => p.team === 'B');
  const targetTeam: ArenaTeamId | null =
    teamA.length < cfg.teamSize ? 'A' : teamB.length < cfg.teamSize ? 'B' : null;

  if (!targetTeam) {
    return {ok: true, matchId: room.id as string, reason: 'Room roster is full — joined as Spectator & Voter.'};
  }

  const taken = new Set(players.filter((p) => p.team === targetTeam).map((p) => p.seat_index));
  let seatIndex = 0;
  while (taken.has(seatIndex) && seatIndex < cfg.teamSize) seatIndex += 1;

  const {error: joinErr} = await supabase.from('arena_players').insert({
    room_id: room.id,
    user_id: userId,
    display_name: handle.trim() || 'Contender',
    team: targetTeam,
    seat_index: seatIndex,
    is_host: false,
    status: 'ready',
  });
  if (joinErr) return {ok: false, reason: joinErr.message};
  return {ok: true, matchId: room.id as string};
}

export async function swapOnlinePlayerTeam(
  match: ArenaMatch,
  userId: string,
): Promise<{ok: boolean; reason?: string}> {
  const player = match.players.find((p) => p.id === userId);
  if (!player) return {ok: false, reason: 'Take a seat in this room first.'};

  const targetTeam: ArenaTeamId = player.team === 'A' ? 'B' : 'A';
  const cfg = ARENA_FORMAT_META[match.format];
  const targetPlayers = match.players.filter((p) => p.team === targetTeam);
  if (targetPlayers.length >= cfg.teamSize) {
    return {ok: false, reason: `Team ${targetTeam} is already full (${cfg.teamSize}/${cfg.teamSize}).`};
  }
  const taken = new Set(targetPlayers.map((p) => p.seatIndex));
  let seatIndex = 0;
  while (taken.has(seatIndex) && seatIndex < cfg.teamSize) seatIndex += 1;

  const {error} = await supabase
    .from('arena_players')
    .update({team: targetTeam, seat_index: seatIndex})
    .eq('room_id', match.id)
    .eq('user_id', userId);
  if (error) return {ok: false, reason: error.message};
  return {ok: true};
}

export async function uploadAndSubmitOnlineTake(params: {
  match: ArenaMatch;
  userId: string;
  handle: string;
  audioBlob: Blob;
  mimeType: string;
  takeTitle: string;
  durationSec: number;
  pitchHz?: number;
  lineDelivered?: string;
  aiScore: ArenaAiBreakdown;
}): Promise<{ok: boolean; audioUrl?: string; reason?: string}> {
  if (!params.userId) {
    return {ok: false, reason: 'Sign in first to upload & submit your audio take online.'};
  }
  await ensureOnlineArenaProfile(params.userId, params.handle);

  // Ensure caller is seated if they weren't yet
  const isSeated = params.match.players.some((p) => p.id === params.userId);
  if (!isSeated) {
    const joinRes = await joinOnlineArenaRoomByCode(params.match.roomCode, params.userId, params.handle);
    if (!joinRes.ok) return {ok: false, reason: joinRes.reason};
  }

  const ext = buildAudioExtension(params.mimeType || params.audioBlob.type);
  const storagePath = `${params.userId}/${params.match.id}_${Date.now()}.${ext}`;
  const {error: uploadErr} = await supabase.storage
    .from(ARENA_BUCKET)
    .upload(storagePath, params.audioBlob, {
      contentType: params.mimeType || params.audioBlob.type || 'audio/webm',
      upsert: true,
    });

  if (uploadErr) {
    return {ok: false, reason: `Audio upload failed: ${uploadErr.message}`};
  }

  const {data: pubData} = supabase.storage.from(ARENA_BUCKET).getPublicUrl(storagePath);
  const audioUrl = pubData.publicUrl;

  const {error: updErr} = await supabase
    .from('arena_players')
    .update({
      status: 'submitted',
      take_title: params.takeTitle,
      line_delivered: params.lineDelivered || params.match.sceneScript,
      audio_url: audioUrl,
      audio_duration_sec: Math.round(params.durationSec * 100) / 100,
      synth_pitch_hz: params.pitchHz ? Math.round(params.pitchHz * 10) / 10 : null,
      ai_score: params.aiScore,
      submitted_at: new Date().toISOString(),
    })
    .eq('room_id', params.match.id)
    .eq('user_id', params.userId);

  if (updErr) {
    return {ok: false, reason: updErr.message};
  }

  // Host submitting moves lobby/live rooms cleanly into voting so community can listen & vote
  const callerIsHost = params.match.players.some((p) => p.id === params.userId && p.isHost);
  if (callerIsHost && (params.match.status === 'lobby' || params.match.status === 'live')) {
    await supabase
      .from('arena_rooms')
      .update({status: 'voting', updated_at: new Date().toISOString()})
      .eq('id', params.match.id);
  }

  return {ok: true, audioUrl};
}

export async function startOnlineRound(
  roomId: string,
  roundTimerSec = 90,
): Promise<{ok: boolean; reason?: string}> {
  const safeSec = Math.max(30, Math.min(300, Math.round(roundTimerSec || 90)));
  const roundEndsAt = new Date(Date.now() + safeSec * 1000).toISOString();
  const {error} = await supabase
    .from('arena_rooms')
    .update({
      status: 'live',
      round_ends_at: roundEndsAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId);
  if (error) return {ok: false, reason: error.message};
  return {ok: true};
}

export async function openOnlineVoting(roomId: string): Promise<{ok: boolean; reason?: string}> {
  const {error} = await supabase
    .from('arena_rooms')
    .update({status: 'voting', round_ends_at: null, updated_at: new Date().toISOString()})
    .eq('id', roomId);
  if (error) return {ok: false, reason: error.message};
  return {ok: true};
}

export async function castOnlineArenaVote(
  roomId: string,
  team: ArenaTeamId,
  userId: string,
): Promise<{ok: boolean; reason?: string}> {
  if (!userId) {
    return {ok: false, reason: 'Please sign in first to cast a verified online vote.'};
  }
  const {error} = await supabase.from('arena_votes').insert({
    room_id: roomId,
    voter_user_id: userId,
    team,
  });
  if (error) {
    if (error.code === '23505' || /duplicate key/i.test(error.message)) {
      return {ok: false, reason: 'Duplicate vote blocked: you already voted in this match.'};
    }
    return {ok: false, reason: error.message};
  }
  return {ok: true};
}

export async function finalizeOnlineArenaMatch(
  roomId: string,
): Promise<{ok: boolean; winnerTeam?: string; reason?: string}> {
  const {data, error} = await supabase.rpc('finalize_arena_match', {
    p_room_id: roomId,
  });
  if (error) {
    return {ok: false, reason: error.message};
  }
  const result = (data || {}) as {winner_team?: string};
  return {ok: true, winnerTeam: result.winner_team};
}

export async function fetchOnlineArenaLeaderboard(
  currentUserId?: string | null,
  search = '',
): Promise<{
  ok: boolean;
  entries: ArenaLeaderboardEntry[];
  currentUserEntry: ArenaLeaderboardEntry | null;
  reason?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {ok: false, entries: [], currentUserEntry: null, reason: 'Supabase not configured.'};
  }
  try {
    const {data, error} = await supabase
      .from('arena_leaderboard')
      .select('*')
      .order('rank', {ascending: true})
      .limit(100);
    if (error) {
      return {ok: false, entries: [], currentUserEntry: null, reason: error.message};
    }
    const q = search.trim().toLowerCase();
    let currentUserEntry: ArenaLeaderboardEntry | null = null;
    const allEntries: ArenaLeaderboardEntry[] = ((data || []) as LeaderboardRow[]).map((row) => {
      const rankNum = Number(row.rank) || 1;
      const entry: ArenaLeaderboardEntry = {
        rank: rankNum,
        userId: row.user_id,
        handle: row.display_name,
        region: row.region || 'Global',
        squadTag: row.squad_tag || 'VF-Studio',
        arenaPoints: Number(row.arena_points) || 0,
        xp: Number(row.arena_points) || 0,
        wins: Number(row.wins) || 0,
        matches: Number(row.matches) || 0,
        winRate: Number(row.win_rate) || 0,
        bestFormat: row.best_format || '1v1',
        avgAiScore: Number(row.avg_ai_score) || 0,
        avgBreakFreeRate: Math.min(99, Math.round(Number(row.avg_ai_score) || 0)),
        seasonBadge:
          rankNum <= 10
            ? 'Mythic Practice Tier'
            : rankNum <= 100
              ? 'Master Practice Tier'
              : 'Pro Practice Tier',
        rewardTier: getRewardTierForRank(rankNum),
        isLocalUser: Boolean(currentUserId && row.user_id === currentUserId),
      };
      if (entry.isLocalUser) currentUserEntry = entry;
      return entry;
    });

    const filtered = q
      ? allEntries.filter(
          (e) =>
            e.handle.toLowerCase().includes(q) ||
            e.squadTag.toLowerCase().includes(q) ||
            e.region.toLowerCase().includes(q),
        )
      : allEntries;

    return {ok: true, entries: filtered, currentUserEntry};
  } catch (err) {
    return {
      ok: false,
      entries: [],
      currentUserEntry: null,
      reason: err instanceof Error ? err.message : 'Unable to fetch online leaderboard.',
    };
  }
}

export function subscribeOnlineArenaChanges(onRefresh: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const channel = supabase
    .channel('voiceforge_arena_live')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_rooms'}, () => onRefresh())
    .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_players'}, () => onRefresh())
    .on('postgres_changes', {event: '*', schema: 'public', table: 'arena_votes'}, () => onRefresh())
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
