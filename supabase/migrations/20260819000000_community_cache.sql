-- community_cache: raw community-source items backing the scoring blend.
--
-- The community-signal cron fetches Reddit, Hacker News, and GitHub on a
-- slower cadence than the 5-minute RSS scan and writes the raw normalised
-- items here, keyed by source kind and industry, with an expiry timestamp.
-- A separate blend pass reads the cache and merges community heat into the
-- `stories` relevance_score. Separating the raw payload from the scored rows
-- keeps the cache invariant clear: a cache row can be refetched or
-- invalidated independently of story rows, so a stale cache cannot corrupt
-- scores permanently.
--
-- The cache is populated and read only by the service_role cron; there is no
-- user surface. RLS is enabled with service-role-only access.

create table if not exists public.community_cache (
  id           uuid        primary key default gen_random_uuid(),
  industry_slug text        not null,
  source_kind  text        not null check (source_kind in ('reddit', 'hackernews', 'github')),
  cache_key    text        not null,
  payload      jsonb       not null default '[]',
  cached_at    timestamptz not null default now()
);

comment on table public.community_cache is
  'Raw community-source items per industry, written by the community cron and read by the blend pass. Not user-visible.';

-- Index for the blend pass: fresh cached items per industry and source.
create index if not exists community_cache_lookup_idx
  on public.community_cache (source_kind, industry_slug, cache_key);

-- RLS: service-role only reads and writes.
alter table public.community_cache enable row level security;

drop policy if exists "Service role full access community_cache"
  on public.community_cache;
create policy "Service role full access community_cache"
  on public.community_cache
  for all
  to service_role
  using (true)
  with check (true);