import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

/**
 * The eval suite, kept out of `vitest.config.ts` on purpose.
 *
 * These make live model calls: they cost money, they need API keys, and a
 * stochastic model means an occasional legitimate failure. None of that belongs
 * on a PR gate. Run them by hand when you have changed a prompt:
 *
 *   pnpm eval:dials
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./apps/web', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.eval.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**'],
    // One live generation can take 30s on a slow provider, and the suite runs a
    // full grid of them before asserting anything.
    testTimeout: 300_000,
    hookTimeout: 600_000,
    // Sequential: the generations already hammer one rate-limited provider.
    fileParallelism: false,
  },
})
