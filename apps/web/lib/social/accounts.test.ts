/**
 * The safe view of a connection, and specifically when it says "reconnect".
 *
 * `needsReconnect` used to mean `invalid_at !== null`, and invalid_at is only
 * written once a publish attempt has already failed. So the single moment a
 * user could learn their LinkedIn connection was dead was the moment they
 * pressed Publish — after the draft had been generated, and on the free tier
 * after a generation had cost them the whole day.
 */

import { describe, it, expect } from 'vitest'
import { toConnectedAccount, type AccountHealthFields } from './accounts'

const NOW = new Date('2026-09-01T12:00:00.000Z')
const inDays = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString()

function account(overrides: Partial<AccountHealthFields> = {}): AccountHealthFields {
  return {
    provider: 'linkedin',
    display_name: 'A Person',
    created_at: '2026-07-01T00:00:00.000Z',
    invalid_at: null,
    expires_at: inDays(30),
    has_refresh_token: true,
    ...overrides,
  }
}

describe('toConnectedAccount', () => {
  it('is healthy when the token is live', () => {
    const a = toConnectedAccount(account(), NOW)
    expect(a.needsReconnect).toBe(false)
    expect(a.reconnectReason).toBe(null)
  })

  it('says reconnect once a publish has already failed', () => {
    const a = toConnectedAccount(account({ invalid_at: '2026-08-30T00:00:00.000Z' }), NOW)
    expect(a.needsReconnect).toBe(true)
    expect(a.reconnectReason).toBe('failed')
  })

  it('says reconnect for an expired token with no refresh token, before anyone publishes', () => {
    // The case the old version could not see at all.
    const a = toConnectedAccount(
      account({ expires_at: inDays(-1), has_refresh_token: false }),
      NOW
    )
    expect(a.needsReconnect).toBe(true)
    expect(a.reconnectReason).toBe('expired')
  })

  it('stays quiet when a refresh token can renew it', () => {
    // getAccountForPublish renews on read, so this is not the user's problem.
    const a = toConnectedAccount(account({ expires_at: inDays(-1), has_refresh_token: true }), NOW)
    expect(a.needsReconnect).toBe(false)
  })

  it('stays quiet when there is no expiry recorded', () => {
    const a = toConnectedAccount(account({ expires_at: null, has_refresh_token: false }), NOW)
    expect(a.needsReconnect).toBe(false)
  })

  it('prefers the failure reason when a connection is both dead and expired', () => {
    const a = toConnectedAccount(
      account({ invalid_at: '2026-08-30T00:00:00.000Z', expires_at: inDays(-1), has_refresh_token: false }),
      NOW
    )
    expect(a.reconnectReason).toBe('failed')
  })

  it('never returns a token or a ciphertext field', () => {
    const a = toConnectedAccount(account(), NOW)
    expect(Object.keys(a).sort()).toEqual([
      'connectedAt',
      'displayName',
      'needsReconnect',
      'provider',
      'reconnectReason',
    ])
  })
})
