import { describe, expect, it } from 'vitest'
import {
  contactEmail,
  DEFAULT_CONTACT_EMAIL,
  DEFAULT_EMAIL_FROM,
  DEFAULT_SITE_URL,
  emailFrom,
  siteUrl,
} from './site'

describe('site settings', () => {
  it('fall back to the hosted newsjack.cc values when nothing is set', () => {
    expect(siteUrl({})).toBe(DEFAULT_SITE_URL)
    expect(emailFrom({})).toBe(DEFAULT_EMAIL_FROM)
    expect(contactEmail({})).toBe(DEFAULT_CONTACT_EMAIL)
  })

  it('use a self-hosted instance’s own address and sender', () => {
    const env = {
      NEXT_PUBLIC_SITE_URL: 'https://news.example.org/',
      EMAIL_FROM: 'Briefing <me@example.org>',
      CONTACT_EMAIL: 'me@example.org',
    }
    expect(siteUrl(env)).toBe('https://news.example.org')
    expect(emailFrom(env)).toBe('Briefing <me@example.org>')
    expect(contactEmail(env)).toBe('me@example.org')
  })

  it('treat blank values as unset', () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: '  ' })).toBe(DEFAULT_SITE_URL)
    expect(emailFrom({ EMAIL_FROM: '' })).toBe(DEFAULT_EMAIL_FROM)
  })
})
