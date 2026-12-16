-- Stories dated in the future.
--
-- detected_at is taken from the feed's own publication date. Until #122
-- (4 Sep 2026) the scan stored it as given, and Content Marketing Institute
-- lists webinars under the date they will happen, so four rows carried
-- 9 and 16 September 2026 while it was still the 6th. A future date matches
-- every "last 24 hours" filter until it passes and sits at the top of every
-- feed, and the cleanup cron only removes rows older than its cutoff, so
-- nothing would ever have aged them out.
--
-- The scan, the community lane and Story Intake now clamp at ingestion
-- (apps/web/lib/engine/policy.ts, five minutes of grace for clock skew).
-- This repairs what was stored before they did. Nothing records when those
-- rows were inserted, but the last moment a row could have been stored
-- unclamped by the scan was the #122 deploy on 4 Sep 2026, so that is the
-- date they get: no later than the truth, and old enough to leave the fresh
-- windows straight away.
--
-- Rerunnable: a second run finds nothing to change.
-- `pnpm check detected-at-sane` reports FALSE until this is applied.

update public.stories
  set detected_at = timestamptz '2026-09-04 00:00:00+00'
  where detected_at > now() + interval '5 minutes';
