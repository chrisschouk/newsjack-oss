-- Add tier limits reference table
create table if not exists public.tier_limits (
  tier text primary key,
  stories_per_day integer not null,
  industries_limit integer not null,
  has_email_alerts boolean not null default false,
  has_api_access boolean not null default false,
  has_custom_voice boolean not null default false,
  price_monthly integer not null -- in pence
);

insert into public.tier_limits (tier, stories_per_day, industries_limit, has_email_alerts, has_api_access, has_custom_voice, price_monthly) values
  ('free', 3, 1, false, false, false, 0),
  ('creator', 20, 3, true, false, false, 900),
  ('pro', 999999, 10, true, true, true, 2900),
  ('agency', 999999, 999999, true, true, true, 7900)
on conflict (tier) do nothing;

-- Daily usage tracking
create table if not exists public.daily_usage (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  date date not null default current_date,
  stories_viewed integer default 0,
  content_generated integer default 0,
  created_at timestamptz default now(),
  unique(user_id, date)
);

alter table public.daily_usage enable row level security;

drop policy if exists "Users can view own daily usage" on public.daily_usage;
create policy "Users can view own daily usage" on public.daily_usage for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own daily usage" on public.daily_usage;
create policy "Users can insert own daily usage" on public.daily_usage for insert with check (auth.uid() = user_id);

drop policy if exists "Users can update own daily usage" on public.daily_usage;
create policy "Users can update own daily usage" on public.daily_usage for update using (auth.uid() = user_id);

-- Helper functions
create or replace function public.can_view_stories(p_user_id uuid)
returns boolean as $$
declare
  v_tier text;
  v_limit integer;
  v_used integer;
begin
  select tier into v_tier from public.subscriptions where user_id = p_user_id;
  select stories_per_day into v_limit from public.tier_limits where tier = v_tier;
  select coalesce(stories_viewed, 0) into v_used from public.daily_usage where user_id = p_user_id and date = current_date;
  return coalesce(v_used, 0) < v_limit;
end;
$$ language plpgsql security definer;

create or replace function public.increment_stories_viewed(p_user_id uuid)
returns void as $$
begin
  insert into public.daily_usage (user_id, date, stories_viewed)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set stories_viewed = daily_usage.stories_viewed + 1;
end;
$$ language plpgsql security definer;

create or replace function public.increment_content_generated(p_user_id uuid)
returns void as $$
begin
  insert into public.daily_usage (user_id, date, content_generated)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set content_generated = daily_usage.content_generated + 1;
end;
$$ language plpgsql security definer;
