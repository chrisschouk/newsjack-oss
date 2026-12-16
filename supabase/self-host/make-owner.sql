-- Make one account the owner of a self-hosted NewsJack.
--
-- Every new sign-up starts on the free tier, which gets no morning email and a
-- three-story daily cap. On your own instance you want everything, so this
-- moves your account to the top tier (unlimited stories, the morning briefing,
-- your saved voice in the lead draft, API keys for the MCP server).
--
-- Run it once in the Supabase SQL editor after you have signed up, with your
-- own email address in place of the placeholder.

update public.subscriptions
set tier = 'agency', status = 'active'
where user_id = (
  select id from auth.users where lower(email) = lower('you@example.com')
);

-- Check it worked: this should return one row with tier = agency.
select u.email, s.tier, s.status
from public.subscriptions s
join auth.users u on u.id = s.user_id
where lower(u.email) = lower('you@example.com');
