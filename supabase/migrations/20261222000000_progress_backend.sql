-- Progress-monitoring backend for GitQuest.
--
-- Project: jumfwlguhmpoafwajfqd (https://jumfwlguhmpoafwajfqd.supabase.co).
-- Applied with the Supabase MCP `execute_sql` tool; kept here as the source of
-- truth. Players authenticate anonymously; the owner reads the dashboard.

-- 1. One row per teammate, keyed by the Supabase auth user.
create table public.players (
  id uuid primary key references auth.users (id),
  display_name text not null check (char_length(display_name) between 2 and 30),
  created_at timestamptz default now()
);

-- 2. One row per player + challenge, updated as the challenge progresses.
create table public.progress (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id),
  challenge_id text not null,
  status text check (status in ('started', 'completed')),
  evidence jsonb default '{}',
  hints_used int default 0,
  attempts int default 0,
  updated_at timestamptz default now(),
  unique (player_id, challenge_id)
);

create index progress_player_id_idx on public.progress (player_id);
create index progress_challenge_id_idx on public.progress (challenge_id);

-- 3. Keep updated_at honest without trusting the client.
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger progress_touch_updated_at
before update on public.progress
for each row
execute function public.touch_updated_at();

-- 4. Row-level security: authenticated players touch only their own rows.
alter table public.players enable row level security;
alter table public.progress enable row level security;

create policy players_select_own on public.players
  for select to authenticated
  using ((select auth.uid()) = id);

create policy players_insert_own on public.players
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy players_update_own on public.players
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy progress_select_own on public.progress
  for select to authenticated
  using ((select auth.uid()) = player_id);

create policy progress_insert_own on public.progress
  for insert to authenticated
  with check ((select auth.uid()) = player_id);

create policy progress_update_own on public.progress
  for update to authenticated
  using ((select auth.uid()) = player_id)
  with check ((select auth.uid()) = player_id);

-- No delete policy: progress is append/update-only for players.
-- No anon policies: anonymous auth still yields the authenticated role.

-- 5. Least privilege on the Data API surface (RLS still gates every row).
revoke all on public.players from anon;
revoke all on public.progress from anon;
grant select, insert, update on public.players to authenticated;
grant select, insert, update on public.progress to authenticated;

-- 6. Owner visibility. security_invoker keeps RLS in force for API callers;
-- the dashboard (postgres) sees every teammate.
create view public.team_progress
with (security_invoker = true)
as
select
  p.display_name as player,
  count(pr.id) filter (where pr.status = 'completed') as completed,
  max(pr.updated_at) as last_active
from public.players p
left join public.progress pr on pr.player_id = p.id
group by p.id, p.display_name;

revoke all on public.team_progress from anon;
grant select on public.team_progress to authenticated;
