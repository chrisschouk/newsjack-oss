import { describe, it, expect } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
  it('keeps an in-app path with its query string', () => {
    const deepLink = '/dashboard/content/generate?title=Spotify+payouts&url=https%3A%2F%2Fex.com'
    expect(safeRedirect(deepLink)).toBe(deepLink)
  })

  it('falls back to the dashboard when nothing is supplied', () => {
    expect(safeRedirect(null)).toBe('/dashboard')
    expect(safeRedirect(undefined)).toBe('/dashboard')
    expect(safeRedirect('')).toBe('/dashboard')
  })

  it('rejects anything that would leave the site', () => {
    expect(safeRedirect('https://evil.example/steal')).toBe('/dashboard')
    expect(safeRedirect('//evil.example')).toBe('/dashboard')
    expect(safeRedirect('/\\evil.example')).toBe('/dashboard')
    expect(safeRedirect('javascript:alert(1)')).toBe('/dashboard')
    expect(safeRedirect('dashboard')).toBe('/dashboard')
  })

  it('rejects control characters used to smuggle a host', () => {
    const tab = String.fromCharCode(0x09)
    const newline = String.fromCharCode(0x0a)
    expect(safeRedirect(`/${tab}/evil.example`)).toBe('/dashboard')
    expect(safeRedirect(`/dashboard${newline}`)).toBe('/dashboard')
  })
})
