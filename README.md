<p align="center">
  <a href="https://newsjack.cc">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.webp">
      <img alt="NewsJack. Post about the news while it's still news. Beside the headline, a sample morning briefing with a story, an angle and a draft post." src=".github/assets/banner-light.webp" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="#run-it-yourself"><b>Run it yourself</b></a> ·
  <a href="https://newsjack.cc">Use it hosted</a> ·
  <a href="https://newsjack.cc/briefings">Read today's briefing</a> ·
  <a href="#agent-skills">Agent skills</a> ·
  <a href="docs/SELF_HOSTING.md">Docs</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-ef4444?style=flat-square&labelColor=1c1917"></a>
  <a href="https://nodejs.org"><img alt="Node 20 or later" src="https://img.shields.io/badge/node-20%2B-ef4444?style=flat-square&labelColor=1c1917"></a>
  <a href="self-host/README.md"><img alt="Self-host with Docker Compose" src="https://img.shields.io/badge/self--host-Docker_Compose-ef4444?style=flat-square&labelColor=1c1917"></a>
</p>

NewsJack reads music-industry news for you and emails you each morning with the stories worth a post, an angle for each, and a draft of the lead post in your own voice. It is for independent artists, managers, publicists and small labels who have something to say about their industry and no time to read 65 news feeds before breakfast.

You edit the draft. You press publish. Nothing goes out on its own.

## Try it

There are three ways in, and none of them needs a card.

- **Read one.** [Today's briefing](https://newsjack.cc/briefings) is public.
- **Get your draft marked.** [Roast My Post](https://newsjack.cc/roast) gives a blunt edit of a post you paste in, with no sign-up.
- **Give the skills to your agent.** `npx skills add chrisschouk/newsjack-oss` works with Claude Code, Codex, Cursor and others.

## Run it free, or let us run it

It is the same product either way, and the choice is about who looks after the server.

| | **Run it yourself** | **Hosted at newsjack.cc** |
| --- | --- | --- |
| Cost | Free. You pay your own AI costs, a few pence a day for one person | A free plan with no card, and [paid plans](https://newsjack.cc/pricing) for more |
| Limits | None. Your account is on the top plan | Set by your plan |
| Setup | One machine with Docker, plus OpenRouter and Resend keys | An email address |
| Your data | On your machine | On ours, covered by the [privacy page](https://newsjack.cc/privacy) |
| Updates and backups | You | Us |
| Start | [Set it up](#run-it-yourself) | [Open newsjack.cc](https://newsjack.cc) |

Paying for the hosted version is how you support the open one.

## What lands in your inbox

<p align="center">
  <img alt="Sample NewsJack morning email. The lead story is about a radio group opening a weekly slot for unsigned artists, followed by a suggested angle, a ready-to-post draft and a red Make it mine button." src=".github/assets/briefing-email.webp" width="620">
</p>

<p align="center"><sub>This is the real email template. The stories, outlets and draft are made up for this page.</sub></p>

Through the day, new stories are scored against your industries, your keywords and a short description of your work.

<p align="center">
  <img alt="The Stories page: sample stories with a relevance score, how urgent each is, and a Create Jack button" src=".github/assets/app-stories.webp" width="820">
</p>

Every draft then waits for you. A scheduled post that falls due moves to "Waiting for you" and stays there until you press Publish.

<p align="center">
  <img alt="The Post Library: a sample LinkedIn draft marked Waiting for you, with Copy and Publish buttons" src=".github/assets/app-posts.webp" width="820">
</p>

It also comes with:

- **An anti-slop check.** Every draft is scored for the habits that give AI writing away. A draft that fails goes back for one rewrite, and you get whichever version scores better.
- **LinkedIn publishing,** if you connect your own account. X and newsletter drafts are yours to copy.
- **A Chrome extension** for turning the article you are reading into a story.
- **An MCP server and a command line tool,** so an assistant can read your stories and draft posts.

## What it can and cannot tell you

- **The score is a judgement by an AI model.** It says how well a story fits what you told NewsJack about yourself. It does not predict reach.
- **Drafts can be wrong.** Each one links to its source. Read the source before you post.
- **It has no sense of occasion.** A story about someone's death can score highly. Leave those alone, whatever the number says.
- **It cannot tell you whether a story is yours to speak on.** The [`newsjack-standing`](skills/newsjack-standing/SKILL.md) skill asks that question, and will refuse when the answer is no.

## Run it yourself

You need Docker with Compose, Node 20 or later, and keys from [OpenRouter](https://openrouter.ai/keys) and [Resend](https://resend.com/api-keys). Both services have free tiers.

```bash
git clone https://github.com/chrisschouk/newsjack-oss.git
cd newsjack-oss
node self-host/setup.mjs
```

The script writes `self-host/.env` and generates the secrets. Open that file, add your email address and your two keys, then start it:

```bash
docker compose -f self-host/docker-compose.yml up -d --build
```

Open <http://localhost:3000/signin>. The first briefing usually arrives the next morning.

[self-host/README.md](self-host/README.md) covers your own domain, updates and backups. If you would rather use Vercel and Supabase, whose free plans are enough for one person, follow [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) and allow about an hour.

Analytics and error reporting are off unless you add your own keys for them.

## Agent skills

The [`skills/`](skills) folder holds the method on its own, with no account and no server. An agent that reads `SKILL.md` can run it.

| Skill | What it does |
| --- | --- |
| [`newsjack-monitor`](skills/newsjack-monitor/SKILL.md) | Builds a morning briefing from the trade press |
| [`newsjack-standing`](skills/newsjack-standing/SKILL.md) | Checks whether a story is yours to speak on |
| [`newsjack-angle`](skills/newsjack-angle/SKILL.md) | Finds three to five angles, then picks one |
| [`newsjack-draft`](skills/newsjack-draft/SKILL.md) | Drafts the post in your voice, then roasts it |
| [`newsjack-handoff`](skills/newsjack-handoff/SKILL.md) | Connects your agent to NewsJack over MCP |

```bash
npx skills add chrisschouk/newsjack-oss
```

As a Claude Code plugin:

```bash
claude plugin marketplace add chrisschouk/newsjack-oss
claude plugin install newsjack-skills@newsjack-skills
```

To let an assistant read stories from your own copy, point the MCP server at it. [docs/CLI-MCP.md](docs/CLI-MCP.md) has the setup for each client.

## Made by Total Audio Promo

<a href="https://totalaudiopromo.com"><img align="right" alt="The Total Audio Promo dog, relaxing against a pair of speakers" src=".github/assets/tap/tap-dog.webp" width="190"></a>

I'm Chris. I have spent five years pitching music to UK radio, and I release my own as sadact. NewsJack began as the tool I wanted every morning, and I still read its email every day.

[Total Audio Promo](https://totalaudiopromo.com) makes tools for independent artists who do their own promotion. They share a few rules:

- **You make the calls.** Our tools draft and suggest. You decide what goes out in your name.
- **People first.** A journalist or a producer is someone you work with, and a story is about someone.
- **Honest numbers.** If a number does not help you decide, we leave it out. If we are guessing, we say so.
- **Calm.** No streaks, no badges, no "you're on fire".

You can read [what we won't build](https://totalaudiopromo.com/principles), or try the other tools:

- [SpotCheck](https://github.com/chrisschouk/spotcheck-oss) checks a Spotify playlist for bot-farm patterns before you pay for a placement.
- [TAP](https://totalaudiopromo.com) runs your own radio campaign, with every pitch read by you before it goes.

<br clear="right">

## Contributing

Issues and pull requests are welcome, and a news feed we have missed is a good first one. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup and house style. Report a security problem privately through [SECURITY.md](SECURITY.md).

<details>
<summary><b>How it works, and where things live</b></summary>

1. **Scan.** The scanner reads the feeds every 5 minutes with Docker, or every 15 with the GitHub Actions schedule. It skips anything it has seen and asks the model to score each new story.
2. **Store.** Stories above the relevance floor are kept for seven days.
3. **Brief.** At about 07:00 UTC the best stories of the last day become a briefing. The email follows, with the lead draft rewritten in your saved voice.
4. **Draft.** You pick a story, NewsJack drafts the post, checks it for slop and saves it for you.

Every model call goes through [OpenRouter](https://openrouter.ai) (`apps/web/lib/ai.ts`). You can change the models with environment variables, and [`.env.example`](.env.example) explains every setting.

```
apps/web/          Next.js app: dashboard, API routes, scheduled jobs, public pages
apps/extension/    Chrome extension for capturing a story from any page
packages/mcp/      MCP server and CLI over a NewsJack instance's API
packages/sdk/      TypeScript client for the same API
packages/ui/       Shared React components
skills/            Agent skills, usable without the app
self-host/         Docker Compose setup
supabase/          Database migrations
docs/              Self-hosting and MCP guides
```

To work on it locally:

```bash
cp .env.example .env                  # fill in your keys
cp .env.example apps/web/.env.local   # next dev reads this one
pnpm install
pnpm build
pnpm dev
```

`pnpm test` runs the test suite and `pnpm typecheck` checks types.

</details>

## Licence

[MIT](LICENSE). Use it, change it and sell what you build with it. The NewsJack name and logo are not included: see [TRADEMARK.md](TRADEMARK.md). Copyright Chris Schofield, trading as Total Audio Promo.

Questions: [info@totalaudiopromo.com](mailto:info@totalaudiopromo.com) or [@chrisschouk](https://x.com/chrisschouk) on X.
