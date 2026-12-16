-- NewsJack Initial Schema

-- Profiles (extends auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Subscriptions
create table public.subscriptions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  tier text not null default 'free' check (tier in ('free', 'creator', 'pro', 'agency')),
  status text not null default 'active' check (status in ('active', 'cancelled', 'past_due', 'trialing')),
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id)
);

-- Usage tracking
create table public.usage (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  period_start date not null,
  period_end date not null,
  stories_detected integer default 0,
  content_generated integer default 0,
  created_at timestamptz default now(),
  unique(user_id, period_start)
);

-- User industries
create table public.user_industries (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  industry_slug text not null,
  custom_keywords text[],
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Stories (detected news)
create table public.stories (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  title text not null,
  summary text,
  url text,
  source_name text,
  relevance_score numeric(4,2),
  urgency text check (urgency in ('critical', 'high', 'medium', 'low')),
  status text default 'new' check (status in ('new', 'viewed', 'used', 'dismissed')),
  detected_at timestamptz default now(),
  expires_at timestamptz,
  metadata jsonb default '{}'
);

-- Generated content
create table public.generated_content (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  story_id uuid references public.stories on delete set null,
  platform text not null check (platform in ('twitter', 'linkedin', 'newsletter', 'instagram')),
  content text not null,
  is_published boolean default false,
  published_at timestamptz,
  created_at timestamptz default now()
);

-- RLS policies
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage enable row level security;
alter table public.user_industries enable row level security;
alter table public.stories enable row level security;
alter table public.generated_content enable row level security;

-- Users can only access their own data
create policy "Users can view own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Users can view own subscription" on public.subscriptions for select using (auth.uid() = user_id);
create policy "Users can view own usage" on public.usage for select using (auth.uid() = user_id);
create policy "Users can manage own industries" on public.user_industries for all using (auth.uid() = user_id);
create policy "Users can manage own stories" on public.stories for all using (auth.uid() = user_id);
create policy "Users can manage own content" on public.generated_content for all using (auth.uid() = user_id);

-- Trigger to create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');

  insert into public.subscriptions (user_id, tier, status)
  values (new.id, 'free', 'active');

  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Indexes for performance
create index idx_stories_user_id on public.stories(user_id);
create index idx_stories_status on public.stories(status);
create index idx_stories_detected_at on public.stories(detected_at desc);
create index idx_generated_content_user_id on public.generated_content(user_id);
create index idx_generated_content_story_id on public.generated_content(story_id);
create index idx_user_industries_user_id on public.user_industries(user_id);

-- Tier limits reference table
create table public.tier_limits (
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
  ('agency', 999999, 999999, true, true, true, 7900);

-- Daily usage tracking (more granular than period-based)
create table public.daily_usage (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  date date not null default current_date,
  stories_viewed integer default 0,
  content_generated integer default 0,
  created_at timestamptz default now(),
  unique(user_id, date)
);

alter table public.daily_usage enable row level security;
create policy "Users can view own daily usage" on public.daily_usage for select using (auth.uid() = user_id);
create policy "Users can insert own daily usage" on public.daily_usage for insert with check (auth.uid() = user_id);
create policy "Users can update own daily usage" on public.daily_usage for update using (auth.uid() = user_id);

-- Function to check if user can view more stories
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

-- Function to increment stories viewed
create or replace function public.increment_stories_viewed(p_user_id uuid)
returns void as $$
begin
  insert into public.daily_usage (user_id, date, stories_viewed)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set stories_viewed = daily_usage.stories_viewed + 1;
end;
$$ language plpgsql security definer;

-- Function to increment content generated
create or replace function public.increment_content_generated(p_user_id uuid)
returns void as $$
begin
  insert into public.daily_usage (user_id, date, content_generated)
  values (p_user_id, current_date, 1)
  on conflict (user_id, date)
  do update set content_generated = daily_usage.content_generated + 1;
end;
$$ language plpgsql security definer;
