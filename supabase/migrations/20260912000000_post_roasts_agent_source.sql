-- The hosted roast_post operation writes source 'agent' (see
-- lib/roast-operation.ts), but the original check constraint only allowed 'web'
-- and 'public'. Every agent-run roast therefore failed to save: the critique was
-- generated, billed against the caller's allowance, and then thrown away.
--
-- Widening the constraint rather than changing the code, because 'agent' is the
-- value the operation layer and the execution logs already use.

alter table public.post_roasts
  drop constraint if exists post_roasts_source_check;

alter table public.post_roasts
  add constraint post_roasts_source_check
  check (source in ('web', 'public', 'agent'));

comment on column public.post_roasts.source is
  'Which entry point created the row: web (authed /api/roast), public (anonymous /api/roast/public), agent (hosted roast_post operation).';
