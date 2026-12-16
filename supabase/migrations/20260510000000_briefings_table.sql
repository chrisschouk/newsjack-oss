-- Public-facing daily briefings for newsjack.cc/briefings.
-- Populated by the daily cron at /api/cron/briefings/refresh.

create table if not exists public.briefings (
  date date primary key,
  headline text not null,
  intro text not null,
  stories jsonb not null,
  story_count int not null,
  min_relevance_score numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists briefings_date_desc_idx on public.briefings (date desc);

-- Read-public via anon key (briefings are public content)
alter table public.briefings enable row level security;

drop policy if exists "Public can read briefings" on public.briefings;
create policy "Public can read briefings"
  on public.briefings
  for select
  using (true);

-- Service role only for writes (the cron runs with the service role key)
drop policy if exists "Service role writes briefings" on public.briefings;
create policy "Service role writes briefings"
  on public.briefings
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.briefings is
  'Public daily briefings for newsjack.cc/briefings. Populated by /api/cron/briefings/refresh.';
