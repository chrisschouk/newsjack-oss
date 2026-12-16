-- Claim both anonymous-roast counters in one transaction. The former route
-- read a count and then upserted count + 1, so concurrent requests could all
-- pass the same limit and overwrite one another.

create or replace function public.claim_public_roast(
  p_ip_hash text,
  p_per_ip_limit integer,
  p_global_limit integer
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := current_date;
  v_global_count integer;
  v_ip_count integer;
begin
  if p_ip_hash is null or p_ip_hash = '' or p_ip_hash = '__global__' then
    raise exception 'invalid ip hash';
  end if;

  insert into public.public_roast_usage (ip_hash, date, count)
  values ('__global__', v_date, 0)
  on conflict (ip_hash, date) do nothing;

  insert into public.public_roast_usage (ip_hash, date, count)
  values (p_ip_hash, v_date, 0)
  on conflict (ip_hash, date) do nothing;

  select count into v_global_count
  from public.public_roast_usage
  where ip_hash = '__global__' and date = v_date
  for update;

  if v_global_count >= p_global_limit then
    return 'global_limit';
  end if;

  select count into v_ip_count
  from public.public_roast_usage
  where ip_hash = p_ip_hash and date = v_date
  for update;

  if v_ip_count >= p_per_ip_limit then
    return 'ip_limit';
  end if;

  update public.public_roast_usage
  set count = count + 1
  where ip_hash in ('__global__', p_ip_hash) and date = v_date;

  return 'ok';
end;
$$;

revoke all on function public.claim_public_roast(text, integer, integer) from public;
grant execute on function public.claim_public_roast(text, integer, integer) to service_role;
