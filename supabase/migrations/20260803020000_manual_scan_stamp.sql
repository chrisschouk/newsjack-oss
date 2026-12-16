-- Rate-limit stamp behind the manual "Refresh" button on the stories page.
--
-- Serverless functions share no memory, so the limit has to live somewhere both
-- instances can see. A column on profiles is enough: the check is one read and
-- one write per press, and there is no history worth keeping.

alter table public.profiles
  add column if not exists last_manual_scan_at timestamptz;

comment on column public.profiles.last_manual_scan_at is
  'Last time this user triggered a manual story refresh. Used to rate-limit the Refresh button.';
