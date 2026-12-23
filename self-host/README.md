# Self-hosting NewsJack

This folder runs the whole of NewsJack on your own machine or server with Docker Compose: the dashboard, the database, sign-in, the news scan every five minutes and the morning briefing email. It runs as a single-owner install. Your account is created for you on the unlimited plan, nobody else can sign up, and nothing needs Stripe.

You need Docker with Compose v2, Node 20 or later (only for the setup script), and two accounts that both have free tiers:

- [OpenRouter](https://openrouter.ai/keys) pays for scoring stories and drafting posts. Expect a few pence a day.
- [Resend](https://resend.com/api-keys) sends the morning email and your sign-in codes.

Run `docker compose version` before you start. Docker Desktop includes Compose. If you installed Docker with Homebrew or run it through Colima, Compose is a separate install, and without it the command answers `unknown command: docker compose`. Docker's [install guide](https://docs.docker.com/compose/install/) covers each system.

## Start it

```bash
git clone https://github.com/chrisschouk/newsjack-oss.git
cd newsjack-oss
node self-host/setup.mjs
```

The setup script writes `self-host/.env` and generates every secret the stack needs. Open that file and set:

- `OWNER_EMAIL`: the address you sign in with and the briefing goes to.
- `OPENROUTER_API_KEY` and `RESEND_API_KEY`.
- `EMAIL_FROM`: leave it as `onboarding@resend.dev` unless you have verified your own domain in Resend. With that default sender, Resend only delivers to the address your Resend account is registered with, so use that address as `OWNER_EMAIL`.

Then start everything:

```bash
docker compose -f self-host/docker-compose.yml up -d --build
```

The first build can take around ten minutes on a laptop. Port 3000 needs to be free. When it finishes, open <http://localhost:3000/signin>, enter your email and type the six-digit code you are sent.

## First run

1. Pick your industries and keywords on the first-run screens (or later in Settings, Sources). The scan only reads feeds for the industries you choose.
2. The scan runs straight away and then every five minutes. Stories appear under Stories as they score.
3. Add a few of your own posts under Settings, Your voice, so the lead draft in the email is written the way you write.

## The morning email

The schedule is the same one newsjack.cc runs, read from `apps/web/vercel.json`. Times are UTC:

| Time (UTC) | Job |
| --- | --- |
| Every 5 minutes | Scan your feeds and score new stories |
| 07:00 | Build the day's briefing from your best stories of the last 24 hours |
| 07:20 | Email it to you, with the lead draft in your saved voice |
| Every 15 minutes | Move scheduled posts to ready (nothing posts on its own) |
| 03:00 | Clear out stories older than seven days |

The briefing needs at least one story scoring 0.6 or more in the last 24 hours (`BRIEFING_MIN_STORIES` in `.env` raises that), so the first email usually arrives the morning after your first day of scanning. In the UK, 07:20 UTC is 07:20 in winter and 08:20 in summer.

To check the email without waiting, run the two jobs by hand from the repository folder:

```bash
CRON_SECRET=$(grep ^CRON_SECRET= self-host/.env | cut -d= -f2-)
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/briefings/refresh
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/briefings/send
```

The send job answers with how many emails it sent, skipped and failed. If one failed, `docker compose -f self-host/docker-compose.yml logs app` says why (usually a sender Resend will not accept).

## What runs

| Service | What it does |
| --- | --- |
| `db` | Postgres, using Supabase's image so the roles and `auth` schema the app expects are there |
| `auth` | Supabase Auth, which sends sign-in codes and issues sessions |
| `rest` | PostgREST, the database API the app's Supabase client talks to |
| `migrate` | Runs once at start: applies `supabase/migrations` and creates your account |
| `app` | The NewsJack web app, on port 3000 |
| `cron` | Calls the scheduled jobs on the app with `CRON_SECRET` |

Only `app` has a port on your machine. It serves Auth and PostgREST under its own address (`/auth/v1` and `/rest/v1`), so the browser and the server reach the database the same way and there is no second port to secure.

## On a server with your own domain

1. Set `SITE_URL=https://news.example.com` in `self-host/.env`.
2. Put a reverse proxy with HTTPS in front of `127.0.0.1:3000`. With Caddy that is one line in the Caddyfile: `news.example.com { reverse_proxy 127.0.0.1:3000 }`.
3. Rebuild, because the site address is fixed into the app at build time: `docker compose -f self-host/docker-compose.yml up -d --build`.

To reach the app from other machines without a proxy, set `APP_BIND=0.0.0.0`. Do that only on a private network, since sign-in codes would then travel without HTTPS.

## Optional settings

All of these go in `self-host/.env`. Restart with `up -d` after changing one, or `up -d --build` for `SITE_URL`.

- **LinkedIn publishing.** Create an app at [linkedin.com/developers](https://www.linkedin.com/developers/apps), add the "Share on LinkedIn" product, set its redirect URL to `<SITE_URL>/api/social/linkedin/callback`, then set `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`. LinkedIn asks you to reconnect about every 60 days.
- **Another SMTP server for sign-in codes.** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_ADMIN_EMAIL`. The morning email still goes through Resend.
- **More people.** `DISABLE_SIGNUP=false` lets anyone who can reach the site sign up. New accounts start on the free plan; change a plan with `update public.subscriptions set tier = 'agency' where user_id = ...`.
- **Different models.** `OPENROUTER_MODEL` and `OPENROUTER_FALLBACK_MODELS`, as described in the root `.env.example`.
- **Skip a job.** `CRON_SKIP` takes comma-separated paths. The AI health probe is skipped by default because it calls every model every 30 minutes.

## Updating

```bash
git pull
docker compose -f self-host/docker-compose.yml up -d --build
```

`migrate` applies any new migrations before the app starts. Applied migrations are recorded in `supabase_migrations.schema_migrations`, the same table the Supabase CLI uses.

## Backups

Everything lives in the `newsjack_db-data` volume. A nightly dump is enough:

```bash
docker compose -f self-host/docker-compose.yml exec -T db pg_dump -U postgres postgres > newsjack-$(date +%F).sql
```

## Moving from newsjack.cc or a Supabase project

Export your rows from the old project with `pg_dump --data-only --table=...` for the tables you want to keep (`user_industries`, `user_keywords`, `voice_profiles`, `user_sources`, `generated_content`) and load them with `psql` into the `db` service. Your user id will differ on the new install, so replace the old id with the new one (`select id from auth.users`) before loading.

## Troubleshooting

- **No sign-in code arrives.** `docker compose -f self-host/docker-compose.yml logs auth` shows the SMTP error. With the default Resend sender, the code only reaches the address your Resend account belongs to. Auth also refuses a second code for the same address within 60 seconds.
- **"Signups not allowed".** The address you typed is not `OWNER_EMAIL`. Fix `.env` and run `docker compose -f self-host/docker-compose.yml up -d` again; `migrate` creates the account.
- **No stories.** Check that you picked industries, then `docker compose -f self-host/docker-compose.yml logs cron app` for the scan's result and any OpenRouter error.
- **Start again from nothing.** `docker compose -f self-host/docker-compose.yml down -v` deletes the database volume.
