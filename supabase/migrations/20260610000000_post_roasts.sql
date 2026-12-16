-- Post Roast: structured critiques of draft social posts scored against the
-- live news cycle. Rows are created by the authed /api/roast route (source
-- 'web') or the public /api/roast/public route via service role (source
-- 'public', user_id null, ip_hash set).

create table if not exists public.post_roasts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade,
  post text not null,
  platform text not null check (platform in ('twitter', 'linkedin')),
  overall_score integer,
  roast jsonb not null,
  source text not null default 'web' check (source in ('web', 'public')),
  ip_hash text,
  share_id text unique,
  created_at timestamptz not null default now()
);

create index if not exists post_roasts_user_created_idx
  on public.post_roasts (user_id, created_at desc);

alter table public.post_roasts enable row level security;

drop policy if exists "Users manage own roasts" on public.post_roasts;
create policy "Users manage own roasts"
  on public.post_roasts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Shared scorecards (/roast/[shareId]) are fetched server-side via the
-- service role. No anon SELECT policy on purpose: it would let anyone list
-- every shared roast through the REST API rather than only resolving a
-- known share link.

drop policy if exists "Service role full access roasts" on public.post_roasts;
create policy "Service role full access roasts"
  on public.post_roasts
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.post_roasts is
  'Roast My Post results: per-dimension scores, trend-timeliness verdict against the story feed, and a rewrite. share_id exposes a public scorecard.';

-- Per-IP daily counters for the public (unauthenticated) roast endpoint.
-- Service-role only; ip_hash is a salted hash, never a raw address.

create table if not exists public.public_roast_usage (
  ip_hash text not null,
  date date not null default current_date,
  count integer not null default 0,
  primary key (ip_hash, date)
);

alter table public.public_roast_usage enable row level security;

drop policy if exists "Service role only" on public.public_roast_usage;
create policy "Service role only"
  on public.public_roast_usage
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.public_roast_usage is
  'Daily rate-limit counters for /api/roast/public. The row with ip_hash ''__global__'' caps total anonymous roasts per day.';
