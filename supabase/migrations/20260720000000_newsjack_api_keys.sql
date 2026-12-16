-- newsjack_api_keys: per-user API keys for MCP / CLI authentication.
-- Format: nj_ak_{32 hex chars}. Only the SHA-256 hash is stored — the raw key
-- is shown once on creation and never persisted.
--
-- Key path does NOT require the Supabase service-role key in the end-user
-- environment. Security-definer wrapper functions (nj_list_stories,
-- nj_get_story, nj_get_trend_stories) accept the key hash directly and handle
-- auth + data retrieval in one step, callable by the anon role.
--
-- APPLY: supabase db push
-- Must also record the migration in schema_migrations if applied via Management
-- API rather than the CLI.

create table if not exists public.newsjack_api_keys (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        not null references public.profiles on delete cascade,
  key_hash     text        not null,
  name         text        not null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

-- key_hash lookup must be fast and unique — this is the hot path on every
-- authenticated MCP tool call.
create unique index if not exists newsjack_api_keys_key_hash_idx
  on public.newsjack_api_keys (key_hash);

alter table public.newsjack_api_keys enable row level security;

-- Owners can view and revoke their own keys via the web app.
-- Inserts go through the admin command (service-role), not RLS.
drop policy if exists "Users view own api keys" on public.newsjack_api_keys;
create policy "Users view own api keys"
  on public.newsjack_api_keys
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users revoke own api keys" on public.newsjack_api_keys;
create policy "Users revoke own api keys"
  on public.newsjack_api_keys
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access api keys" on public.newsjack_api_keys;
create policy "Service role full access api keys"
  on public.newsjack_api_keys
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.newsjack_api_keys is
  'Per-user API keys for MCP / CLI auth. Format nj_ak_{hex32}. Hash only — raw key shown once.';

-- ---------------------------------------------------------------------------
-- Security-definer helpers callable by the anon role.
-- Each function verifies the key (hash lookup + revocation check) and
-- updates last_used_at before returning data, so the caller needs no
-- service-role key and no authenticated Supabase session.
-- ---------------------------------------------------------------------------

-- verify_api_key: lightweight identity check.
-- Returns (user_id, key_id, key_name) if valid; empty set if not.
-- Also bumps last_used_at so monitoring works without a separate update call.
create or replace function public.verify_api_key(p_key_hash text)
returns table (user_id uuid, key_id uuid, key_name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
    update public.newsjack_api_keys
    set last_used_at = now()
    where key_hash = p_key_hash
      and revoked_at is null
    returning newsjack_api_keys.user_id,
              newsjack_api_keys.id,
              newsjack_api_keys.name;
end;
$$;

-- nj_list_stories: authenticate + list stories in one round-trip.
create or replace function public.nj_list_stories(
  p_key_hash     text,
  p_min_relevance float8 default 0.4,
  p_sort_by      text   default 'relevance',
  p_limit        int    default 10
)
returns setof public.stories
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

  -- Bump last_used_at (best-effort; don't block on failure)
  update public.newsjack_api_keys
  set last_used_at = now()
  where key_hash = p_key_hash;

  if p_sort_by = 'recency' then
    return query
      select * from public.stories
      where user_id = v_user_id
        and coalesce(relevance_score, 0) >= p_min_relevance
      order by detected_at desc
      limit p_limit;
  else
    return query
      select * from public.stories
      where user_id = v_user_id
        and coalesce(relevance_score, 0) >= p_min_relevance
      order by relevance_score desc, detected_at desc
      limit p_limit;
  end if;
end;
$$;

-- nj_get_story: authenticate + return a single story (ownership-checked).
create or replace function public.nj_get_story(p_key_hash text, p_story_id uuid)
returns public.stories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_story   public.stories;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  select * into v_story
  from public.stories
  where id = p_story_id and user_id = v_user_id;

  return v_story;
end;
$$;

-- nj_get_trend_stories: stories from the last 72 h with high relevance,
-- used by the roast_post tool to provide news context to the LLM.
create or replace function public.nj_get_trend_stories(
  p_key_hash text,
  p_limit    int default 15
)
returns setof public.stories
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

  return query
    select * from public.stories
    where user_id = v_user_id
      and detected_at >= now() - interval '72 hours'
      and coalesce(relevance_score, 0) >= 0.6
    order by relevance_score desc
    limit p_limit;
end;
$$;

-- Grant the anon role (unauthenticated Supabase client) execute access on all
-- four functions. This lets the CLI / MCP server authenticate using only the
-- public anon key — no service-role key distributed to end users.
grant execute on function public.verify_api_key(text)                         to anon, authenticated;
grant execute on function public.nj_list_stories(text, float8, text, int)     to anon, authenticated;
grant execute on function public.nj_get_story(text, uuid)                     to anon, authenticated;
grant execute on function public.nj_get_trend_stories(text, int)              to anon, authenticated;
