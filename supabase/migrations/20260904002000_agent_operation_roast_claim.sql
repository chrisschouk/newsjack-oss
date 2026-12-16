-- API-key and OAuth Agent Operations have an already verified owner but no
-- Supabase browser session. This service-role-only RPC gives them the same
-- atomic roast allowance as claim_roast().

create or replace function public.claim_roast_for_user(p_user_id uuid)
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

  select tl.roasts_per_day into v_limit
  from public.tier_limits tl
  where tl.tier = v_tier;

  if v_limit is null then
    select tl.roasts_per_day into v_limit
    from public.tier_limits tl
    where tl.tier = 'free';
  end if;

  if v_limit is null or v_limit <= 0 then
    return -1;
  end if;

  insert into public.daily_usage (user_id, date, roasts_used)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set roasts_used = daily_usage.roasts_used + 1
  where daily_usage.roasts_used < v_limit
  returning roasts_used into v_used;

  return coalesce(v_used, -1);
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.claim_roast_for_user(uuid) from public;
revoke all on function public.claim_roast_for_user(uuid) from anon;
revoke all on function public.claim_roast_for_user(uuid) from authenticated;
grant execute on function public.claim_roast_for_user(uuid) to service_role;

comment on function public.claim_roast_for_user(uuid) is
  'Claims one daily roast for an owner already verified by a hosted Agent Operation. Service role only.';
