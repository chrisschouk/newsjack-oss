-- Output dials: a user's default answers to "how hot, how human, how formal,
-- how long" for generated posts. Every default here mirrors DEFAULT_CONTROLS in
-- apps/web/lib/controls.ts, so existing profiles keep behaving as they did.
--
-- These are defaults only. The generate page lets anyone override them for a
-- single post; saving them to a profile is what the paid custom-voice tier buys.

alter table public.voice_profiles
  add column if not exists default_heat smallint not null default 2
    check (default_heat between 0 and 4),
  add column if not exists default_humanise smallint not null default 2
    check (default_humanise between 0 and 3),
  add column if not exists default_formality smallint not null default 1
    check (default_formality between 0 and 3),
  add column if not exists default_length text not null default 'standard'
    check (default_length in ('short', 'standard', 'long'));

comment on column public.voice_profiles.default_heat is
  'Point-of-view strength, 0 straight to 4 hot take. Overridable per generation.';
comment on column public.voice_profiles.default_humanise is
  'Human-rhythm coaching layered on top of the always-on anti-slop rules, 0 off to 3 heavy.';
comment on column public.voice_profiles.default_formality is
  'Register, 0 casual to 3 formal.';
comment on column public.voice_profiles.default_length is
  'Where to aim within the chosen format''s own range: short, standard or long.';
