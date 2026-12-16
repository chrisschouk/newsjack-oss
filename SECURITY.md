# Security

If you find a vulnerability in NewsJack, please report it privately rather than in a public issue.

- Use GitHub's **Report a vulnerability** button on the Security tab of this repository, or
- email info@totalaudiopromo.com with "NewsJack security" in the subject.

I aim to reply within a week. Please give me a reasonable chance to fix the problem before you publish details.

If you run your own instance, keep `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` and `SOCIAL_TOKEN_KEY` out of anything public, and rotate them if they ever leak.
