-- Agent Operations authenticate NewsJack API keys and OAuth tokens before the
-- Generation module runs. Those principals do not have a Supabase browser
-- session, so auth.uid() is null and claim_generation() cannot represent them.
--
-- This service-role-only variant keeps the same atomic allowance invariant and
-- accepts the already verified owner ID. It is deliberately unavailable to
-- browser roles because a caller-supplied owner ID would let one account spend
-- another account's allowance.

create or replace function public.claim_generation_for_user(p_user_id uuid)
returns integer as $$
declare
  v_tier text;
  v_limit integer;
  v_used integer;
begin
  if p_user_id is null then
    return -1;
  end if;

  select s.tier into v_tier
  from public.subscriptions s
  where s.user_id = p_user_id;

  v_tier := coalesce(v_tier, 'free');

  select tl.stories_per_day into v_limit
  from public.tier_limits tl
  where tl.tier = v_tier;

  if v_limit is null then
    select tl.stories_per_day into v_limit
    from public.tier_limits tl
    where tl.tier = 'free';
  end if;

  if v_limit is null or v_limit <= 0 then
    return -1;
  end if;

  insert into public.daily_usage (user_id, date, content_generated)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set content_generated = daily_usage.content_generated + 1
  where daily_usage.content_generated < v_limit
  returning content_generated into v_used;

  if v_used is null then
    return -1;
  end if;

  return v_used;
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.claim_generation_for_user(uuid) from public;
revoke all on function public.claim_generation_for_user(uuid) from anon;
revoke all on function public.claim_generation_for_user(uuid) from authenticated;
grant execute on function public.claim_generation_for_user(uuid) to service_role;

comment on function public.claim_generation_for_user(uuid) is
  'Claims one daily generation atomically for a verified hosted Agent Operation principal. Service role only.';
