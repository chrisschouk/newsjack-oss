-- When a post last changed.
--
-- generated_content has carried created_at since the initial schema and nothing
-- else, which was fine while the row was write-once. It is not write-once any
-- more: a refine rewrites it, a revert rewrites it, and hand editing (this
-- change) rewrites it whenever the user wants. Without this column the library
-- can only ever say when a post was first written, which stops being true the
-- moment anybody edits one.
--
-- Backfilled from created_at rather than now(). A default of now() on an added
-- column would stamp every post in the table as edited at migration time, which
-- is a claim the data does not support. An untouched post reads updated_at =
-- created_at, which is exactly what happened to it.

alter table public.generated_content
  add column if not exists updated_at timestamptz;

-- coalesced because created_at is itself nullable (it carries a default rather
-- than a not-null constraint), and one row predating that default would
-- otherwise stop the not-null below from taking.
update public.generated_content
  set updated_at = coalesce(created_at, now())
  where updated_at is null;

alter table public.generated_content
  alter column updated_at set default now(),
  alter column updated_at set not null;

-- ---------------------------------------------------------------------------
-- Maintained by a trigger, which is a departure from the rest of this schema.
--
-- Everywhere else (profiles, voice_profiles, social_accounts) the writer sets
-- updated_at, and that works because every writer goes through one code path.
-- This table has several. refinePost and revertPost both update `content`
-- without going near this column, the library deletes straight through
-- PostgREST, and the "Users can manage own content ... for all" policy means a
-- signed-in browser can update the row itself with the anon key. A column that
-- only some of those paths remember to set would be worse than no column,
-- because it would look authoritative while being wrong.
--
-- So the database sets it. Every update, whatever wrote it.
-- ---------------------------------------------------------------------------
create or replace function public.touch_generated_content_updated_at()
returns trigger as $$
begin
  new.updated_at := now();
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists set_generated_content_updated_at on public.generated_content;

create trigger set_generated_content_updated_at
  before update on public.generated_content
  for each row
  execute function public.touch_generated_content_updated_at();

comment on column public.generated_content.updated_at is
  'When the row last changed, set by the set_generated_content_updated_at trigger on every update. Equals created_at for a post nobody has edited.';
