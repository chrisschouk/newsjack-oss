# Contributing to Newsjack

Thanks for your interest in contributing. This guide covers what you need to get started.

## Project Overview

Newsjack is a pnpm + Turbo monorepo:

| Component | Directory | Stack |
| --------- | --------- | ----- |
| Web dashboard | `apps/web/` | Next.js 15, React 19, Supabase, Stripe, Tailwind |
| Chrome extension | `apps/extension/` | TypeScript, React 18, Vite + CRXJS |
| MCP and CLI adapter | `packages/mcp/` | MCP stdio transport over hosted Agent Operations |
| TypeScript SDK | `packages/sdk/` | Client for hosted Agent Operations |
| Shared UI | `packages/ui/` | Components used by NewsJack |

## Dev Setup

```bash
git clone https://github.com/chrisschouk/newsjack-oss.git
cd newsjack-oss
cp .env.example .env    # fill in credentials
pnpm install
pnpm dev                # starts all apps via Turbo
```

## Scripts

| Command | What it does |
| ------- | ------------ |
| `pnpm dev` | Start all apps (Turbo) |
| `pnpm build` | Build all packages and apps |
| `pnpm typecheck` | TypeScript validation |
| `pnpm lint` | ESLint across all packages |
| `pnpm check` | Read-only live and repository checks |
| `pnpm setup` | Run every available setup and production probe |

## Code Style

- TypeScript strict mode
- UK spelling in user-facing text (colour, prioritise, licence)
- No emojis in code or output
- Commits use `feat:` / `fix:` / `docs:` / `chore:` prefixes

## Pull Requests

1. Fork the repo and create a branch from `main`
2. Make your changes
3. Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` -- all must pass
4. Open a PR with a clear description of what changed and why

GitHub runs the same checks on every pull request, then builds the Docker setup from scratch and runs `self-host/smoke-test.sh` against it.

Keep PRs focused. One feature or fix per PR.

## Questions?

Open an issue. Happy to help.
