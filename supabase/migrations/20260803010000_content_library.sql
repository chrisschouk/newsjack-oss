-- Content library: record how each post was generated, and add the indexes the
-- new filter bar and search need.

alter table public.generated_content
  add column if not exists format text,
  add column if not exists controls jsonb;

comment on column public.generated_content.format is
  'Post-format id from apps/web/lib/formats.ts (single, thread, listicle, ...). Left
   unconstrained on purpose: format ids are owned by code, and a CHECK here would
   need a migration every time one is added.';
comment on column public.generated_content.controls is
  'The resolved output dials used for this generation. jsonb rather than four
   columns because it is display and regenerate metadata, never a filter or sort key.';

-- The library lists newest-first per user, and now also filters by platform.
create index if not exists idx_generated_content_user_created
  on public.generated_content (user_id, created_at desc);

create index if not exists idx_generated_content_user_platform_created
  on public.generated_content (user_id, platform, created_at desc);

-- Library search is `content ilike '%term%'`, which no b-tree index can serve.
create extension if not exists pg_trgm;
create index if not exists idx_generated_content_content_trgm
  on public.generated_content using gin (content gin_trgm_ops);
