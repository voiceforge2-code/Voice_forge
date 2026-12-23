-- VoiceForge: Real Server-Side Account Deletion RPC for Supabase
-- Run this once in: Supabase Dashboard -> SQL Editor -> New query -> Run
--
-- Security guarantees:
-- 1. SECURITY DEFINER runs with elevated privileges only to delete the caller's own auth.users row.
-- 2. Locked `search_path = public, auth` prevents search_path hijacking.
-- 3. Explicit `auth.uid()` check prevents anonymous or cross-account deletion.
-- 4. EXECUTE is revoked from public/anon and granted strictly to authenticated users.

create or replace function public.delete_user()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  target_user_id uuid := auth.uid();
begin
  if target_user_id is null then
    raise exception 'Not authenticated';
  end if;

  delete from auth.users where id = target_user_id;
end;
$$;

revoke all on function public.delete_user() from public;
revoke all on function public.delete_user() from anon;
grant execute on function public.delete_user() to authenticated;
