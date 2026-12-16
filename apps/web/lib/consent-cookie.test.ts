import { describe, expect, it } from 'vitest'
import { CONSENT_MARKER_SCRIPT } from './consent-cookie'

function markerFor(cookie: string): string | null {
  const attributes: Record<string, string> = {}
  const document = {
    cookie,
    documentElement: { setAttribute: (k: string, v: string) => (attributes[k] = v) },
  }
  new Function('document', CONSENT_MARKER_SCRIPT)(document)
  return attributes['data-consent'] ?? null
}

describe('CONSENT_MARKER_SCRIPT', () => {
  it('marks a visitor who has made a current choice', () => {
    expect(markerFor('a=1; nj_consent=v1.rejected')).toBe('set')
    expect(markerFor('nj_consent=v1.accepted; b=2')).toBe('set')
  })

  it('leaves the banner for no choice or a choice against an older banner', () => {
    expect(markerFor('')).toBeNull()
    expect(markerFor('nj_consent=v0.accepted')).toBeNull()
    expect(markerFor('nj_consent=v1.maybe')).toBeNull()
  })
})
