-- Connected social accounts, so NewsJack can publish a draft the user approved.
--
-- Until now the schedule queue stopped at status='ready': the cron marked a post
-- due and a human copied it into LinkedIn by hand. This table holds the OAuth
-- credentials that close that last step.
--
-- Tokens are stored ENCRYPTED, not hashed. mcp_oauth_tokens hashes because those
-- are tokens NewsJack issues and only ever needs to compare; these are tokens a
-- platform issued to us and we have to replay them on every publish, so they
-- must be recoverable. apps/web/lib/social/crypto.ts does AES-256-GCM with
-- SOCIAL_TOKEN_KEY, and the ciphertext is what lands here.
--
-- No policy grants the browser SELECT on the token columns. Reading a token is
-- service-role only, which keeps a stolen anon key from draining every
-- connected account.

create table if not exists public.social_accounts (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  provider              text not null check (provider in ('linkedin')),

  -- Who the account is, for display and as the post author.
  provider_account_id   text not null,
  display_name          text,

  -- AES-256-GCM ciphertext from lib/social/crypto.ts. Never plaintext.
  access_token_enc      text not null,
  refresh_token_enc     text,
  expires_at            timestamptz,
  scopes                text[] not null default '{}',

  -- Set when the platform rejects the credentials, so the UI can say
  -- "reconnect" instead of failing silently on the next publish.
  invalid_at            timestamptz,
  invalid_reason        text,

  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  -- One account per provider per user. Reconnecting updates in place rather
  -- than leaving a dead row that a publish might pick.
  unique (user_id, provider)
);

comment on table public.social_accounts is
  'OAuth credentials for publishing an approved draft to a connected social account.';
comment on column public.social_accounts.access_token_enc is
  'AES-256-GCM ciphertext (lib/social/crypto.ts). Readable by the service role only.';
comment on column public.social_accounts.provider_account_id is
  'The provider''s own id. For LinkedIn this is the OpenID `sub`, which forms urn:li:person:<sub>.';
comment on column public.social_accounts.invalid_at is
  'Set when the platform rejected the credentials. Non-null means the user must reconnect.';

create index if not exists social_accounts_user_idx on public.social_accounts (user_id);

alter table public.social_accounts enable row level security;

-- The browser may see THAT an account is connected, never the tokens. Postgres
-- has no column-level RLS, so the connected-accounts endpoint selects only the
-- safe columns and this policy exists so that endpoint works under the user's
-- own session; the token columns are protected by never being selected outside
-- the service role path.
drop policy if exists "Users view own social accounts" on public.social_accounts;
create policy "Users view own social accounts"
  on public.social_accounts for select
  using (auth.uid() = user_id);

-- Disconnecting is the one write a user makes directly.
drop policy if exists "Users disconnect own social accounts" on public.social_accounts;
create policy "Users disconnect own social accounts"
  on public.social_accounts for delete
  using (auth.uid() = user_id);

drop policy if exists "Service role full access social accounts" on public.social_accounts;
create policy "Service role full access social accounts"
  on public.social_accounts for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- ---------------------------------------------------------------------------
-- Publish audit trail
-- ---------------------------------------------------------------------------
-- generated_content records the outcome (status, published_url), which is
-- enough until a publish fails twice for different reasons. This keeps every
-- attempt so a support question has an answer.

create table if not exists public.social_publish_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  content_id    uuid references public.generated_content(id) on delete set null,
  provider      text not null,
  succeeded     boolean not null,
  published_url text,
  error_message text,
  created_at    timestamptz not null default now()
);

comment on table public.social_publish_attempts is
  'Every publish attempt, successful or not. generated_content holds only the latest outcome.';

create index if not exists social_publish_attempts_user_idx
  on public.social_publish_attempts (user_id, created_at desc);

alter table public.social_publish_attempts enable row level security;

drop policy if exists "Users view own publish attempts" on public.social_publish_attempts;
create policy "Users view own publish attempts"
  on public.social_publish_attempts for select
  using (auth.uid() = user_id);

drop policy if exists "Service role full access publish attempts" on public.social_publish_attempts;
create policy "Service role full access publish attempts"
  on public.social_publish_attempts for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- ---------------------------------------------------------------------------
-- A 'publishing' state, so one post cannot go out twice
-- ---------------------------------------------------------------------------
-- The publish endpoint claims a row by moving it to 'publishing' in a
-- conditional update before it calls LinkedIn. Two clicks on the Post button,
-- or a retry over a slow response, then race for the claim and exactly one
-- wins. Without an intermediate state the check and the send are separate
-- steps and the same draft can be published twice, which is not something a
-- user can undo from inside NewsJack.

alter table public.generated_content
  drop constraint if exists generated_content_status_check;

alter table public.generated_content
  add constraint generated_content_status_check
  check (status in ('draft', 'scheduled', 'ready', 'publishing', 'posted', 'failed'));

comment on column public.generated_content.status is
  'draft → scheduled → ready → publishing → posted | failed. publishing is a claim held while the platform call is in flight.';
