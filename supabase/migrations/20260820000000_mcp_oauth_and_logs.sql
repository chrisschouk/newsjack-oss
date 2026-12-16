-- Migration: 20260820000000_mcp_oauth_and_logs.sql
-- Description: Schema for MCP OAuth 2.1 authentication, clients, tokens, and execution telemetry logs.

-- ---------------------------------------------------------------------------
-- 1. OAuth Clients Table
-- ---------------------------------------------------------------------------
create table if not exists public.mcp_oauth_clients (
  id              uuid primary key default gen_random_uuid(),
  client_id       text not null unique,
  client_secret   text, -- null for public PKCE clients
  client_name     text not null,
  redirect_uris   text[] not null default '{}',
  user_id         uuid references public.profiles(id) on delete cascade,
  is_first_party  boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists mcp_oauth_clients_user_id_idx on public.mcp_oauth_clients(user_id);
create unique index if not exists mcp_oauth_clients_client_id_idx on public.mcp_oauth_clients(client_id);

alter table public.mcp_oauth_clients enable row level security;

drop policy if exists "Users view own oauth clients" on public.mcp_oauth_clients;
create policy "Users view own oauth clients"
  on public.mcp_oauth_clients for select
  using (auth.uid() = user_id or is_first_party = true);

drop policy if exists "Users manage own oauth clients" on public.mcp_oauth_clients;
create policy "Users manage own oauth clients"
  on public.mcp_oauth_clients for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access oauth clients" on public.mcp_oauth_clients;
create policy "Service role full access oauth clients"
  on public.mcp_oauth_clients for all
  to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 2. OAuth Authorization Codes Table (Short-lived, single use)
-- ---------------------------------------------------------------------------
create table if not exists public.mcp_oauth_codes (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,
  client_id             text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id               uuid not null references public.profiles(id) on delete cascade,
  redirect_uri          text not null,
  scope                 text not null default 'read:stories generate:posts roast:posts',
  code_challenge        text not null,
  code_challenge_method text not null default 'S256',
  expires_at            timestamptz not null default (now() + interval '10 minutes'),
  used_at               timestamptz,
  created_at            timestamptz not null default now()
);

create unique index if not exists mcp_oauth_codes_code_idx on public.mcp_oauth_codes(code);
create index if not exists mcp_oauth_codes_expires_at_idx on public.mcp_oauth_codes(expires_at);

alter table public.mcp_oauth_codes enable row level security;

drop policy if exists "Service role full access oauth codes" on public.mcp_oauth_codes;
create policy "Service role full access oauth codes"
  on public.mcp_oauth_codes for all
  to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 3. OAuth Tokens Table
-- ---------------------------------------------------------------------------
create table if not exists public.mcp_oauth_tokens (
  id                  uuid primary key default gen_random_uuid(),
  token_hash          text not null unique,
  refresh_token_hash  text unique,
  client_id           text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id             uuid not null references public.profiles(id) on delete cascade,
  scope               text not null default 'read:stories generate:posts roast:posts',
  expires_at          timestamptz not null default (now() + interval '30 days'),
  revoked_at          timestamptz,
  last_used_at        timestamptz,
  created_at          timestamptz not null default now()
);

create unique index if not exists mcp_oauth_tokens_hash_idx on public.mcp_oauth_tokens(token_hash);
create unique index if not exists mcp_oauth_tokens_refresh_hash_idx on public.mcp_oauth_tokens(refresh_token_hash) where refresh_token_hash is not null;
create index if not exists mcp_oauth_tokens_user_id_idx on public.mcp_oauth_tokens(user_id);

alter table public.mcp_oauth_tokens enable row level security;

drop policy if exists "Users view own oauth tokens" on public.mcp_oauth_tokens;
create policy "Users view own oauth tokens"
  on public.mcp_oauth_tokens for select
  using (auth.uid() = user_id);

drop policy if exists "Users revoke own oauth tokens" on public.mcp_oauth_tokens;
create policy "Users revoke own oauth tokens"
  on public.mcp_oauth_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Service role full access oauth tokens" on public.mcp_oauth_tokens;
create policy "Service role full access oauth tokens"
  on public.mcp_oauth_tokens for all
  to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 4. MCP Execution Telemetry Logs Table
-- ---------------------------------------------------------------------------
create table if not exists public.mcp_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references public.profiles(id) on delete cascade,
  client_id      text,
  tool_name      text not null,
  auth_type      text not null check (auth_type in ('oauth', 'api_key', 'legacy', 'anonymous')),
  duration_ms    integer not null default 0,
  status         text not null check (status in ('success', 'error')),
  error_message  text,
  request_id     text,
  created_at     timestamptz not null default now()
);

create index if not exists mcp_logs_user_id_idx on public.mcp_logs(user_id);
create index if not exists mcp_logs_tool_name_idx on public.mcp_logs(tool_name);
create index if not exists mcp_logs_created_at_idx on public.mcp_logs(created_at desc);

alter table public.mcp_logs enable row level security;

drop policy if exists "Users view own mcp logs" on public.mcp_logs;
create policy "Users view own mcp logs"
  on public.mcp_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Service role full access mcp logs" on public.mcp_logs;
create policy "Service role full access mcp logs"
  on public.mcp_logs for all
  to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 5. Helper RPCs for Token Verification & Telemetry
-- ---------------------------------------------------------------------------

-- verify_mcp_token: Verifies an OAuth access token hash
create or replace function public.verify_mcp_token(p_token_hash text)
returns table (user_id uuid, client_id text, scope text, token_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
    update public.mcp_oauth_tokens
    set last_used_at = now()
    where token_hash = p_token_hash
      and revoked_at is null
      and expires_at > now()
    returning mcp_oauth_tokens.user_id,
              mcp_oauth_tokens.client_id,
              mcp_oauth_tokens.scope,
              mcp_oauth_tokens.id;
end;
$$;

-- record_mcp_log: Log an execution event
create or replace function public.record_mcp_log(
  p_user_id uuid,
  p_client_id text,
  p_tool_name text,
  p_auth_type text,
  p_duration_ms integer,
  p_status text,
  p_error_message text default null,
  p_request_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.mcp_logs (
    user_id,
    client_id,
    tool_name,
    auth_type,
    duration_ms,
    status,
    error_message,
    request_id
  ) values (
    p_user_id,
    p_client_id,
    p_tool_name,
    p_auth_type,
    p_duration_ms,
    p_status,
    p_error_message,
    p_request_id
  ) returning id into v_id;

  return v_id;
end;
$$;
