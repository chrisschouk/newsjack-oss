-- Shadow columns for the Jev relevance scorer.
--
-- Chris approved (29 Sep 2026) running Jev's relevance scorer alongside the
-- existing scorer for every story the scan already stores: the stored story
-- still gets its relevance from `scoreStory` exactly as before, and Jev's
-- reading is recorded next to it for comparison. Nothing here changes
-- `relevance_score` or the MIN_RELEVANCE_TO_STORE decision.
--
-- All five columns are nullable and additive. A row scored before this
-- shipped, or scored while NEWSJACK_JEV_SHADOW_ENABLED is unset, simply has
-- nulls here. `jev_relevance` mirrors the existing `relevance_score` scale
-- (0-1); `jev_model` records the pinned Jev slug that produced it, so a
-- future model bump does not silently blend two generations of readings.
-- `jev_cost_usd` is stored per row (rather than only printed at eval time)
-- so the comparison script can total real production cost without calling
-- TypeSafe again.
--
-- Rerunnable: `add column if not exists` on each.

alter table public.stories
  add column if not exists jev_relevance numeric,
  add column if not exists jev_ambiguous boolean,
  add column if not exists jev_model text,
  add column if not exists jev_scored_at timestamptz,
  add column if not exists jev_cost_usd numeric;

comment on column public.stories.jev_relevance is
  'Jev shadow-scorer relevance, 0-1, same scale as relevance_score. Comparison only, never read by the app.';
comment on column public.stories.jev_ambiguous is
  'Jev flagged this story as too ambiguous to rate confidently without a human.';
comment on column public.stories.jev_model is
  'Pinned Jev model slug that produced jev_relevance, e.g. jev-1.13.0.';
comment on column public.stories.jev_scored_at is
  'When the Jev shadow score was recorded. Null means never shadow-scored.';
comment on column public.stories.jev_cost_usd is
  'Cost of the Jev shadow call for this row, computed at $42/1e9 input tokens. Null when unreported.';
