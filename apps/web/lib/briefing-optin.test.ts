import { describe, expect, it } from 'vitest'
import { briefingSubscriptionRow, readBriefingStatus } from './briefing-optin'

const now = new Date('2026-11-06T09:00:00Z')

describe('briefingSubscriptionRow', () => {
  it('writes an opt-in row the send cron will honour', () => {
    expect(briefingSubscriptionRow({ id: 'u1', email: ' a@b.co ' }, true, now)).toEqual({
      user_id: 'u1',
      email: 'a@b.co',
      status: 'subscribed',
      source: 'optin',
      updated_at: now.toISOString(),
    })
  })

  it('records a change of mind as unsubscribed rather than deleting', () => {
    expect(briefingSubscriptionRow({ id: 'u1', email: 'a@b.co' }, false, now)?.status).toBe(
      'unsubscribed'
    )
  })

  it('refuses an account with no email address', () => {
    expect(briefingSubscriptionRow({ id: 'u1', email: null }, true, now)).toBeNull()
  })
})

describe('readBriefingStatus', () => {
  it('treats a missing row as not subscribed', () => {
    expect(readBriefingStatus(null)).toBe('unsubscribed')
    expect(readBriefingStatus({ status: 'subscribed' })).toBe('subscribed')
  })
})
