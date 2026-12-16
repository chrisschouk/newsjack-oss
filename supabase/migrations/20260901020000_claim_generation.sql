-- The daily generation cap, which has never once fired.
--
-- `increment_content_generated(p_user_id uuid)` has carried no EXECUTE grant for
-- `authenticated` since the initial schema. Every call from a signed-in user's
-- browser failed with 42501, lib/generate.ts logged the error and swallowed it,
-- and the counter stayed where it was. The dashboard says so plainly: "Content
-- Generated 0/1" immediately after generating a post. On 1 Sep 2026 production
-- held 67 rows in generated_content against 47 counted, and the only reason the
-- count is not zero is that the MCP server calls the same function under the
-- service role, which does hold the grant.
--
-- Every uncapped generation is a paid model call, so this was a hole in the
-- revenue model rather than a cosmetic bug.
--
-- Adding the missing grant is the wrong fix, and the reason is written down two
-- migrations back in 20260822020000_refine_daily_cap.sql: the function is
-- SECURITY DEFINER and takes the user id from its caller. Granting it to
-- `authenticated` would let anyone call it through PostgREST with the publicly
-- shipped anon key and someone else's uuid, spending a stranger's allowance.
--
-- So it gets the shape claim_refine and claim_roast already use: no arguments,
-- the user from auth.uid() which a caller cannot forge, the ceiling read here,
-- and the check and the increment in one statement so two requests racing for
-- the last generation cannot both win.

-- ---------------------------------------------------------------------------
-- Claims one generation against the day's allowance, atomically.
--
-- Returns the new count, or -1 when the allowance is spent, there is no
-- authenticated caller, or the tier allows no generations at all.
--
-- The limit comes from tier_limits.stories_per_day. An unknown tier or missing
-- row falls back to the free allowance, because a lookup failure must never be
-- more generous than the cheapest plan. Note that "unlimited" is 999999 in this
-- table, not -1: the comment on 20260830010000_free_tier_one_a_day.sql says -1
-- and is simply wrong, as production shows pro and agency both at 999999.
-- ---------------------------------------------------------------------------
create or replace function public.claim_generation()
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

  select tl.stories_per_day into v_limit
  from public.tier_limits tl
  where tl.tier = v_tier;

  if v_limit is null then
    select tl.stories_per_day into v_limit
    from public.tier_limits tl
    where tl.tier = 'free';
  end if;

  -- Guards the insert path too. The `where` below only constrains the update,
  -- so without this a tier with an allowance of zero would still get its first
  -- generation of the day free.
  if v_limit is null or v_limit <= 0 then
    return -1;
  end if;

  insert into public.daily_usage (user_id, date, content_generated)
  values (v_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set content_generated = daily_usage.content_generated + 1
  where daily_usage.content_generated < v_limit
  returning content_generated into v_used;

  -- No row came back, so the `where` blocked the update: today is spent.
  if v_used is null then
    return -1;
  end if;

  return v_used;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.claim_generation() to authenticated;

-- ---------------------------------------------------------------------------
-- Hands a claimed generation back when the model never produced anything.
--
-- The claim has to happen before the model call, or two requests started
-- together both pass the check. That trade costs a spent generation when the
-- provider then fails, and claim_refine and claim_roast simply accept it.
--
-- Generations cannot, because the free tier is one a day and /welcome step 4
-- spends it. A provider outage during first run would leave a new account
-- unable to finish onboarding until midnight, having seen nothing work. Both
-- providers were down on 1 Sep 2026, so this is a Tuesday, not a hypothetical.
--
-- Deliberately NOT granted to `authenticated`, and deliberately takes the user
-- id rather than reading auth.uid(). A refund a user can call is a cap they can
-- clear: PostgREST plus the public anon key plus a loop, and the allowance is
-- back to zero. Only the server, holding the service role, can call this, and
-- only on a path where the model returned nothing.
-- ---------------------------------------------------------------------------
create or replace function public.release_generation(p_user_id uuid)
returns integer as $$
declare
  v_used integer;
begin
  update public.daily_usage
  set content_generated = greatest(content_generated - 1, 0)
  where user_id = p_user_id
    and date = current_date
  returning content_generated into v_used;

  return coalesce(v_used, 0);
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.release_generation(uuid) from public;
revoke all on function public.release_generation(uuid) from anon;
revoke all on function public.release_generation(uuid) from authenticated;

comment on function public.claim_generation() is
  'Claims one daily generation atomically from auth.uid()''s allowance. Returns the new count, or -1 when spent. The authoritative ceiling; tier_limits.stories_per_day is the source of the number.';

comment on function public.release_generation(uuid) is
  'Refunds a claimed generation when the model produced nothing. Service role only, by design: a user-callable refund is a bypassable cap.';

-- The old function stays, still ungranted to `authenticated`, because the MCP
-- server calls it under the service role for its own generation path. It is no
-- longer on the browser path.
comment on function public.increment_content_generated(uuid) is
  'Legacy counter, service-role callers only (the MCP server). The browser path uses claim_generation(), which enforces the cap rather than counting after the fact. Never grant this to authenticated: it is SECURITY DEFINER and trusts its caller''s uuid.';
