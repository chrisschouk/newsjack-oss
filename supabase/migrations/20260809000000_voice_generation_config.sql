-- Add generation config as a JSONB column on voice_profiles.
-- This replaces a separate generation_configs table — fewer joins, simpler queries.
-- The CLI/MCP server reads/writes this column through security-definer RPCs
-- (nj_get_generation_config, nj_save_generation_config).
--
-- Schema:
--   {
--     "model": "deepseek/deepseek-chat",
--     "temperature": 0.7,
--     "max_tokens": 1024,
--     "extra_rules": ""
--   }

alter table public.voice_profiles
  add column if not exists generation jsonb not null default '{
    "model": "deepseek/deepseek-chat",
    "temperature": 0.7,
    "max_tokens": 1024,
    "extra_rules": ""
  }'::jsonb;

comment on column public.voice_profiles.generation is
  'Generation config: model, temperature, max_tokens, extra_rules. The MCP/CLI path applies all four. The web app applies extra_rules, temperature and max_tokens, and ignores model because its provider order and failover live in apps/web/lib/ai.ts (see resolveGenerationConfig in apps/web/lib/voice.ts).';

-- ---------------------------------------------------------------------------
-- Security-definer helpers callable by the anon role (API key path).
-- Each function verifies the key then reads/writes the owning user's profile.
-- ---------------------------------------------------------------------------

-- nj_get_voice_profile: returns the voice profile for the API key user.
-- Returns a JSON object so the CLI can read any subset of fields without
-- needing to know the table schema. null if no profile exists.
create or replace function public.nj_get_voice_profile(p_key_hash text)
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

  select to_jsonb(vp) into v_result
  from public.voice_profiles vp
  where vp.user_id = v_user_id and vp.is_default = true;

  return v_result;
end;
$$;

-- nj_save_voice_profile: upserts the voice profile for the API key user.
-- Fields: name, tone, sample_posts, avoid_words, allow_em_dashes,
-- allow_emojis, allow_hashtags, sign_off. Omitting a field leaves it unchanged
-- (pass the full profile for a safe round-trip).
create or replace function public.nj_save_voice_profile(
  p_key_hash text,
  p_name text default null,
  p_tone text default null,
  p_sample_posts text[] default null,
  p_avoid_words text[] default null,
  p_allow_em_dashes boolean default null,
  p_allow_emojis boolean default null,
  p_allow_hashtags boolean default null,
  p_sign_off text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_existing_id uuid;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  select id into v_existing_id
  from public.voice_profiles
  where user_id = v_user_id and is_default = true;

  if v_existing_id is not null then
    update public.voice_profiles
    set
      name          = coalesce(p_name, name),
      tone          = coalesce(p_tone, tone),
      sample_posts  = coalesce(p_sample_posts, sample_posts),
      avoid_words   = coalesce(p_avoid_words, avoid_words),
      allow_em_dashes = coalesce(p_allow_em_dashes, allow_em_dashes),
      allow_emojis    = coalesce(p_allow_emojis, allow_emojis),
      allow_hashtags  = coalesce(p_allow_hashtags, allow_hashtags),
      sign_off      = coalesce(p_sign_off, sign_off),
      updated_at    = now()
    where id = v_existing_id;

    return (select to_jsonb(vp) from public.voice_profiles vp where vp.id = v_existing_id);
  else
    insert into public.voice_profiles (
      user_id, name, tone, sample_posts, avoid_words,
      allow_em_dashes, allow_emojis, allow_hashtags, sign_off, is_default
    ) values (
      v_user_id,
      coalesce(p_name, 'My voice'),
      coalesce(p_tone, null),
      coalesce(p_sample_posts, '{}'),
      coalesce(p_avoid_words, '{}'),
      coalesce(p_allow_em_dashes, false),
      coalesce(p_allow_emojis, false),
      coalesce(p_allow_hashtags, true),
      coalesce(p_sign_off, null),
      true
    );

    return (select to_jsonb(vp) from public.voice_profiles vp where vp.user_id = v_user_id and vp.is_default = true);
  end if;
end;
$$;

-- nj_get_generation_config: returns the generation config from the voice
-- profile for the API key user. Shortcut — reads only the generation column.
create or replace function public.nj_get_generation_config(p_key_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_config jsonb;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  select vp.generation into v_config
  from public.voice_profiles vp
  where vp.user_id = v_user_id and vp.is_default = true;

  return v_config;
end;
$$;

-- nj_save_generation_config: updates the generation config on the voice
-- profile for the API key user. Expects a JSONB object with any subset of:
-- model, temperature, max_tokens, extra_rules. Missing fields are preserved.
create or replace function public.nj_save_generation_config(
  p_key_hash text,
  p_config jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_existing jsonb;
  v_merged jsonb;
begin
  select ak.user_id into v_user_id
  from public.newsjack_api_keys ak
  where ak.key_hash = p_key_hash and ak.revoked_at is null;

  if v_user_id is null then
    raise exception 'nj_auth: invalid or revoked API key';
  end if;

  -- Ensure a voice profile exists (create a default one if not)
  insert into public.voice_profiles (user_id, name, is_default)
  values (v_user_id, 'My voice', true)
  on conflict (user_id) where is_default do nothing;

  select vp.generation into v_existing
  from public.voice_profiles vp
  where vp.user_id = v_user_id and vp.is_default = true;

  v_merged = coalesce(v_existing, '{}'::jsonb) || p_config;

  update public.voice_profiles
  set generation = v_merged, updated_at = now()
  where user_id = v_user_id and is_default = true;

  return v_merged;
end;
$$;

-- Grants for the anon role (API key path uses the anon key to call these).
grant execute on function public.nj_get_voice_profile(text)          to anon, authenticated;
grant execute on function public.nj_save_voice_profile(text, text, text, text[], text[], boolean, boolean, boolean, text)
  to anon, authenticated;
grant execute on function public.nj_get_generation_config(text)      to anon, authenticated;
grant execute on function public.nj_save_generation_config(text, jsonb)
  to anon, authenticated;