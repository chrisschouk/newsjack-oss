-- The free tier drops from three generations a day to one.
--
-- Seeded at 3 in the initial schema and never revisited. One a day is enough to
-- show what the product does and to build the morning habit the paid plans are
-- sold on; three was quietly most of a Creator plan for nothing.
--
-- An UPDATE rather than an edit to 20260103100000_add_tier_limits.sql: that
-- migration has run everywhere, so changing it now would leave every existing
-- database on 3 with no record of why.
--
-- Existing free users who have already generated today are over the new limit
-- the moment this lands and are blocked until midnight. That is inherent to
-- lowering a cap; there is no partial-day migration that avoids it.

update public.tier_limits
set stories_per_day = 1
where tier = 'free';

comment on column public.tier_limits.stories_per_day is
  'Generations allowed per day. free=1, creator=20, pro/agency unlimited (-1). '
  'The apps/web fallbacks when this row is missing mirror the free value, so a '
  'lookup failure is never more generous than the cheapest plan.';
