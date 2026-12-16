/**
 * POST /api/onboarding `complete` starts a scan scoped to the account, after
 * the response, and only once the finish has actually been recorded.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

const harness = vi.hoisted(() => ({
  user: { id: 'user-new' } as { id: string } | null,
  marked: { success: true } as { success: true } | { error: string },
  deferred: [] as (() => unknown)[],
  scans: [] as { onlyUserId?: string }[],
  scanFails: false,
}))

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => harness.deferred.push(task),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: harness.user } }) },
  }),
}))

vi.mock('./state', () => ({
  readOnboardingState: vi.fn(),
  markOnboarded: async () => harness.marked,
}))

vi.mock('@/app/dashboard/settings/actions', () => ({
  saveIndustries: vi.fn(),
  saveIndustryFocus: vi.fn(),
  getSubscriptionLimit: vi.fn(),
}))

vi.mock('@/lib/engine/scan', () => ({
  runScan: async (options: { onlyUserId?: string }) => {
    harness.scans.push(options)
    if (harness.scanFails) throw new Error('feed down')
    return { stories: 3, industries: ['music'], message: 'Scan complete' }
  },
}))

import { POST } from './route'

function complete() {
  return POST(
    new Request('https://newsjack.cc/api/onboarding', {
      method: 'POST',
      body: JSON.stringify({ action: 'complete' }),
    })
  )
}

async function runDeferred() {
  for (const task of harness.deferred) await task()
}

describe('POST /api/onboarding complete', () => {
  beforeEach(() => {
    harness.user = { id: 'user-new' }
    harness.marked = { success: true }
    harness.deferred = []
    harness.scans = []
    harness.scanFails = false
  })

  it('responds before scanning, then scans only this account', async () => {
    const res = await complete()

    expect(res.status).toBe(200)
    expect(harness.scans).toEqual([])

    await runDeferred()
    expect(harness.scans).toEqual([{ onlyUserId: 'user-new' }])
  })

  it('does not scan when the finish could not be recorded', async () => {
    harness.marked = { error: 'Could not save your progress. Try again.' }

    const res = await complete()

    expect(res.status).toBe(400)
    expect(harness.deferred).toEqual([])
  })

  it('swallows a failed scan so it cannot surface after the response', async () => {
    harness.scanFails = true
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await complete()
    await expect(runDeferred()).resolves.toBeUndefined()

    expect(logged).toHaveBeenCalledWith('First-run scan error:', expect.any(Error))
    logged.mockRestore()
  })
})
