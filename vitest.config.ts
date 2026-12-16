import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: {
      // Mirror apps/web's tsconfig "@/*" path so unit tests can import route
      // helpers that reference shared lib modules via the alias.
      '@': fileURLToPath(new URL('./apps/web', import.meta.url)),
      // Package tests run from a clean checkout too. Resolve workspace source
      // instead of relying on another command having produced dist/ first.
      '@totalaudiopromo/newsjack-sdk': fileURLToPath(
        new URL('./packages/sdk/src/index.ts', import.meta.url)
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts'],
    // `.claude/worktrees` is where agent worktrees land. Without it listed, a
    // parallel agent's checkout gets collected as if it were part of this tree
    // and fails on deps it has not installed, which reads as nine broken test
    // files in code nobody touched.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/e2e/**',
      '**/.worktrees/**',
      '**/.claude/worktrees/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      // Gate the deterministic core — the pure logic we extract and unit-test.
      // Scoped deliberately: React components, pages and the I/O bodies of API
      // routes are covered by typecheck and (later) e2e, not by unit coverage,
      // so listing them here would only produce a misleading denominator.
      include: [
        // The provider failover layer. Gated because a regression here takes
        // content generation down for every user, which is exactly what
        // happened when an exhausted OpenRouter key had no fallback.
        'apps/web/lib/ai.ts',
        'apps/web/lib/voice.ts',
        'apps/web/lib/controls.ts',
        'apps/web/lib/formats.ts',
        'apps/web/lib/slop-score.ts',
        // The scorer now decides whether a draft goes back for a rewrite, so
        // the threshold and the repair prompt are load-bearing rather than
        // eval-only, and the deterministic bits of the fix are gated with it.
        'apps/web/lib/slop-repair.ts',
        // The shared score-repair-select loop extracted from generate.ts, used
        // by the generator and the briefing email. Gated with the scorer and
        // the repair prompt because it decides whether copy goes back.
        'apps/web/lib/slop-gate.ts',
        'apps/web/lib/attribution.ts',
        // The refine path is a second way for a model call to reach a saved
        // post, with its own cap and its own ownership check.
        'apps/web/lib/refine.ts',
        'apps/web/lib/refine-post.ts',
        // Grounding runs on every generation and had no tests at all: it is the
        // only thing standing between an invented statistic and a post going
        // out under the user's own name.
        'apps/web/lib/grounding.ts',
        'apps/web/lib/roast-share.ts',
        'apps/web/app/dashboard/content/filters.ts',
        'apps/web/app/api/stripe/webhook/handlers.ts',
        // Shared by the webhook and the confirmation page. The claim is what
        // stops a buyer getting two welcome emails.
        'apps/web/lib/billing/checkout-fulfilment.ts',
        // Decides whether the confirmation page may say "Payment received".
        'apps/web/lib/billing/checkout-confirmation.ts',
        'apps/web/app/api/generate/helpers.ts',
        'apps/web/app/api/engine/scan/helpers.ts',
        // The feed-summary sanitiser used to live in scan/helpers.ts. It moved
        // to lib/ so the stories page could reuse it; it stays gated here.
        'apps/web/lib/summary.ts',
      ],
      exclude: ['**/*.test.ts'],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
})
