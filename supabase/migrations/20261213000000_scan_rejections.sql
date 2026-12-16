-- scan_rejections: articles the scorer has already turned down.
--
-- The RSS scan runs every five minutes and its dedupe only skipped articles it
-- had stored. An article that scored below MIN_RELEVANCE_TO_STORE was never
-- written anywhere, so it was scored again on every pass for as long as its
-- feed carried it. On 13 Dec 2026 that was about 70,500 model calls a day for
-- four users, nearly all of them repeats.
--
-- A score depends on the article, the industry and the user's focus text, so
-- that is the key. focus_key is a SHA-256 of the trimmed focus (the empty
-- string for none), which keeps users' own words out of this table and lets a
-- changed focus be scored afresh. Keywords are applied after the storage
-- decision, so they play no part here.
--
-- Only model scores are recorded. A keyword fallback after a failed model call
-- is a guess, and remembering it would hide a good story until the row expired.
--
-- Written and read only by the scan through the service role. RLS is on with
-- no policies, so no user session can see it. Rows older than 7 days (the same
-- window stories are kept) are ignored by the scan and deleted by
-- /api/engine/cleanup.

create table if not exists public.scan_rejections (
  url           text        not null,
  industry_slug text        not null,
  focus_key     text        not null,
  relevance     real        not null,
  scored_at     timestamptz not null default now(),
  primary key (url, industry_slug, focus_key)
);

comment on table public.scan_rejections is
  'Articles the relevance scorer turned down, so the five-minute scan does not pay to score them again. Service role only; expires after 7 days.';

create index if not exists scan_rejections_scored_at_idx
  on public.scan_rejections (scored_at);

alter table public.scan_rejections enable row level security;
