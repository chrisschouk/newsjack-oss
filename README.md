```
                         _          __
  ___  ___ _    _____   (_)__ _____/ /__
 / _ \/ -_) |/|/ (_-<  / / _ `/ __/  '_/
/_//_/\__/|__,__/___/_/ /\_,_/\__/_/\_\
                   |___/
```

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org)

NewsJack watches music-industry news for you and emails you each morning with the stories worth a post, an angle for each, and a draft of the lead post in your own voice. Through the day it scores new stories against what you care about, and when you want to react to one it drafts the post for you to edit and approve.

I built it for music PR, ran it as a hosted product at [newsjack.cc](https://newsjack.cc), and I now publish it so you can run your own copy. It is made by [Total Audio Promo](https://totalaudiopromo.com).

## What you get

- **A morning briefing by email.** Every morning, the best stories from the last 24 hours, each with a suggested angle and how long the window is likely to stay open. The lead story comes with a ready-to-edit post written in the voice you saved.
- **A scored news feed.** 65 hand-checked music-industry RSS feeds, plus any feeds you add, scored for relevance to your industries, keywords and a short description of your work.
- **Drafts you approve.** Pick a story and NewsJack drafts a post for LinkedIn, X, Threads or a newsletter. Every draft passes an anti-slop check before you see it. Nothing is posted until you approve it.
- **LinkedIn publishing (optional).** Connect your own LinkedIn account and publish an approved post from the dashboard.
- **Roast My Post.** Paste a draft and get a blunt critique against the current news cycle.
- **An MCP server and CLI**, so Claude or another assistant can read your stories and draft posts.

## Run your own

For Docker, follow the [Compose setup](self-host/README.md). It runs PostgreSQL, Supabase Auth and PostgREST on your own machine.

For a managed database and a hosted app, follow these steps.

1. Create a free [Supabase](https://supabase.com) project and push the schema with `supabase db push`.
2. Deploy `apps/web` to Vercel (the free Hobby plan works) or any host that runs Next.js.
3. Set about eight environment variables: Supabase, an [OpenRouter](https://openrouter.ai) key, a [Resend](https://resend.com) key, your site address, a sender address and a cron secret.
4. Sign up on your instance, then run one SQL snippet to give your account everything.
5. Turn on the GitHub Actions schedule in your fork so the scan and the morning email run.

**[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)** walks through every step, with costs. Expect about an hour the first time, and a few pence a day in AI calls.

## Develop locally

```bash
git clone https://github.com/chrisschouk/newsjack-oss.git
cd newsjack-oss
cp .env.example .env                       # fill in your keys
cp .env.example apps/web/.env.local        # next dev reads this one
pnpm install
pnpm dev
```

Node 20 or later and pnpm 9 or later. `pnpm test` runs the Vitest suite and `pnpm typecheck` checks types across the monorepo. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## Run it with Docker

You can also run your own copy, with the morning briefing email, on one machine with Docker Compose:

```bash
node self-host/setup.mjs        # writes self-host/.env with generated secrets
docker compose -f self-host/docker-compose.yml up -d --build
```

[self-host/README.md](self-host/README.md) covers the keys you need (OpenRouter and Resend), your own domain, updates and backups.

## How it works

1. **Scan.** Every quarter hour the scanner reads the feeds, skips anything it has already seen or rejected, and asks the model to score each new story for each user's industries and focus.
2. **Store.** Stories above the relevance floor are kept for seven days.
3. **Brief.** Each morning (07:00 UTC by default) the best stories of the last day become a briefing with angles and a grounded lead draft. It is emailed straight after, with the lead draft rewritten in your saved voice.
4. **Draft.** When you pick a story, NewsJack drafts the post, checks it for slop and saves it for you to edit, schedule or publish.

Every model call goes through [OpenRouter](https://openrouter.ai) (`apps/web/lib/ai.ts`). The default chain is DeepSeek V4.1 Flash with a GLM fallback, and both can be changed with environment variables.

## Repository layout

```
apps/web/          Next.js app: dashboard, API routes, scheduled jobs, public pages
apps/extension/    Chrome extension for capturing a story from any page
packages/mcp/      MCP server and CLI over a NewsJack instance's API
packages/sdk/      TypeScript client for the same API
packages/ui/       Shared React components
scripts/           Read-only checks (pnpm check) and operational scripts
supabase/          Database migrations and the self-hosting owner snippet
docs/              Self-hosting guide, MCP guide and design notes
```

## CLI and MCP

The CLI and MCP server talk to a NewsJack instance's API with an API key you create in the dashboard (`nj_ak_*`). For your own instance, point them at it:

```bash
export NEWSJACK_API_BASE=https://news.example.org/api
export NEWSJACK_API_KEY=nj_ak_your_key
pnpm build
pnpm cli stories --limit 5
pnpm mcp
```

Host configuration for Claude Code, Claude Desktop and others is in [docs/CLI-MCP.md](docs/CLI-MCP.md).

## Configuration

[`.env.example`](.env.example) lists every setting with a comment on what it does. A self-hosted instance needs the Supabase keys, `OPENROUTER_API_KEY`, `RESEND_API_KEY`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL` and `EMAIL_FROM`. LinkedIn publishing adds three more. Stripe, PostHog and Sentry are optional and can stay blank.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and house style, and [SECURITY.md](SECURITY.md) to report a vulnerability privately.

## Licence

[MIT](LICENSE). Copyright Chris Schofield, trading as Total Audio Promo.

Questions: [info@totalaudiopromo.com](mailto:info@totalaudiopromo.com) or [@chrisschouk](https://x.com/chrisschouk) on X.
