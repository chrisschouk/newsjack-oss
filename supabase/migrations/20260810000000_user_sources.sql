-- user_sources: per-user custom RSS/Atom sources.
--
-- These supplement the global SOURCES array in apps/web/app/api/engine/sources.ts.
-- A user sees the global feeds for their subscribed industries PLUS their
-- custom sources. Global sources can be individually disabled per user via
-- the disabled_global_sources table.
--
-- The scanner reads user_sources.is_active = true and disabled_global_sources
-- on each pass, merging them with the global set before fetching feeds.
-- Applying changes via MCP/CLI means they take effect on the next scan cycle
-- (every 5 minutes).

create table if not exists public.user_sources (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        not null references public.profiles on delete cascade,
  name         text        not null,
  url          text        not null,
  industry_slug text       not null,
  is_custom    boolean     not null default true,
  is_active    boolean     not null default true,
  created_at   timestamptz not null default now()
);

comment on table public.user_sources is
  'Per-user custom or toggled RSS/Atom sources. Custom sources are added by the user; global sources appear here only when the user has changed their active state.';

-- Index for scanner: active custom sources per industry
create index if not exists user_sources_active_idx
  on public.user_sources (industry_slug, is_active, user_id);

-- Index for listing by user
create index if not exists user_sources_user_idx
  on public.user_sources (user_id);

-- disabled_global_sources: global sources a user does NOT want to see.
--
-- Global sources are on by default for every user who subscribes to an
-- industry. If a user finds a particular feed noisy, they can disable it
-- without affecting anyone else. This stores the source *name* (matching
-- the name in SOURCES) rather than a foreign key, because the global
-- SOURCES list is in TypeScript code, not in the database.
--
-- Why a separate table instead of a flag on user_sources? Because the
-- global source list is code, not DB rows. A separate table keeps the
-- two concepts clean: user_sources = "feeds I added", disabled_global =
-- "global feeds I turned off".

create table if not exists public.disabled_global_sources (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        not null references public.profiles on delete cascade,
  source_name  text        not null,
  industry_slug text      not null,
  created_at   timestamptz not null default now(),
  unique(user_id, source_name)
);

comment on table public.disabled_global_sources is
  'Global sources a user has individually disabled. source_name must match a name in the SOURCES array in apps/web/app/api/engine/sources.ts.';

create index if not exists disabled_global_sources_user_idx
  on public.disabled_global_sources (user_id);

-- RLS for both tables
alter table public.user_sources enable row level security;
alter table public.disabled_global_sources enable row level security;

-- Users manage their own sources
drop policy if exists "Users manage own sources" on public.user_sources;
create policy "Users manage own sources"
  on public.user_sources
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access user_sources" on public.user_sources;
create policy "Service role full access user_sources"
  on public.user_sources
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Users manage own disabled sources" on public.disabled_global_sources;
create policy "Users manage own disabled sources"
  on public.disabled_global_sources
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access disabled_sources" on public.disabled_global_sources;
create policy "Service role full access disabled_sources"
  on public.disabled_global_sources
  for all
  to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- Security-definer RPCs for MCP/CLI (API key path)
-- ---------------------------------------------------------------------------

-- nj_list_sources: returns custom + global sources for the API key user,
-- marked with is_custom so the caller can distinguish them. Excludes
-- disabled global sources.
create or replace function public.nj_list_sources(p_key_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_result jsonb;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  -- Return custom sources (active) merged with indicator fields.
  -- The global sources are returned as a hint; the actual merge happens
  -- in the CLI/app layer because global sources are code, not DB rows.
  with custom as (
    select
      us.id,
      us.name,
      us.url,
      us.industry_slug,
      true as is_custom,
      us.is_active,
      us.created_at
    from public.user_sources us
    where us.user_id = v_user_id
  ),
  disabled as (
    select dgs.source_name
    from public.disabled_global_sources dgs
    where dgs.user_id = v_user_id
  )
  select jsonb_build_object(
    'custom_sources', coalesce((select jsonb_agg(to_jsonb(custom.*)) from custom), '[]'::jsonb),
    'disabled_global_sources', coalesce((select jsonb_agg(disabled.source_name) from disabled), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- nj_add_source: add a custom RSS/Atom source.
create or replace function public.nj_add_source(
  p_key_hash text,
  p_name text,
  p_url text,
  p_industry_slug text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_result jsonb;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  insert into public.user_sources (user_id, name, url, industry_slug, is_custom)
  values (v_user_id, p_name, p_url, p_industry_slug, true)
  returning to_jsonb(user_sources.*) into v_result;

  return v_result;
end;
$$;

-- nj_remove_source: remove a custom source by id.
create or replace function public.nj_remove_source(
  p_key_hash text,
  p_source_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  delete from public.user_sources
  where id = p_source_id and user_id = v_user_id;

  return found;
end;
$$;

-- nj_toggle_source: activate/deactivate a custom source.
create or replace function public.nj_toggle_source(
  p_key_hash text,
  p_source_id uuid,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_result jsonb;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  update public.user_sources
  set is_active = p_active
  where id = p_source_id and user_id = v_user_id
  returning to_jsonb(user_sources.*) into v_result;

  return v_result;
end;
$$;

-- nj_disable_global_source: add a global source to the user's disabled list.
-- Returns the list of all disabled sources for the user.
create or replace function public.nj_disable_global_source(
  p_key_hash text,
  p_source_name text,
  p_industry_slug text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  insert into public.disabled_global_sources (user_id, source_name, industry_slug)
  values (v_user_id, p_source_name, p_industry_slug)
  on conflict (user_id, source_name) do nothing;

  return (select coalesce(jsonb_agg(dgs.source_name), '[]'::jsonb)
          from public.disabled_global_sources dgs
          where dgs.user_id = v_user_id);
end;
$$;

-- nj_enable_global_source: remove a global source from the user's disabled list.
create or replace function public.nj_enable_global_source(
  p_key_hash text,
  p_source_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  delete from public.disabled_global_sources
  where user_id = v_user_id and source_name = p_source_name;

  return (select coalesce(jsonb_agg(dgs.source_name), '[]'::jsonb)
          from public.disabled_global_sources dgs
          where dgs.user_id = v_user_id);
end;
$$;

-- Grants for anon role
grant execute on function public.nj_list_sources(text)                    to anon, authenticated;
grant execute on function public.nj_add_source(text, text, text, text)     to anon, authenticated;
grant execute on function public.nj_remove_source(text, uuid)              to anon, authenticated;
grant execute on function public.nj_toggle_source(text, uuid, boolean)     to anon, authenticated;
grant execute on function public.nj_disable_global_source(text, text, text) to anon, authenticated;
grant execute on function public.nj_enable_global_source(text, text)        to anon, authenticated;