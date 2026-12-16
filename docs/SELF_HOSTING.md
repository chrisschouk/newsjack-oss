# Self-hosting NewsJack

This guide gets your own copy of NewsJack running, with the morning briefing landing in your inbox each day. It assumes you are comfortable with GitHub, a terminal and pasting values into dashboards. The first run takes about an hour.

## What it costs

| Service | What it does | Cost for one person |
| --- | --- | --- |
| [Supabase](https://supabase.com) | Database and sign-in | Free plan is enough. Free projects pause after a week without activity, but the scheduled scan keeps yours busy. |
| [Vercel](https://vercel.com) | Runs the web app | Free Hobby plan is enough for personal use. |
| [OpenRouter](https://openrouter.ai) | AI scoring and drafting | Pay as you go. A few pence a day for one person on the default models. Set a credit limit on the key. |
| [Resend](https://resend.com) | Sends the morning email | Free plan (3,000 emails a month). |
| GitHub Actions | Runs the schedule | Free for public repositories. |

LinkedIn publishing is optional and free, but needs a LinkedIn developer app (step 8).

## 1. Fork the repository

Fork this repository to your own GitHub account. Keep the fork public if you want GitHub Actions minutes for free.

## 2. Create the database

1. Create a new project in Supabase. Note the project's URL, its `anon` key and its `service_role` key (Project Settings > API).
2. Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then from the root of your fork:

   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>   # the subdomain of your Supabase URL
   supabase db push                                  # applies every file in supabase/migrations
   ```

3. In Supabase, open Authentication > URL Configuration. Set **Site URL** to your deployment address (you will know it after step 4; come back then) and add `https://<your-domain>/auth/callback` under **Redirect URLs**.

## 3. Get the other keys

- **OpenRouter:** create an API key at [openrouter.ai/keys](https://openrouter.ai/keys) and give it a monthly limit.
- **Resend:** create an API key. To send from your own address, verify your domain in Resend. To skip that, use `NewsJack <onboarding@resend.dev>` as the sender: Resend then delivers only to the email address your Resend account uses, which is fine when that address is yours.
- **Cron secret:** any long random string. `openssl rand -hex 32` makes one.

## 4. Deploy the app

On Vercel:

1. Import your fork as a new project and set **Root Directory** to `apps/web`.
2. **On the free Hobby plan, first delete the `crons` block from `apps/web/vercel.json` in your fork.** Hobby allows one cron a day and refuses to deploy a project with more ([Vercel docs](https://vercel.com/docs/cron-jobs/usage-and-pricing)). GitHub Actions does the scheduling instead (step 6). On Vercel Pro you can keep the block and skip step 6.
3. Add these environment variables, then deploy:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | The `service_role` key. Keep it secret. |
| `OPENROUTER_API_KEY` | Your OpenRouter key |
| `RESEND_API_KEY` | Your Resend key |
| `CRON_SECRET` | The random string from step 3 |
| `NEXT_PUBLIC_SITE_URL` | Your deployment's address, for example `https://news.example.org` |
| `EMAIL_FROM` | The sender, for example `NewsJack <briefing@example.org>` |
| `CONTACT_EMAIL` | Where contact-form messages go (your address) |
| `BRIEFING_MIN_STORIES` | `1`, so a quiet day still sends the one story worth reading. The hosted site used 5. |

Leave the Stripe, PostHog, Sentry and WebMCP variables unset. Every option is explained in [`.env.example`](../.env.example).

Other hosts work too. NewsJack is a standard Next.js app in a pnpm workspace: build with `pnpm install && pnpm --filter @newsjack/web build` and start with `pnpm --filter @newsjack/web start`. Your host must allow requests of up to five minutes for the scan and the email routes.

## 5. Make yourself the owner

1. Open your deployment, sign up with your email address and confirm it.
2. Finish onboarding: choose your industries, add your keywords and a sentence or two about your work.
3. In the Supabase SQL editor, run [`supabase/self-host/make-owner.sql`](../supabase/self-host/make-owner.sql) with your email address in place of the placeholder. That moves your account to the top tier, which turns on the morning email, unlimited stories and your own voice in the lead draft.
4. To stop anyone else signing up, turn off **Allow new users to sign up** under Authentication > Sign In / Providers in Supabase.

## 6. Turn on the schedule

The scan, the morning briefing and the clean-up are web routes that something has to call. In your fork on GitHub:

1. Settings > Secrets and variables > Actions > **Variables**: add `NEWSJACK_URL` with your deployment address.
2. Same page, **Secrets**: add `CRON_SECRET` with the same value you gave Vercel.
3. Open the Actions tab, enable workflows if GitHub asks, and find **Self-hosted schedule**.

The workflow ([`.github/workflows/self-host-schedule.yml`](../.github/workflows/self-host-schedule.yml)) scans the feeds every 15 minutes and builds and sends the briefing at about 07:07 UTC. To change the time, edit the `7 7 * * *` line in your fork (minute, then hour, in UTC). GitHub can start scheduled runs some minutes late when it is busy.

GitHub pauses scheduled workflows in a public repository after 60 days without a commit. If the email stops, re-enable the workflow on the Actions tab.

To see it work straight away, run the workflow by hand with **Run workflow**: first with `scan`, then with `briefing` once some stories have arrived.

## 7. Personalise the briefing

All of these are in your dashboard's Settings:

- **Voice:** paste a few of your own posts. The lead draft in your morning email is rewritten to sound like you.
- **Sources:** add your own RSS feeds, or switch off built-in ones you never want.
- **Industries and keywords:** these decide what the scan keeps for you.

## 8. LinkedIn publishing (optional)

1. Create an app at [linkedin.com/developers/apps](https://www.linkedin.com/developers/apps) and add the **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect** products.
2. Add `https://<your-domain>/api/social/linkedin/callback` as an authorised redirect URL.
3. Set `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` and `SOCIAL_TOKEN_KEY` (`openssl rand -base64 32`) in Vercel and redeploy.
4. Connect your account from Settings. LinkedIn tokens last about 60 days, after which you reconnect.

## Troubleshooting

- **No email arrived.** Run the **Self-hosted schedule** workflow by hand with `briefing` and read its log. `quality floor not met` means no story scored highly enough in the last day, so wait for more scans or lower `BRIEFING_MIN_STORIES`. `RESEND_API_KEY not set` or a Resend error means the email settings need another look.
- **401 from the workflow.** The `CRON_SECRET` secret in GitHub does not match the one in Vercel.
- **Sign-in link goes to the wrong site.** Check the Site URL and Redirect URLs in Supabase (step 2).
- **The deploy fails with a cron error.** You are on Vercel Hobby with the `crons` block still in `apps/web/vercel.json` (step 4).

## Keeping up to date

Use GitHub's **Sync fork** button. When a pull request adds a file to `supabase/migrations`, run `supabase db push` again after syncing.
