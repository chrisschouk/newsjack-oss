-- Roasts get their own daily allowance, separate from generations.
--
-- Until now /api/roast read daily_usage.content_generated, checked it against
-- tier_limits.stories_per_day, and called increment_content_generated on the
-- way out. So a roast spent a jack. That was survivable while the free tier had
-- three a day; with the free tier at one it means a free user gets a single
-- action, a generation OR a roast, and the homepage sells Post Roast as the
-- thing you try first. The two are different actions with different costs and
-- they now have different counters.
--
-- The old route also had the check-then-act race that claim_refine was written
-- to close: it read the count, made a model call lasting seconds, then
-- incremented. Two roasts started together both read the same count and both
-- passed. claim_roast below does the check and the increment in one statement,
-- so the second caller is refused.

alter table public.daily_usage
  add column if not exists roasts_used integer not null default 0;

comment on column public.daily_usage.roasts_used is
  'Roasts spent today. Claimed atomically by claim_roast(), which is the authoritative ceiling.';

alter table public.tier_limits
  add column if not exists roasts_per_day integer not null default 3;

comment on column public.tier_limits.roasts_per_day is
  'Roasts allowed per day, counted separately from stories_per_day. 999999 means effectively unlimited, matching the convention stories_per_day already uses.';

-- Free keeps three. A roast is a cheaper call than a generation and it is the
-- product's own shop window: the homepage invites people to roast a post before
-- they sign up, and the signed-in version should not be stingier than the
-- anonymous one.
update public.tier_limits set roasts_per_day = 3      where tier = 'free';
update public.tier_limits set roasts_per_day = 20     where tier = 'creator';
update public.tier_limits set roasts_per_day = 999999 where tier = 'pro';
update public.tier_limits set roasts_per_day = 999999 where tier = 'agency';

-- ---------------------------------------------------------------------------
-- Claims one roast against the day's allowance, atomically.
--
-- Modelled on claim_refine: no arguments, because a security-definer function
-- granted to authenticated that accepts a user id lets any caller spend someone
-- else's allowance, and one that accepts a limit lets them ignore their own.
-- The user comes from auth.uid() and the ceiling is read from tier_limits here.
--
-- Unlike claim_refine the limit is per-tier rather than a constant, so it is
-- looked up rather than hard-coded. An unknown tier or a missing row falls back
-- to the free allowance: a lookup failure must never be more generous than the
-- cheapest plan.
--
-- Returns the new count, or -1 when the allowance is spent, the caller is not
-- authenticated, or the tier allows no roasts at all.
-- ---------------------------------------------------------------------------
create or replace function public.claim_roast()
returns integer as $$
declare
  v_user_id uuid := auth.uid();
  v_tier text;
  v_limit integer;
  v_used integer;
begin
  if v_user_id is null then
    return -1;
  end if;

  select s.tier into v_tier
  from public.subscriptions s
  where s.user_id = v_user_id;

  v_tier := coalesce(v_tier, 'free');

  select tl.roasts_per_day into v_limit
  from public.tier_limits tl
  where tl.tier = v_tier;

  if v_limit is null then
    select tl.roasts_per_day into v_limit
    from public.tier_limits tl
    where tl.tier = 'free';
  end if;

  -- Guarding the insert path too. The `where` below only constrains the update,
  -- so without this a tier with an allowance of zero would still get its first
  -- roast of the day for free.
  if v_limit is null or v_limit <= 0 then
    return -1;
  end if;

  insert into public.daily_usage (user_id, date, roasts_used)
  values (v_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set roasts_used = daily_usage.roasts_used + 1
  where daily_usage.roasts_used < v_limit
  returning roasts_used into v_used;

  -- No row came back, so the `where` blocked the update: today is spent.
  if v_used is null then
    return -1;
  end if;

  return v_used;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.claim_roast() to authenticated;
