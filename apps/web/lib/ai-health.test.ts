import { describe, it, expect } from 'vitest'
import {
  httpStatusFor,
  observedHealth,
  STALE_AFTER_MINUTES,
  summariseProbes,
  type StoredProbe,
} from './ai-health'
import type { ModelProbe } from './ai'

const PRIMARY = 'deepseek/deepseek-v4.1-flash'
const FALLBACK = '~z-ai/glm-flash-latest'

function probe(model: string, ok: boolean, reason?: ModelProbe['reason']): ModelProbe {
  return { model, ok, latencyMs: 120, ...(reason ? { reason } : {}) }
}

function stored(overrides: Partial<StoredProbe> = {}): StoredProbe {
  return {
    probedAt: '2026-09-01T12:00:00.000Z',
    status: 'ok',
    healthyCount: 2,
    totalCount: 2,
    models: [probe(PRIMARY, true), probe(FALLBACK, true)],
    ...overrides,
  }
}

describe('summariseProbes', () => {
  it('is ok when every model answers', () => {
    const v = summariseProbes([probe(PRIMARY, true), probe(FALLBACK, true)])
    expect(v).toMatchObject({ status: 'ok', healthyCount: 2, totalCount: 2, hasFallback: true })
  })

  it('is degraded when the primary serves but the safety net is dead', () => {
    // The exact state nobody noticed: working product, no fallback.
    const v = summariseProbes([probe(PRIMARY, true), probe(FALLBACK, false, 'credit')])
    expect(v).toMatchObject({ status: 'degraded', hasFallback: false })
  })

  it('is degraded when the primary is dead but a fallback answers', () => {
    const v = summariseProbes([probe(PRIMARY, false, 'rate_limit'), probe(FALLBACK, true)])
    expect(v).toMatchObject({ status: 'degraded', hasFallback: true })
  })

  it('is down when nothing answers', () => {
    const v = summariseProbes([probe(PRIMARY, false, 'credit'), probe(FALLBACK, false, 'credit')])
    expect(v).toMatchObject({ status: 'down', healthyCount: 0, hasFallback: false })
  })

  it('is down when there is nothing to probe', () => {
    expect(summariseProbes([])).toMatchObject({ status: 'down', totalCount: 0 })
  })

  it('never counts a single working model as having a fallback', () => {
    expect(summariseProbes([probe(PRIMARY, true)]).hasFallback).toBe(false)
  })
})

describe('observedHealth', () => {
  const now = new Date('2026-09-01T12:10:00.000Z')

  it('reports the last probe when it is recent', () => {
    const o = observedHealth(stored(), now)
    expect(o.status).toBe('ok')
    expect(o.hasFallback).toBe(true)
    expect(o.lastProbe?.ageMinutes).toBe(10)
    expect(o.reason).toBeUndefined()
  })

  it('says unknown when nothing has ever been probed', () => {
    const o = observedHealth(null, now)
    expect(o).toMatchObject({ status: 'unknown', hasFallback: false, reason: 'no_probe_yet' })
  })

  it('refuses to repeat a stale probe as fact', () => {
    const old = new Date(now.getTime() - (STALE_AFTER_MINUTES + 1) * 60_000).toISOString()
    const o = observedHealth(stored({ probedAt: old }), now)

    expect(o.status).toBe('unknown')
    expect(o.reason).toBe('probe_stale')
    expect(o.hasFallback).toBe(false)
    // The stale reading is still shown, just not treated as current.
    expect(o.lastProbe?.status).toBe('ok')
  })

  it('keeps a probe just inside the window', () => {
    const edge = new Date(now.getTime() - STALE_AFTER_MINUTES * 60_000).toISOString()
    expect(observedHealth(stored({ probedAt: edge }), now).status).toBe('ok')
  })

  it('does not leak the raw provider message to the public endpoint', () => {
    const o = observedHealth(
      stored({
        status: 'degraded',
        models: [
          probe(PRIMARY, true),
          { ...probe(FALLBACK, false, 'credit'), detail: 'key sk-or-v1-abc has no credit' },
        ],
      }),
      now
    )

    expect(JSON.stringify(o)).not.toContain('sk-or-v1-abc')
    expect(o.lastProbe?.models[1]).toEqual({ model: FALLBACK, ok: false, reason: 'credit' })
  })
})

describe('httpStatusFor', () => {
  it('503s when generation cannot serve', () => {
    expect(httpStatusFor('down')).toBe(503)
  })

  it('503s when we cannot see', () => {
    expect(httpStatusFor('unknown', 'probe_stale')).toBe(503)
  })

  it('200s a degraded but serving deployment', () => {
    // Flapping a monitor for a working product trains people to ignore it.
    expect(httpStatusFor('degraded')).toBe(200)
  })

  it('200s the half hour after a deploy, before the first probe', () => {
    expect(httpStatusFor('unknown', 'no_probe_yet')).toBe(200)
  })

  it('200s a healthy deployment', () => {
    expect(httpStatusFor('ok')).toBe(200)
  })
})
