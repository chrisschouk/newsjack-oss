-- Schedule queue for generated content.
--
-- Extends generated_content with scheduling fields so MCP/CLI can queue
-- posts for later publishing. Actual publishing (Twitter, LinkedIn API calls)
-- is deferred to a Phase 4 stretch — for now, a cron endpoint checks for
-- due posts and marks them as ready.
--
-- The `source` column tracks where content was generated (web, mcp, cli)
-- for analytics.

alter table public.generated_content
  add column if not exists title text,
  add column if not exists scheduled_for timestamptz,
  add column if not exists status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'ready', 'posted', 'failed')),
  add column if not exists source text default 'web'
    check (source in ('web', 'mcp', 'cli')),
  add column if not exists published_url text,
  add column if not exists error_message text;

comment on column public.generated_content.title is
  'Optional human-readable title for the scheduled post.';
comment on column public.generated_content.scheduled_for is
  'When this post should go out. Null means draft (not scheduled).';
comment on column public.generated_content.status is
  'draft → scheduled → ready → posted | failed';
comment on column public.generated_content.source is
  'Where the content was generated: web (dashboard), mcp (Claude/Cursor), cli (terminal).';
comment on column public.generated_content.published_url is
  'URL of the published post, filled in after successful publish.';
comment on column public.generated_content.error_message is
  'Error message if publish failed.';

-- Index for scheduler: find due posts quickly
create index if not exists generated_content_scheduled_for_idx
  on public.generated_content (scheduled_for)
  where status = 'scheduled';

-- Rename platform check to include new platform values
-- (keep existing check and extend)
alter table public.generated_content
  drop constraint if exists generated_content_platform_check;

alter table public.generated_content
  add constraint generated_content_platform_check
  check (platform in ('twitter', 'linkedin', 'newsletter', 'instagram', 'bluesky', 'tiktok'));

-- ---------------------------------------------------------------------------
-- Security-definer RPCs for MCP/CLI (API key path)
-- ---------------------------------------------------------------------------

-- nj_list_scheduled: returns scheduled/pending content for the user.
create or replace function public.nj_list_scheduled(
  p_key_hash text,
  p_status text default 'scheduled',
  p_limit int default 20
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

  return (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', gc.id,
        'title', gc.title,
        'content', gc.content,
        'platform', gc.platform,
        'status', gc.status,
        'scheduled_for', gc.scheduled_for,
        'created_at', gc.created_at,
        'published_url', gc.published_url,
        'story_id', gc.story_id
      ) order by gc.scheduled_for asc nulls last
    ), '[]'::jsonb)
    from public.generated_content gc
    where gc.user_id = v_user_id
      and (p_status = 'all' or gc.status = p_status)
    limit p_limit
  );
end;
$$;

-- nj_schedule_post: schedule an existing generated content for posting,
-- or create a new scheduled post from content + platform.
create or replace function public.nj_schedule_post(
  p_key_hash text,
  p_content_id uuid default null,
  p_content text default null,
  p_platform text default null,
  p_title text default null,
  p_scheduled_for timestamptz default null,
  p_story_id uuid default null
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

  if p_content_id is not null then
    -- Schedule an existing draft
    update public.generated_content
    set
      status = 'scheduled',
      scheduled_for = coalesce(p_scheduled_for, scheduled_for, now() + interval '1 hour'),
      title = coalesce(p_title, title),
      source = case when source = 'web' then 'web' else 'mcp' end
    where id = p_content_id and user_id = v_user_id
    returning to_jsonb(generated_content.*) into v_result;

    return v_result;
  end if;

  if p_content is null or p_platform is null then
    raise exception 'Provide either content_id or content+platform';
  end if;

  -- Create new scheduled post
  insert into public.generated_content (
    user_id, story_id, platform, content, title,
    status, scheduled_for, source
  ) values (
    v_user_id, p_story_id, p_platform, p_content,
    p_title, 'scheduled',
    coalesce(p_scheduled_for, now() + interval '1 hour'), 'mcp'
  )
  returning to_jsonb(generated_content.*) into v_result;

  return v_result;
end;
$$;

-- nj_cancel_scheduled: cancel a scheduled post (set back to draft).
create or replace function public.nj_cancel_scheduled(
  p_key_hash text,
  p_content_id uuid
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

  update public.generated_content
  set status = 'draft', scheduled_for = null
  where id = p_content_id and user_id = v_user_id;

  return found;
end;
$$;

-- nj_mark_posted: mark a post as published (called after successful publish).
create or replace function public.nj_mark_posted(
  p_key_hash text,
  p_content_id uuid,
  p_published_url text default null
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

  update public.generated_content
  set
    status = 'posted',
    published_at = now(),
    published_url = coalesce(p_published_url, published_url)
  where id = p_content_id and user_id = v_user_id
  returning to_jsonb(generated_content.*) into v_result;

  return v_result;
end;
$$;

-- Grants for anon role
grant execute on function public.nj_list_scheduled(text, text, int)       to anon, authenticated;
grant execute on function public.nj_schedule_post(text, uuid, text, text, text, timestamptz, uuid)
  to anon, authenticated;
grant execute on function public.nj_cancel_scheduled(text, uuid)          to anon, authenticated;
grant execute on function public.nj_mark_posted(text, uuid, text)         to anon, authenticated;