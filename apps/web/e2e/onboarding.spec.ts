import { test, expect, type Page } from '@playwright/test'

/**
 * The first-run flow, driven end to end.
 *
 * This exists because four merged PRs shipped unclicked: nothing in the build
 * environment can hold a Supabase session, so no dashboard screen could be
 * driven. `/welcome` was built to avoid that. It reads its state over HTTP
 * instead of server-side, so every round trip is a browser request and can be
 * stubbed here — which means the flow is proved on every PR rather than
 * whenever somebody signs in.
 *
 * Every route the page touches is stubbed. That is not only for hermeticism:
 * next.config.ts loads apps/web/.env.local and assigns process.env
 * unconditionally, overriding the dummy Supabase values playwright.config.ts
 * passes to its webServer. On a developer's machine an unstubbed server route
 * would therefore reach the *production* database. In CI there is no .env.local
 * and the dummies stand.
 */

const STORY = {
  id: 'story-1',
  title: 'Spotify raises the payout threshold to 1,000 streams',
  summary: 'Small labels do the maths.',
  url: 'https://example.com/story',
  source_name: 'Music Business Worldwide',
  relevance_score: 0.92,
}

/** The GET /api/onboarding payload, with the signals driving which step shows. */
function stateFor(step: 'industry' | 'focus' | 'stories' | 'first-jack') {
  const base = {
    signals: {
      onboardedAt: null,
      hasActiveIndustry: step !== 'industry',
      hasStories: step === 'first-jack',
      hasDraft: false,
    },
    industries: step === 'industry' ? [] : ['music'],
    focus: null,
    stories: step === 'first-jack' ? [STORY] : [],
    tier: 'free',
    industriesLimit: 1,
  }
  return { ...base, step }
}

/**
 * The stub is stateful on purpose. A fixed payload once hid a real bug: after
 * `complete`, a GET reports the run finished, and WelcomeFlow sends a finished
 * account to the dashboard — which blew past the last panel and its LinkedIn
 * offer. A stub that never changed could not see it.
 */
async function stubOnboarding(
  page: Page,
  step: Parameters<typeof stateFor>[0],
  /** Flip signals.hasStories on after this many GETs, to model a scan landing. */
  storiesAfterPolls = Infinity
) {
  let completed = false
  let gets = 0

  await page.route('**/api/onboarding', async (route) => {
    if (route.request().method() === 'GET') {
      gets += 1
      const base = stateFor(step)
      const landed = gets > storiesAfterPolls
      const state = {
        ...base,
        step: completed ? null : base.step,
        stories: landed ? [STORY] : base.stories,
        signals: {
          ...base.signals,
          hasStories: landed || base.signals.hasStories,
          onboardedAt: completed ? '2026-09-01T09:00:00Z' : null,
        },
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(state),
      })
      return
    }

    const body = route.request().postDataJSON?.() as { action?: string } | undefined
    if (body?.action === 'complete') completed = true
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true }),
    })
  })
}

test('step 1 states the free limit before the click, not after', async ({ page }) => {
  await stubOnboarding(page, 'industry')
  await page.goto('/welcome')

  await expect(page.getByRole('heading', { name: 'What do you want to jack?' })).toBeVisible()
  // The defect this flow exists to avoid repeating: the settings screen let you
  // click a second industry and silently did nothing.
  await expect(page.getByText('Free covers one industry.')).toBeVisible()

  // Continue is dead until something is picked, so step 1 cannot be skipped.
  const cont = page.getByRole('button', { name: 'Continue' })
  await expect(cont).toBeDisabled()

  await page.getByRole('button', { name: /Music & Entertainment/ }).click()
  await expect(cont).toBeEnabled()
})

test('picking a second industry on the free tier replaces the first', async ({ page }) => {
  await stubOnboarding(page, 'industry')
  await page.goto('/welcome')

  const music = page.getByRole('button', { name: /Music & Entertainment/ })
  const tech = page.getByRole('button', { name: /Tech & SaaS/ })

  await music.click()
  await expect(music).toHaveAttribute('aria-pressed', 'true')

  await tech.click()
  await expect(tech).toHaveAttribute('aria-pressed', 'true')
  await expect(music).toHaveAttribute('aria-pressed', 'false')
})

test("step 2 offers the industry's own example and can be skipped", async ({ page }) => {
  await stubOnboarding(page, 'focus')
  await page.goto('/welcome?step=focus')

  const focus = page.getByLabel('Your focus')
  await expect(focus).toHaveAttribute('placeholder', /UK indie, alternative and electronic/)
  await expect(page.getByRole('button', { name: 'Skip for now' })).toBeVisible()
})

test('step 3 names the real sources and sets expectations honestly', async ({ page }) => {
  await stubOnboarding(page, 'focus')
  // Hold the scan open so the working state is observable.
  await page.route('**/api/engine/scan', async (route) => {
    await new Promise((r) => setTimeout(r, 15_000))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ stories: 7 }),
    })
  })

  await page.goto('/welcome?step=stories')

  await expect(page.getByRole('heading', { name: 'Reading the last 48 hours' })).toBeVisible()
  // Real feed names from SOURCES, not invented ones, and no per-source ticks.
  await expect(page.getByText('Music Business Worldwide')).toBeVisible()
  await expect(page.getByText(/runs on its own every five minutes/)).toBeVisible()
})

test('it advances when stories land even though the scan never responds', async ({ page }) => {
  // The production defect this guards. Driving /welcome live, the scan wrote
  // fourteen stories and was then killed before responding: the POST logged
  // status 0 and the page span for ever. The step must watch for the rows, not
  // for the reply, so this scan request is never fulfilled at all.
  await stubOnboarding(page, 'focus', 1)
  await page.route('**/api/engine/scan', async () => {
    // deliberately never fulfilled
  })

  await page.goto('/welcome?step=stories')
  await expect(page.getByRole('heading', { name: 'Reading the last 48 hours' })).toBeVisible()

  await expect(page.getByRole('button', { name: 'Pick a story' })).toBeVisible({ timeout: 20_000 })
})

test('it keeps working rather than claiming an empty feed too early', async ({ page }) => {
  // No stories yet and no response. The reader should still be on the working
  // state, not told the feed is empty on the strength of one quiet moment.
  await stubOnboarding(page, 'focus')
  await page.route('**/api/engine/scan', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ stories: 0 }),
    })
  )

  await page.goto('/welcome?step=stories')
  await page.waitForTimeout(9000)

  await expect(page.getByRole('heading', { name: 'Reading the last 48 hours' })).toBeVisible()
  await expect(page.getByText('Nothing has landed yet')).toHaveCount(0)
})

test('step 4 warns that generating spends the free allowance, then shows the draft', async ({
  page,
}) => {
  await stubOnboarding(page, 'first-jack')
  await page.route('**/api/generate', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        content: 'The payout threshold moved to 1,000 streams.',
      }),
    })
  )

  await page.goto('/welcome?step=first-jack')

  await expect(page.getByText("This uses today's free generation.")).toBeVisible()
  await expect(page.getByText(STORY.title)).toBeVisible()

  await page.getByRole('button', { name: 'Write the post' }).click()

  await expect(page.getByText('The payout threshold moved to 1,000 streams.')).toBeVisible()
  // The product rule, on the screen: a cron has nobody to ask for approval.
  await expect(
    page.getByText('Nothing posts on its own. Publishing always takes a click from you.')
  ).toBeVisible()
})

test('a used-up daily allowance is explained, not a dead button', async ({ page }) => {
  await stubOnboarding(page, 'first-jack')
  await page.route('**/api/generate', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Daily Jack limit reached', limit: 1, used: 1 }),
    })
  )

  await page.goto('/welcome?step=first-jack')
  await page.getByRole('button', { name: 'Write the post' }).click()

  // Scoped: Next renders its own empty role="alert" route announcer.
  await expect(page.getByText("You have used today's generation")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Skip, take me to the dashboard' })).toBeVisible()
})

test('saving the draft completes the run and only then offers LinkedIn', async ({ page }) => {
  await stubOnboarding(page, 'first-jack')
  await page.route('**/api/generate', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, content: 'A draft.' }),
    })
  )

  await page.goto('/welcome?step=first-jack')

  // LinkedIn must not be on screen before the draft is saved: connecting
  // mid-flow lands on /dashboard/settings, which the callback hard-codes.
  await expect(page.getByRole('link', { name: 'Connect LinkedIn' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Write the post' }).click()
  await page.getByRole('button', { name: 'Save to my library' }).click()

  await expect(page.getByRole('heading', { name: 'Saved to your library.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Connect LinkedIn' })).toHaveAttribute(
    'href',
    '/api/social/linkedin/connect'
  )
})

test('a URL cannot jump past a step whose data is missing', async ({ page }) => {
  // Asking for the last step with no industry saved must land on the first.
  await stubOnboarding(page, 'industry')
  await page.goto('/welcome?step=first-jack')

  await expect(page.getByRole('heading', { name: 'What do you want to jack?' })).toBeVisible()
})

test('a signed-out visitor is sent to sign in', async ({ page }) => {
  await page.route('**/api/onboarding', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Unauthorised' }),
    })
  )

  await page.goto('/welcome')

  await expect(page).toHaveURL(/\/signin\?redirect=%2Fwelcome/)
})
