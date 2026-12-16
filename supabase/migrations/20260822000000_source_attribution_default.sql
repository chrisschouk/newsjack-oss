-- Source attribution: whether a generated post ends with a line crediting the
-- article it came from. The fifth output dial, alongside heat, humanise,
-- formality and length, and it mirrors DEFAULT_CONTROLS in
-- apps/web/lib/controls.ts like the other four.
--
-- Defaults to false rather than true. Attribution is useful, but switching it on
-- for everyone would change what every existing user's saved posts look like
-- without them asking, so it is opt-in.

alter table public.voice_profiles
  add column if not exists default_include_source boolean not null default false;

comment on column public.voice_profiles.default_include_source is
  'Whether to append "Source: outlet, link" to generated posts. Overridable per generation.';
