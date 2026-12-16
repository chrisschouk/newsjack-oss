-- Contact messages: enquiries submitted from the public /contact form. Stored
-- as an audit trail alongside the Resend email to the team inbox. Write-only
-- from the app (service role inserts); no public read.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  message text not null,
  type text not null,
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

drop policy if exists "Service role full access contact messages" on public.contact_messages;
create policy "Service role full access contact messages"
  on public.contact_messages
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.contact_messages is
  'Public contact-form enquiries. Inserted by the service role; emailed to the team via Resend. No public read.';
