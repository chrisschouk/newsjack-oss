-- Per-category focus: a short free-text description of the beat a user actually
-- covers within an industry.
--
-- The scanner previously scored every story against the industry slug alone, so
-- "music" was the entire brief and a hyperpop signing scored the same as a story
-- about independent radio promotion. Subscribing to an industry says which feeds
-- to read; it says nothing about which stories are worth reading.
--
-- Lives on user_industries rather than on the profile because the niche differs
-- per category: someone can cover UK indie in `music` and B2B SaaS in `marketing`.
--
-- Free text rather than a fixed genre list on purpose. The relevance score is
-- produced by a language model, so "not mainstream pop or celebrity news" is
-- something it can act on directly, and it generalises to artists and subgenres
-- no fixed list would have contained.

alter table public.user_industries
  add column if not exists focus text;

comment on column public.user_industries.focus is
  'Free-text description of the beat this user covers within this industry. Fed into the relevance scoring prompt. Null means score against the industry alone.';

-- Length is enforced in the application layer too; this is the backstop that
-- keeps a runaway value out of every scoring prompt.
alter table public.user_industries
  drop constraint if exists user_industries_focus_length;

alter table public.user_industries
  add constraint user_industries_focus_length
  check (focus is null or char_length(focus) <= 500);
