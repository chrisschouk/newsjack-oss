-- Daily briefing email preferences.
--
-- Paid tiers (tier_limits.has_email_alerts) are auto-enrolled: they receive
-- the morning angles digest unless a row here says 'unsubscribed'.
-- Free users receive the teaser only if a row says 'subscribed' (opt-in).
-- Rows are written by the send/unsubscribe routes via service role; users
-- can read their own preference.

create table if not exists public.email_subscriptions (
  user_id uuid primary key references public.profiles on delete cascade,
  email text not null,
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  source text not null default 'optin' check (source in ('optin', 'auto', 'unsubscribe-link')),
  updated_at timestamptz not null default now()
);

alter table public.email_subscriptions enable row level security;

drop policy if exists "Users view own email subscription" on public.email_subscriptions;
create policy "Users view own email subscription"
  on public.email_subscriptions
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users manage own email subscription" on public.email_subscriptions;
create policy "Users manage own email subscription"
  on public.email_subscriptions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access email subs" on public.email_subscriptions;
create policy "Service role full access email subs"
  on public.email_subscriptions
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.email_subscriptions is
  'Morning angles digest preferences. Absence of a row means: auto-enrolled for has_email_alerts tiers, not subscribed for free.';
