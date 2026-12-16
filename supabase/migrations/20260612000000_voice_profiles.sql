-- Voice profiles: per-user brand voice used to generate content that sounds
-- like the user, not generic AI. A paid feature (tier_limits.has_custom_voice);
-- free users always get NewsJack's house voice. One profile per user for v1.

create table if not exists public.voice_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade not null,
  name text not null default 'My voice',
  -- Free-text description of tone/personality, e.g. "blunt, witty, insider".
  tone text,
  -- A handful of the user's real posts. The strongest voice signal — the model
  -- is told to mimic the rhythm and phrasing of these.
  sample_posts text[] not null default '{}',
  -- Words/phrases the voice should never use.
  avoid_words text[] not null default '{}',
  allow_em_dashes boolean not null default false,
  allow_emojis boolean not null default false,
  allow_hashtags boolean not null default true,
  sign_off text,
  is_default boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One default profile per user (v1 is single-profile; the index keeps it honest
-- if multiple profiles are added for Agency later).
create unique index if not exists voice_profiles_user_default_idx
  on public.voice_profiles (user_id) where is_default;

alter table public.voice_profiles enable row level security;

drop policy if exists "Users manage own voice profiles" on public.voice_profiles;
create policy "Users manage own voice profiles"
  on public.voice_profiles
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access voice profiles" on public.voice_profiles;
create policy "Service role full access voice profiles"
  on public.voice_profiles
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.voice_profiles is
  'Per-user brand voice for content generation. Gated by tier_limits.has_custom_voice.';

-- Custom voice is the paid upgrade: Creator, Pro and Agency all get it; Free
-- stays on the house voice. (Pro/Agency were already true; this adds Creator.)
update public.tier_limits set has_custom_voice = true where tier in ('creator', 'pro', 'agency');
