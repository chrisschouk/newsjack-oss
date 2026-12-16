-- One external article is one Story per account.
--
-- DESTRUCTIVE. This migration permanently deletes duplicate rows from
-- public.stories. There is no backup table and no down migration, so the
-- deleted rows cannot be recovered from inside the database.
--
-- BACK UP public.stories AND public.generated_content BEFORE APPLYING.
-- Both are needed: the delete removes Story rows, and the step before it
-- rewrites generated_content.story_id to point at the surviving row.
--
-- Dry run first. This reports how many rows the migration would remove:
--
--   select count(*) - count(distinct (user_id, url)) as duplicates_to_delete
--   from public.stories
--   where url is not null;
--
-- Existing duplicates predate the invariant, so Post references are preserved
-- before the rows are removed. generated_content.story_id is declared
-- `on delete set null`, so deleting a duplicate without repointing first would
-- silently orphan the Post rather than fail loudly.
--
-- The canonical row for a (user_id, url) pair is the one furthest through the
-- lifecycle: 'used' beats 'viewed' beats 'new', then the earliest detected_at,
-- then the lowest id as a deterministic tiebreak.
--
-- Rerunnable. The repoint and delete are skipped once the unique index exists,
-- and the index is created `if not exists`, so a partially applied run can be
-- repeated safely.
--
-- Note that `create unique index` without `concurrently` holds an ACCESS
-- EXCLUSIVE lock on public.stories for the duration of the build. That is
-- brief on a small table and blocking on a large one.

do $$
begin
  if to_regclass('public.stories_user_url_unique') is not null then
    raise notice 'stories_user_url_unique already exists; deduplication already applied, skipping';
    return;
  end if;

  with ranked as (
    select
      id,
      first_value(id) over (
        partition by user_id, url
        order by
          case status
            when 'used' then 0
            when 'viewed' then 1
            when 'new' then 2
            else 3
          end,
          detected_at asc,
          id asc
      ) as canonical_id,
      row_number() over (
        partition by user_id, url
        order by
          case status
            when 'used' then 0
            when 'viewed' then 1
            when 'new' then 2
            else 3
          end,
          detected_at asc,
          id asc
      ) as position
    from public.stories
    where url is not null
  )
  update public.generated_content as post
  set story_id = ranked.canonical_id
  from ranked
  where ranked.position > 1
    and post.story_id = ranked.id;

  with ranked as (
    select
      id,
      row_number() over (
        partition by user_id, url
        order by
          case status
            when 'used' then 0
            when 'viewed' then 1
            when 'new' then 2
            else 3
          end,
          detected_at asc,
          id asc
      ) as position
    from public.stories
    where url is not null
  )
  delete from public.stories as story
  using ranked
  where story.id = ranked.id
    and ranked.position > 1;
end
$$;

create unique index if not exists stories_user_url_unique
  on public.stories (user_id, url)
  where url is not null;

comment on index public.stories_user_url_unique is
  'One owned Story per exact external URL; Story Intake handles concurrent capture.';
