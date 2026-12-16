-- User keywords: per-user custom keywords tracked within their industries. A
-- paid feature (Creator and above); free users get industry monitoring only.
-- The engine reads this with: select keyword from public.user_keywords where user_id = <id>

create table if not exists public.user_keywords (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete cascade not null,
  keyword text not null,
  created_at timestamptz not null default now()
);

-- Prevent case-insensitive duplicates per user.
create unique index if not exists user_keywords_user_keyword_idx
  on public.user_keywords (user_id, lower(keyword));

alter table public.user_keywords enable row level security;

drop policy if exists "Users manage own keywords" on public.user_keywords;
create policy "Users manage own keywords"
  on public.user_keywords
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access keywords" on public.user_keywords;
create policy "Service role full access keywords"
  on public.user_keywords
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.user_keywords is
  'Per-user custom keywords tracked within their industries. Gated to Creator/Pro/Agency tiers. Engine reads keyword + user_id.';
