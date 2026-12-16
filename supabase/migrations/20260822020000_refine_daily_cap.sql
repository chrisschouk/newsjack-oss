-- A daily ceiling on refines, per account.
--
-- Refines are free against the daily generation limit on purpose: charging a
-- generation for one pushes people towards accepting worse output, which is the
-- problem the refine controls exist to solve. Free is not the same as
-- unbounded, though, and the per-post cap of three bounds nothing in aggregate:
-- an account accumulating three posts a day accumulates three uncharged model
-- calls a day alongside them.
--
-- 25 a day is an abuse ceiling rather than a product lever. Nobody editing their
-- own posts in good faith reaches it, and it is deliberately not tier-gated so
-- refining still feels free on every plan.

alter table public.daily_usage
  add column if not exists refines_used integer not null default 0;

comment on column public.daily_usage.refines_used is
  'Refines spent today. Claimed atomically by claim_refine(), which is the authoritative ceiling; MAX_REFINES_PER_DAY in apps/web/lib/refine.ts mirrors it for the UI.';

-- ---------------------------------------------------------------------------
-- The counters have to be writable by the server and by nobody else.
--
-- daily_usage carried "insert own" and "update own" policies from the initial
-- schema, so any signed-in user could PATCH their own row through PostgREST
-- with the publicly shipped anon key and set content_generated back to 0,
-- resetting the daily generation cap at will. Every legitimate write already
-- goes through a security-definer function (increment_content_generated, and
-- claim_refine below), which bypasses RLS, and every client-side touch of this
-- table is a read. So the write policies bought nothing and cost the cap.
--
-- Reads stay open: the dashboard and /api/usage both select from here.
-- ---------------------------------------------------------------------------
drop policy if exists "Users can insert own daily usage" on public.daily_usage;
drop policy if exists "Users can update own daily usage" on public.daily_usage;

-- ---------------------------------------------------------------------------
-- Claims one refine against the day's allowance, atomically.
--
-- Takes no arguments, deliberately. The first version of this function accepted
-- the user id and the limit from its caller while being security definer and
-- granted to authenticated, which made it two holes at once: call it with
-- someone else's uuid twenty-five times to lock them out of refines for the
-- day, or call it with a limit of 999999 to ignore the cap entirely. The user
-- now comes from auth.uid(), which a caller cannot forge, and the ceiling is
-- fixed here.
--
-- The 25 is duplicated from apps/web/lib/refine.ts on purpose, unlike the
-- refine_count check constraint which was deliberately loosened. That one
-- guarded an app rule with no security consequence; this is the only boundary
-- that survives a caller talking to PostgREST directly, so it has to hold the
-- real number. If the two ever drift, this one wins and the UI is merely wrong
-- about what is left.
--
-- The check and the increment are one statement: reading the count and then
-- writing it would let two concurrent requests both see 24 and both proceed,
-- which is exactly the case a cap has to survive. The `where` runs against the
-- locked conflicting row, so the second caller's update is refused.
--
-- Returns the new count, or -1 when the allowance is spent or there is no
-- authenticated caller.
-- ---------------------------------------------------------------------------
drop function if exists public.claim_refine(uuid, integer);

create or replace function public.claim_refine()
returns integer as $$
declare
  v_user_id uuid := auth.uid();
  v_limit constant integer := 25;
  v_used integer;
begin
  if v_user_id is null then
    return -1;
  end if;

  insert into public.daily_usage (user_id, date, refines_used)
  values (v_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set refines_used = daily_usage.refines_used + 1
  where daily_usage.refines_used < v_limit
  returning refines_used into v_used;

  -- No row came back, so the `where` blocked the update: today is spent.
  if v_used is null then
    return -1;
  end if;

  return v_used;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.claim_refine() to authenticated;
