import { test, expect } from '@playwright/test'

/**
 * Smoke tests: does the app boot and does the core roast flow wire together?
 * These catch build/render/wiring breakage that the unit suite cannot — without
 * touching a real model, database or payment provider. The roast API is stubbed
 * at the network boundary in beforeEach so every test is hermetic.
 */

const MOCK_ROAST = {
  success: true,
  roast: {
    overall_score: 87,
    scores: {
      hook: { score: 9, comment: 'strong' },
      brevity: { score: 8, comment: 'tight' },
      platform_fit: { score: 8, comment: 'fits' },
      voice: { score: 9, comment: 'distinct' },
      trend_timeliness: { score: 8, comment: 'timely' },
    },
    timeliness: { status: 'fresh', matched_story: null, peaking_story: null, comment: 'runway' },
    verdict: 'Sharp and timely, ship it.',
    rewrite: 'A sharper version…',
  },
  rewriteTruncated: true,
  shareId: 'test-share-id',
  watermark: 'Scored by newsjack.cc/roast',
}

// The route streams newline-delimited progress events ending in one `result`
// event — see RoastStreamEvent in app/api/roast/public/route.ts. The stub
// mirrors that shape (stage, stage, result) rather than a single JSON body,
// since that is the real contract the page now reads.
const MOCK_ROAST_STREAM = [
  { type: 'stage', stage: 'news' },
  { type: 'stage', stage: 'writing' },
  { type: 'result', ...MOCK_ROAST },
]
  .map((event) => `${JSON.stringify(event)}\n`)
  .join('')

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/roast\/public/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: MOCK_ROAST_STREAM,
    })
  })
})

test('homepage renders the roast entry point', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByPlaceholder('Paste your draft tweet or LinkedIn post...')).toBeVisible()
  await expect(page.getByRole('button', { name: /roast my post/i })).toBeVisible()
})

test('homepage roast button routes through to the roast page', async ({ page }) => {
  await page.goto('/')

  await page
    .getByPlaceholder('Paste your draft tweet or LinkedIn post...')
    .fill('A draft worth roasting')
  await page.getByRole('button', { name: /roast my post/i }).click()

  await expect(page).toHaveURL(/\/roast\?/)
})

test('the roast page renders the score and verdict from a mocked roast API', async ({ page }) => {
  await page.goto('/roast?post=' + encodeURIComponent('A draft worth roasting') + '&auto=true')

  // The mocked verdict and headline score should render, proving the submit ->
  // parse -> render path is wired end to end.
  await expect(page.getByText('Sharp and timely, ship it.')).toBeVisible()
  await expect(page.getByText('87', { exact: false })).toBeVisible()
  await expect(page.getByText('/100')).toBeVisible()
})
