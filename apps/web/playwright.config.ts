import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'

/**
 * End-to-end smoke tests. Kept separate from the vitest unit suite (which
 * excludes **\/e2e/**) and out of the default `pnpm test` — run with
 * `pnpm --filter @newsjack/web test:e2e`.
 *
 * The app boots with dummy public env vars: the smoke tests never reach a real
 * Supabase/Stripe/Anthropic, and the roast call is mocked at the network layer.
 */

const PORT = 3999
const BASE_URL = `http://localhost:${PORT}`

// Some sandboxes ship a prebuilt Chromium at a fixed path; pin to it when it is
// present. On CI runners the browser is provisioned by `playwright install`, so
// leave executablePath unset there and let Playwright resolve its own build.
const SANDBOX_CHROMIUM = '/opt/pw-browsers/chromium'
const CHROMIUM_PATH =
  process.env.PLAYWRIGHT_CHROMIUM_PATH ||
  (existsSync(SANDBOX_CHROMIUM) ? SANDBOX_CHROMIUM : undefined)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {},
      },
    },
  ],
  webServer: {
    command: 'next dev -p ' + PORT,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'https://dummy.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'dummy-anon-key',
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_dummy',
    },
  },
})
