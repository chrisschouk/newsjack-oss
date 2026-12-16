import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const posthog = {
  __loaded: false,
  init: vi.fn(() => {
    posthog.__loaded = true
  }),
  capture: vi.fn(),
  identify: vi.fn(),
  reset: vi.fn(),
}
let importCount = 0

vi.mock('posthog-js', () => {
  importCount += 1
  return { default: posthog }
})

function setBrowser({
  consent,
  hostname = 'newsjack.cc',
}: {
  consent: boolean
  hostname?: string
}) {
  vi.stubGlobal('window', {
    location: { hostname, protocol: 'https:' },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
  vi.stubGlobal('document', { cookie: consent ? 'nj_consent=v1.accepted' : '' })
}

async function loadModule() {
  vi.resetModules()
  return import('./analytics')
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test')
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_ALLOW_NON_PROD', '')
  posthog.__loaded = false
  importCount = 0
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('analytics before consent', () => {
  it('neither downloads posthog-js nor keeps events', async () => {
    setBrowser({ consent: false })
    const analytics = await loadModule()

    analytics.track('roast_started')
    await expect(analytics.loadAnalytics()).resolves.toBeNull()

    expect(importCount).toBe(0)
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it('sends nothing from an event tracked before a later accept', async () => {
    setBrowser({ consent: false })
    const analytics = await loadModule()
    analytics.track('roast_started')

    document.cookie = 'nj_consent=v1.accepted'
    await analytics.loadAnalytics()

    expect(posthog.capture).not.toHaveBeenCalled()
  })
})

describe('analytics after consent', () => {
  it('queues events until posthog-js loads, then sends them in order', async () => {
    setBrowser({ consent: true })
    const analytics = await loadModule()

    analytics.trackPageview('https://newsjack.cc/')
    analytics.track('roast_started', { source: 'homepage' })
    analytics.identify('user-1')
    expect(posthog.capture).not.toHaveBeenCalled()

    await analytics.loadAnalytics()

    expect(posthog.init).toHaveBeenCalledTimes(1)
    expect(posthog.capture.mock.calls).toEqual([
      ['$pageview', { $current_url: 'https://newsjack.cc/' }],
      ['roast_started', { source: 'homepage' }],
    ])
    expect(posthog.identify).toHaveBeenCalledWith('user-1', undefined)
  })

  it('sends straight through once loaded and initialises only once', async () => {
    setBrowser({ consent: true })
    const analytics = await loadModule()

    await Promise.all([analytics.loadAnalytics(), analytics.loadAnalytics()])
    analytics.track('roast_completed')
    analytics.resetAnalytics()

    expect(posthog.init).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('roast_completed', undefined)
    expect(posthog.reset).toHaveBeenCalledTimes(1)
  })

  it('caps the queue so a page that never loads cannot grow it forever', async () => {
    setBrowser({ consent: true })
    const analytics = await loadModule()

    for (let i = 0; i < 80; i += 1) analytics.track('roast_started')
    await analytics.loadAnalytics()

    expect(posthog.capture).toHaveBeenCalledTimes(50)
  })

  it('stays off on preview and local hosts', async () => {
    setBrowser({ consent: true, hostname: 'newsjack-git-branch.vercel.app' })
    const analytics = await loadModule()

    analytics.track('roast_started')
    await analytics.loadAnalytics()

    expect(importCount).toBe(0)
    expect(posthog.capture).not.toHaveBeenCalled()
  })
})
