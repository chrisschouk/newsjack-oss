-- Refining a post after it has been generated.
--
-- The live eval showed the slop scorer calling 82% of real drafts clean while a
-- human called most of them slop. Detectors close part of that gap, but never
-- all of it, so the person who can see the problem needs a way to say what it
-- is. These two columns are what that costs.
--
-- refine_count bounds the spend: every refine is a model call, and without a
-- cap a user unhappy with a post can loop on it indefinitely. Three per post,
-- enforced in apps/web/lib/refine.ts and again here as a check.
--
-- original_content is set once, on the first refine, so "revert" always returns
-- the post as it was generated rather than as it was one refine ago. Undo of a
-- single step would need a revision table; this is the 90% case for one column.

-- The check is a sanity bound, not the business rule. The cap itself is
-- MAX_REFINES_PER_POST in apps/web/lib/refine.ts, and duplicating the number
-- here would mean raising it in code makes every refine past the old limit fail
-- on a Postgres constraint the user sees as "Could not save the rewrite".
alter table public.generated_content
  add column if not exists refine_count smallint not null default 0
    check (refine_count >= 0),
  add column if not exists original_content text;

comment on column public.generated_content.refine_count is
  'How many times this post has been refined. Capped at MAX_REFINES_PER_POST in apps/web/lib/refine.ts; every refine is a model call.';
comment on column public.generated_content.original_content is
  'The post exactly as generated, captured on the first refine only. Null means it has never been refined.';
