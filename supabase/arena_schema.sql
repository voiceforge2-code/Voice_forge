-- Voice & Dub Forge: Real Cross-Device Multiplayer Arena Schema (Supabase Postgres)
-- Run once in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Project ref: sjpijizgmloeijjlcuta
--
-- Features enabled:
-- 1. Real cross-device 1v1 / 2v2 / 4v4 / 8v8 Arena rooms (`arena_rooms`)
-- 2. Seated players + uploaded audio URLs + AI scoring (`arena_players`)
-- 3. Database-enforced duplicate-vote lock (`arena_votes` UNIQUE(room_id, voter_user_id))
-- 4. Anti-tamper Arena profiles (`arena_profiles`) + SQL-ranked `arena_leaderboard` view
-- 5. Server-side atomic match finalization RPC (`public.finalize_arena_match`)
-- 6. Public audio Storage bucket (`arena-takes`) with user-scoped upload/upsert/delete RLS
-- 7. Supabase Realtime publication for live cross-device sync

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Arena Profiles (anti-tamper competitive stats)
-- ---------------------------------------------------------------------------
create table if not exists public.arena_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'StudioPerformer',
  squad_tag text not null default 'VF-Studio',
  region text not null default 'Global',
  arena_points integer not null default 0 check (arena_points >= 0),
  wins integer not null default 0 check (wins >= 0),
  matches integer not null default 0 check (matches >= 0),
  best_format text not null default '1v1' check (best_format in ('1v1', '2v2', '4v4', '8v8')),
  avg_ai_score numeric(5, 1) not null default 0 check (avg_ai_score >= 0 and avg_ai_score <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists arena_profiles_points_idx
  on public.arena_profiles (arena_points desc, wins desc, avg_ai_score desc);

create or replace function public.prevent_arena_profile_stat_tampering()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only server-side finalize_arena_match RPC sets app.arena_rpc = '1'
  if coalesce(current_setting('app.arena_rpc', true), '') <> '1' then
    new.arena_points := old.arena_points;
    new.wins := old.wins;
    new.matches := old.matches;
    new.avg_ai_score := old.avg_ai_score;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_arena_profile_stat_tampering on public.arena_profiles;
create trigger trg_prevent_arena_profile_stat_tampering
  before update on public.arena_profiles
  for each row
  execute function public.prevent_arena_profile_stat_tampering();

-- ---------------------------------------------------------------------------
-- 2. Arena Rooms
-- ---------------------------------------------------------------------------
create table if not exists public.arena_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text unique not null,
  title text not null,
  format text not null check (format in ('1v1', '2v2', '4v4', '8v8')),
  prompt_title text not null default 'Arena Challenge',
  script_text text not null default '',
  scene_genre text not null default 'Anime & Character Dubbing',
  target_language text not null default 'English',
  round_timer_sec integer not null default 90 check (round_timer_sec between 30 and 300),
  round_ends_at timestamptz,
  status text not null default 'lobby' check (status in ('lobby', 'live', 'voting', 'completed')),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  host_handle text not null default 'Host',
  video_track_title text not null default 'Arena Stage Clip',
  video_duration_sec integer not null default 14 check (video_duration_sec between 3 and 300),
  winner_team text check (winner_team in ('A', 'B', 'draw')),
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists arena_rooms_host_user_id_idx
  on public.arena_rooms (host_user_id);

create index if not exists arena_rooms_status_created_idx
  on public.arena_rooms (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Arena Players (seated participants + uploaded audio + AI score)
-- ---------------------------------------------------------------------------
create table if not exists public.arena_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.arena_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  team text not null check (team in ('A', 'B')),
  seat_index integer not null check (seat_index between 0 and 7),
  is_host boolean not null default false,
  status text not null default 'ready' check (status in ('ready', 'recording', 'mic_active', 'waiting', 'submitted')),
  take_title text,
  line_delivered text,
  audio_url text,
  audio_duration_sec numeric(6, 2),
  synth_pitch_hz numeric(6, 2),
  ai_score jsonb,
  joined_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (room_id, user_id),
  unique (room_id, team, seat_index)
);

create index if not exists arena_players_room_id_idx
  on public.arena_players (room_id);

create index if not exists arena_players_user_id_idx
  on public.arena_players (user_id);

-- ---------------------------------------------------------------------------
-- 4. Arena Votes (immutable + DB-enforced unique vote per user per room)
-- ---------------------------------------------------------------------------
create table if not exists public.arena_votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.arena_rooms(id) on delete cascade,
  voter_user_id uuid not null references auth.users(id) on delete cascade,
  team text not null check (team in ('A', 'B')),
  created_at timestamptz not null default now(),
  unique (room_id, voter_user_id)
);

create index if not exists arena_votes_room_id_idx
  on public.arena_votes (room_id);

create index if not exists arena_votes_voter_user_id_idx
  on public.arena_votes (voter_user_id);

-- ---------------------------------------------------------------------------
-- 5. Live SQL Leaderboard View (security_invoker = true)
-- ---------------------------------------------------------------------------
create or replace view public.arena_leaderboard
with (security_invoker = true)
as
select
  rank() over (order by p.arena_points desc, p.wins desc, p.avg_ai_score desc, p.created_at asc) as rank,
  p.user_id,
  p.display_name,
  p.squad_tag,
  p.region,
  p.arena_points,
  p.wins,
  p.matches,
  case when p.matches > 0 then round((p.wins::numeric / p.matches::numeric) * 100)::integer else 0 end as win_rate,
  p.best_format,
  p.avg_ai_score,
  p.updated_at
from public.arena_profiles p;

-- ---------------------------------------------------------------------------
-- 6. Grants & Row Level Security (RLS)
-- ---------------------------------------------------------------------------
grant select on public.arena_profiles, public.arena_rooms, public.arena_players, public.arena_votes, public.arena_leaderboard to anon, authenticated;
grant insert, update on public.arena_profiles to authenticated;
grant insert, update, delete on public.arena_rooms, public.arena_players to authenticated;
grant insert on public.arena_votes to authenticated;

alter table public.arena_profiles enable row level security;
alter table public.arena_rooms enable row level security;
alter table public.arena_players enable row level security;
alter table public.arena_votes enable row level security;

-- arena_profiles policies
drop policy if exists "arena_profiles_select_all" on public.arena_profiles;
create policy "arena_profiles_select_all"
  on public.arena_profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "arena_profiles_insert_own" on public.arena_profiles;
create policy "arena_profiles_insert_own"
  on public.arena_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "arena_profiles_update_own" on public.arena_profiles;
create policy "arena_profiles_update_own"
  on public.arena_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- arena_rooms policies
drop policy if exists "arena_rooms_select_all" on public.arena_rooms;
create policy "arena_rooms_select_all"
  on public.arena_rooms for select
  to anon, authenticated
  using (true);

drop policy if exists "arena_rooms_insert_host" on public.arena_rooms;
create policy "arena_rooms_insert_host"
  on public.arena_rooms for insert
  to authenticated
  with check ((select auth.uid()) = host_user_id);

drop policy if exists "arena_rooms_update_host" on public.arena_rooms;
create policy "arena_rooms_update_host"
  on public.arena_rooms for update
  to authenticated
  using ((select auth.uid()) = host_user_id)
  with check ((select auth.uid()) = host_user_id);

drop policy if exists "arena_rooms_delete_host" on public.arena_rooms;
create policy "arena_rooms_delete_host"
  on public.arena_rooms for delete
  to authenticated
  using ((select auth.uid()) = host_user_id);

-- arena_players policies
drop policy if exists "arena_players_select_all" on public.arena_players;
create policy "arena_players_select_all"
  on public.arena_players for select
  to anon, authenticated
  using (true);

drop policy if exists "arena_players_insert_own" on public.arena_players;
create policy "arena_players_insert_own"
  on public.arena_players for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "arena_players_update_own" on public.arena_players;
create policy "arena_players_update_own"
  on public.arena_players for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "arena_players_delete_own_or_host" on public.arena_players;
create policy "arena_players_delete_own_or_host"
  on public.arena_players for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.arena_rooms r
      where r.id = room_id and r.host_user_id = (select auth.uid())
    )
  );

-- arena_votes policies (immutable votes; only allowed in voting/completed rooms)
drop policy if exists "arena_votes_select_all" on public.arena_votes;
create policy "arena_votes_select_all"
  on public.arena_votes for select
  to anon, authenticated
  using (true);

drop policy if exists "arena_votes_insert_once" on public.arena_votes;
create policy "arena_votes_insert_once"
  on public.arena_votes for insert
  to authenticated
  with check (
    (select auth.uid()) = voter_user_id
    and exists (
      select 1 from public.arena_rooms r
      where r.id = room_id and r.status in ('voting', 'completed')
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Server-Side Match Finalization RPC (anti-cheat, idempotent)
-- ---------------------------------------------------------------------------
drop function if exists public.finalize_arena_match(uuid);
create or replace function public.finalize_arena_match(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := auth.uid();
  room_row public.arena_rooms%rowtype;
  is_participant boolean := false;
  ai_avg_a numeric := 0;
  ai_avg_b numeric := 0;
  votes_a integer := 0;
  votes_b integer := 0;
  total_votes integer := 0;
  vote_pct_a numeric := 50;
  vote_pct_b numeric := 50;
  hybrid_a numeric := 0;
  hybrid_b numeric := 0;
  computed_winner text := 'draw';
  win_pts integer := 45;
  part_pts integer := 15;
  p_rec record;
  player_ai numeric;
begin
  if caller_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into room_row
  from public.arena_rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'Arena room not found';
  end if;

  select exists (
    select 1 from public.arena_players
    where room_id = p_room_id and user_id = caller_id
  ) into is_participant;

  if room_row.host_user_id <> caller_id and not is_participant then
    raise exception 'Only the host or a seated player can finalize this match';
  end if;

  -- Idempotent return if already finalized
  if room_row.finalized_at is not null then
    select count(*) filter (where team = 'A'),
           count(*) filter (where team = 'B')
      into votes_a, votes_b
    from public.arena_votes
    where room_id = p_room_id;

    return jsonb_build_object(
      'already_finalized', true,
      'winner_team', room_row.winner_team,
      'total_votes', coalesce(votes_a, 0) + coalesce(votes_b, 0)
    );
  end if;

  -- Compute average AI overall scores for Team A & Team B
  select coalesce(avg(nullif((ai_score->>'overall')::numeric, null)), 0)
    into ai_avg_a
  from public.arena_players
  where room_id = p_room_id and team = 'A' and ai_score is not null;

  select coalesce(avg(nullif((ai_score->>'overall')::numeric, null)), 0)
    into ai_avg_b
  from public.arena_players
  where room_id = p_room_id and team = 'B' and ai_score is not null;

  select count(*) filter (where team = 'A'),
         count(*) filter (where team = 'B')
    into votes_a, votes_b
  from public.arena_votes
  where room_id = p_room_id;

  total_votes := coalesce(votes_a, 0) + coalesce(votes_b, 0);
  if total_votes > 0 then
    vote_pct_a := (votes_a::numeric / total_votes::numeric) * 100;
    vote_pct_b := (votes_b::numeric / total_votes::numeric) * 100;
  end if;

  hybrid_a := round((ai_avg_a * 0.6 + vote_pct_a * 0.4)::numeric, 1);
  hybrid_b := round((ai_avg_b * 0.6 + vote_pct_b * 0.4)::numeric, 1);

  if abs(hybrid_a - hybrid_b) >= 0.2 then
    computed_winner := case when hybrid_a > hybrid_b then 'A' else 'B' end;
  else
    computed_winner := 'draw';
  end if;

  case room_row.format
    when '2v2' then win_pts := 65; part_pts := 20;
    when '4v4' then win_pts := 95; part_pts := 30;
    when '8v8' then win_pts := 140; part_pts := 45;
    else win_pts := 45; part_pts := 15;
  end case;

  perform set_config('app.arena_rpc', '1', true);

  update public.arena_rooms
  set status = 'completed',
      winner_team = computed_winner,
      finalized_at = now(),
      updated_at = now()
  where id = p_room_id;

  for p_rec in
    select user_id, display_name, team, ai_score
    from public.arena_players
    where room_id = p_room_id
  loop
    player_ai := coalesce((p_rec.ai_score->>'overall')::numeric, 0);

    insert into public.arena_profiles (user_id, display_name, arena_points, wins, matches, best_format, avg_ai_score)
    values (
      p_rec.user_id,
      p_rec.display_name,
      case when p_rec.team = computed_winner then win_pts else part_pts end,
      case when p_rec.team = computed_winner then 1 else 0 end,
      1,
      room_row.format,
      player_ai
    )
    on conflict (user_id) do update set
      arena_points = public.arena_profiles.arena_points + excluded.arena_points,
      wins = public.arena_profiles.wins + excluded.wins,
      matches = public.arena_profiles.matches + 1,
      avg_ai_score = case
        when player_ai > 0 then
          round(((public.arena_profiles.avg_ai_score * public.arena_profiles.matches) + player_ai) / (public.arena_profiles.matches + 1), 1)
        else public.arena_profiles.avg_ai_score
      end,
      updated_at = now();
  end loop;

  return jsonb_build_object(
    'already_finalized', false,
    'winner_team', computed_winner,
    'team_a_hybrid', hybrid_a,
    'team_b_hybrid', hybrid_b,
    'total_votes', total_votes
  );
end;
$$;

revoke all on function public.finalize_arena_match(uuid) from public;
revoke all on function public.finalize_arena_match(uuid) from anon;
grant execute on function public.finalize_arena_match(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Supabase Storage Bucket for Uploaded Arena Audio Takes (`arena-takes`)
-- ---------------------------------------------------------------------------
-- Manual Dashboard verification settings (Supabase Dashboard -> Storage -> arena-takes):
--   * Public bucket: ON (public read so all players & voters can hear real submitted takes)
--   * File size limit: 15 MB (15728640 bytes)
--   * Allowed MIME types: audio/wav, audio/x-wav, audio/webm, audio/ogg, audio/mpeg, audio/mp4, audio/aac
--
-- Authenticated upload/upsert/delete is restricted to each user's `<auth.uid()>/` folder.
--
-- Old take cleanup / retention note:
--   To keep Storage within quota, periodically delete audio objects older than 30 days via
--   a scheduled Supabase Edge Function calling `supabase.storage.from('arena-takes').remove(...)`
--   (recommended over raw DELETE on storage.objects so underlying S3 blobs are purged cleanly).
--   You can inspect candidates older than 30 days with:
--     -- select name, created_at from storage.objects
--     -- where bucket_id = 'arena-takes' and created_at < now() - interval '30 days'
--     -- order by created_at asc;
--   Or schedule a nightly Edge Function trigger via pg_cron / HTTP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'arena-takes',
  'arena-takes',
  true,
  15728640,
  array['audio/wav', 'audio/x-wav', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "arena_takes_select_public" on storage.objects;
create policy "arena_takes_select_public"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'arena-takes');

drop policy if exists "arena_takes_insert_own" on storage.objects;
create policy "arena_takes_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'arena-takes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "arena_takes_update_own" on storage.objects;
create policy "arena_takes_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'arena-takes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'arena-takes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "arena_takes_delete_own" on storage.objects;
create policy "arena_takes_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'arena-takes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- 9. Enable Supabase Realtime on Arena Tables (idempotent)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arena_rooms'
    ) then
      alter publication supabase_realtime add table public.arena_rooms;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arena_players'
    ) then
      alter publication supabase_realtime add table public.arena_players;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arena_votes'
    ) then
      alter publication supabase_realtime add table public.arena_votes;
    end if;
  end if;
end;
$$;
