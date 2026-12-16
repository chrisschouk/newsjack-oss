import { beforeEach, describe, expect, it, vi } from 'vitest'
import type Stripe from 'stripe'

const mocks = vi.hoisted(() => ({
  sendUpgradeEmail: vi.fn(),
  trackServer: vi.fn(),
}))

vi.mock('./upgrade-email', () => ({ sendUpgradeEmail: mocks.sendUpgradeEmail }))
vi.mock('@/lib/analytics-server', () => ({ trackServer: mocks.trackServer }))

import { planCheckoutFulfilment } from '@/app/api/stripe/webhook/handlers'
import {
  PAGE_FULFILMENT_WINDOW_MS,
  fulfilCheckoutFromPage,
  fulfilCheckoutFromWebhook,
  welcomeFromWebhook,
  type AdminSupabase,
} from './checkout-fulfilment'

const PAID_AT = new Date('2026-09-23T10:00:00Z')
const SOON = new Date(PAID_AT.getTime() + 60_000)

function session(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: 'cs_live_1',
    created: PAID_AT.getTime() / 1000,
    metadata: { supabase_user_id: 'user-1', tier: 'creator' },
    subscription: 'sub_1',
    customer: 'cus_1',
    customer_details: { email: 'buyer@example.com' },
    ...overrides,
  } as Stripe.Checkout.Session
}

/**
 * Enough of Supabase to hold the two rows that matter: the unique claim
 * column, which returns Postgres' 23505 on a repeat insert like the real
 * table, and the subscription writes.
 */
function fakeDatabase(options: { failWrites?: number; claimError?: string } = {}) {
  const claims = new Set<string>()
  const writes: Array<{ userId: string; patch: unknown }> = []
  let failuresLeft = options.failWrites ?? 0

  const claimsTable = {
    insert: async ({ event_id }: { event_id: string }) => {
      if (options.claimError) return { error: { code: 'XX000', message: options.claimError } }
      if (claims.has(event_id)) return { error: { code: '23505', message: 'duplicate' } }
      claims.add(event_id)
      return { error: null }
    },
    delete: () => ({
      eq: async (_column: string, eventId: string) => {
        claims.delete(eventId)
        return { error: null }
      },
    }),
  }
  const subscriptions = {
    update: (patch: unknown) => ({
      eq: async (_column: string, userId: string) => {
        if (failuresLeft > 0) {
          failuresLeft -= 1
          return { error: { message: 'write failed' } }
        }
        writes.push({ userId, patch })
        return { error: null }
      },
    }),
  }
  const client = {
    from: (table: string) => (table === 'subscriptions' ? subscriptions : claimsTable),
  } as unknown as AdminSupabase
  return { client, claims, writes }
}

function webhookFulfilment(paid = session()) {
  const fulfilment = planCheckoutFulfilment(paid, SOON)
  if (!fulfilment) throw new Error('fixture session should plan a fulfilment')
  return fulfilment
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.sendUpgradeEmail.mockResolvedValue(undefined)
  mocks.trackServer.mockResolvedValue(undefined)
})

describe('with the billing service writing (BILLING_SERVICE_WRITES=1)', () => {
  it('webhook welcome writes nothing and welcomes once', async () => {
    const db = fakeDatabase()
    await welcomeFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')
    await welcomeFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')

    expect(db.writes).toHaveLength(0)
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
  })

  it('page then webhook welcome: the page keeps its verified write, the buyer is welcomed once', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    await welcomeFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')

    expect(db.writes).toHaveLength(1)
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
  })
})

describe('checkout fulfilment is shared by the webhook and the confirmation page', () => {
  it('webhook then page: upgrades once, welcomes once', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')

    expect(db.writes).toHaveLength(1)
    expect(db.writes[0]).toMatchObject({ userId: 'user-1', patch: { tier: 'creator' } })
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledWith('buyer@example.com', 'creator', 'monthly')
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledWith('user-1', 'checkout_completed', {
      tier: 'creator',
      billing: 'monthly',
      event_type: 'checkout.session.completed',
    })
  })

  it('page then webhook: the page upgrades and welcomes, the webhook only re-writes the tier', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    await fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')

    expect(db.writes).toHaveLength(2)
    expect(db.writes.every((write) => (write.patch as { tier: string }).tier === 'creator')).toBe(
      true
    )
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer.mock.calls[0][2]).toEqual({
      tier: 'creator',
      billing: 'monthly',
      event_type: 'upgrade.confirmation_page',
    })
  })

  it('page twice: a reload writes nothing and sends nothing', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')

    expect(db.writes).toHaveLength(1)
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
  })

  it('webhook twice: a second delivery under a new event id welcomes nobody', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')
    await fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')

    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
  })

  it('keys the claim on the checkout session, apart from Stripe event ids', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    expect([...db.claims]).toEqual(['checkout_session:cs_live_1'])
  })

  it('skips the email but still tracks when Stripe has no email for the buyer', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(
      db.client,
      session({ customer_details: null, customer_email: null }),
      SOON,
      'active'
    )
    expect(mocks.sendUpgradeEmail).not.toHaveBeenCalled()
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
  })

  it('page: releases the claim when the write fails, so the webhook still welcomes', async () => {
    const db = fakeDatabase({ failWrites: 1 })
    await expect(
      fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    ).rejects.toMatchObject({
      message: 'write failed',
    })
    expect(db.claims.size).toBe(0)
    expect(mocks.sendUpgradeEmail).not.toHaveBeenCalled()

    await fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')
    expect(db.writes).toHaveLength(1)
    expect(mocks.sendUpgradeEmail).toHaveBeenCalledTimes(1)
  })

  it('webhook: a failed write throws before claiming, so Stripe retries the whole thing', async () => {
    const db = fakeDatabase({ failWrites: 1 })
    await expect(
      fulfilCheckoutFromWebhook(db.client, webhookFulfilment(), 'checkout.session.completed')
    ).rejects.toMatchObject({ message: 'write failed' })
    expect(db.claims.size).toBe(0)
  })

  it('surfaces a claim store outage instead of guessing', async () => {
    const db = fakeDatabase({ claimError: 'database down' })
    await expect(
      fulfilCheckoutFromPage(db.client, session(), SOON, 'active')
    ).rejects.toMatchObject({
      message: 'database down',
    })
    expect(db.writes).toHaveLength(0)
  })

  it.each(['canceled', 'past_due', 'incomplete_expired', null] as const)(
    'page: a subscription that is not live (%s) writes nothing, so a cancel is never undone',
    async (status) => {
      const db = fakeDatabase()
      await fulfilCheckoutFromPage(db.client, session(), SOON, status)

      expect(db.writes).toHaveLength(0)
      expect(db.claims.size).toBe(0)
      expect(mocks.sendUpgradeEmail).not.toHaveBeenCalled()
    }
  )

  it('page: an old confirmation link writes nothing', async () => {
    const db = fakeDatabase()
    const later = new Date(PAID_AT.getTime() + PAGE_FULFILMENT_WINDOW_MS + 1)
    await fulfilCheckoutFromPage(db.client, session(), later, 'active')

    expect(db.writes).toHaveLength(0)
    expect(db.claims.size).toBe(0)
    expect(mocks.sendUpgradeEmail).not.toHaveBeenCalled()
  })

  it('page: a session without a NewsJack user writes nothing', async () => {
    const db = fakeDatabase()
    await fulfilCheckoutFromPage(db.client, session({ metadata: {} }), SOON, 'active')
    expect(db.writes).toHaveLength(0)
    expect(db.claims.size).toBe(0)
  })
})
