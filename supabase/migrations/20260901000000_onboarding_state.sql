-- When a user finished the first run.
--
-- Nothing in the schema recorded that anyone had been through onboarding,
-- because there was no onboarding: signup routed straight to /dashboard, where
-- a new account has picked no industries, so the feed is empty and every
-- counter reads zero.
--
-- Null means never finished. A timestamp means they reached a saved draft, and
-- doubles as the signup-to-activation measure, which has never been measurable.
--
-- Deliberately NOT backfilled. It means "finished the first run", and the
-- accounts that already have industries did not do so through a flow that did
-- not exist. The redirect only fires when this is null AND the account has no
-- active industry, so an existing user is never dragged into onboarding, and a
-- backfill would only make the column claim something untrue.

alter table public.profiles
  add column if not exists onboarded_at timestamptz;

comment on column public.profiles.onboarded_at is
  'When the user completed the first-run flow at /welcome. Null means they never finished it. Not backfilled: accounts predating the flow have null and are kept out of it by also requiring no active industry.';
