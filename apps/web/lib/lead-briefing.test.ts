import { describe, expect, it } from 'vitest'
import {
  leadRecipients,
  leadUnsubscribeUrl,
  readLeadMetadata,
  subscribedMetadata,
  unsubscribedMetadata,
  verifyLeadUnsubscribe,
} from './lead-briefing'
import { unsubscribeToken, verifyUnsubscribeToken } from './email/builders'

const now = new Date('2026-11-07T08:00:00Z')

describe('lead unsubscribe links', () => {
  it('verify for the lead they were made for and no other', () => {
    const url = new URL(leadUnsubscribeUrl('abc-123'))
    expect(url.pathname).toBe('/api/email/unsubscribe')
    const token = url.searchParams.get('t') ?? ''
    expect(verifyLeadUnsubscribe('abc-123', token)).toBe(true)
    expect(verifyLeadUnsubscribe('abc-124', token)).toBe(false)
    expect(verifyLeadUnsubscribe('', token)).toBe(false)
  })

  it('cannot be replayed against an account with the same id', () => {
    expect(verifyUnsubscribeToken('abc-123', unsubscribeToken('lead:abc-123'))).toBe(false)
  })
})

describe('lead metadata', () => {
  it('defaults to music, the beat the public briefing covers', () => {
    expect(readLeadMetadata(null)).toMatchObject({ industry: 'music', unsubscribed_at: null })
    expect(readLeadMetadata({ industry: 'crypto' }).industry).toBe('music')
  })

  it('records an unsubscribe and clears it on a fresh sign-up', () => {
    const left = unsubscribedMetadata({ industry: 'music', surface: 'roast' }, now)
    expect(left).toMatchObject({ surface: 'roast', unsubscribed_at: now.toISOString() })
    const back = subscribedMetadata(left, { industry: 'music', surface: 'briefings' })
    expect(back).toMatchObject({ surface: 'briefings', unsubscribed_at: null })
  })
})

describe('leadRecipients', () => {
  const rows = [
    { id: '1', email: 'A@x.co', metadata: { industry: 'music' } },
    { id: '2', email: 'gone@x.co', metadata: { unsubscribed_at: now.toISOString() } },
    { id: '3', email: 'member@x.co', metadata: {} },
    { id: '4', email: 'a@x.co', metadata: {} },
  ]

  it('mails subscribed leads once each, as a teaser, with their own unsubscribe link', () => {
    const recipients = leadRecipients(rows, new Set(['member@x.co']))
    expect(recipients.map((r) => r.email)).toEqual(['a@x.co'])
    expect(recipients[0]).toMatchObject({ userId: 'lead:1', teaser: true, industries: ['music'] })
    expect(recipients[0].unsubscribeHref).toContain('lead=1')
  })
})

import { leadWelcomeText } from './lead-briefing'

describe('leadWelcomeText', () => {
  it('states the send time and carries a working unsubscribe link', () => {
    const text = leadWelcomeText('abc-123', '07:20')
    expect(text).toContain('07:20 UTC')
    expect(text).toContain(leadUnsubscribeUrl('abc-123'))
    expect(text).not.toMatch(/—/)
  })
})
