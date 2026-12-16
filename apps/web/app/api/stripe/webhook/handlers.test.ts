import { describe, it, expect } from 'vitest'
import type Stripe from 'stripe'
import {
  billingServiceWrites,
  planWebhookEffect,
  tierDisplayName,
  tierPrice,
  withoutStateWrites,
  TIER_PRICES,
  type CheckoutFulfilment,
} from './handlers'

/** Build a minimal Stripe.Event of a given type around a data object. */
function event(type: string, object: unknown): Stripe.Event {
  return { id: 'evt_1', type, data: { object } } as unknown as Stripe.Event
}

const NOW = new Date('2026-07-21T12:00:00.000Z')

describe('tierDisplayName', () => {
  it('capitalises the tier', () => {
    expect(tierDisplayName('creator')).toBe('Creator')
    expect(tierDisplayName('pro')).toBe('Pro')
  })
  it('returns empty string for empty input', () => {
    expect(tierDisplayName('')).toBe('')
  })
})

describe('tierPrice', () => {
  it('returns the configured price per tier', () => {
    expect(tierPrice('creator')).toBe(9)
    expect(tierPrice('pro')).toBe(29)
    expect(tierPrice('agency')).toBe(79)
  })
  it('returns 0 for an unknown tier', () => {
    expect(tierPrice('mystery')).toBe(0)
  })
  it('matches the TIER_PRICES table', () => {
    expect(Object.keys(TIER_PRICES).sort()).toEqual(['agency', 'creator', 'pro'])
  })
})

describe('planWebhookEffect — checkout.session.completed', () => {
  it('patches the user and schedules the upgrade email', () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', {
        id: 'cs_1',
        metadata: { supabase_user_id: 'user-1', tier: 'pro' },
        subscription: 'sub_123',
        customer_email: 'a@b.com',
      }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'fulfil-checkout',
      fulfilment: {
        sessionId: 'cs_1',
        userId: 'user-1',
        tier: 'pro',
        billing: 'monthly',
        patch: {
          tier: 'pro',
          status: 'active',
          stripe_subscription_id: 'sub_123',
          current_period_start: NOW.toISOString(),
        },
        email: 'a@b.com',
      },
    })
  })

  it('saves the Stripe customer id from checkout so later events can find the row', () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', {
        metadata: { supabase_user_id: 'user-1', tier: 'creator' },
        subscription: 'sub_123',
        customer: 'cus_123',
        customer_details: { email: 'a@b.com' },
      }),
      NOW
    )
    expect(plan.kind === 'fulfil-checkout' && plan.fulfilment.patch.stripe_customer_id).toBe(
      'cus_123'
    )
  })

  it('carries an annual checkout through to the fulfilment', () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', {
        metadata: { supabase_user_id: 'user-1', tier: 'creator', billing: 'annual' },
        subscription: 'sub_9',
      }),
      NOW
    )
    expect(plan.kind === 'fulfil-checkout' && plan.fulfilment.billing).toBe('annual')
  })

  it('reads the email from customer_details when a Customer is attached', () => {
    // The checkout route always attaches `customer`, and Stripe then leaves
    // top-level `customer_email` null and fills `customer_details.email`.
    // Reading only `customer_email` meant no payer ever got an upgrade email.
    const plan = planWebhookEffect(
      event('checkout.session.completed', {
        metadata: { supabase_user_id: 'user-1', tier: 'pro' },
        subscription: 'sub_123',
        customer: 'cus_123',
        customer_email: null,
        customer_details: { email: 'real@payer.com' },
      }),
      NOW
    )
    expect(plan.kind === 'fulfil-checkout' && plan.fulfilment.email).toBe('real@payer.com')
  })

  it("defaults the tier to 'creator' when metadata omits it", () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', {
        metadata: { supabase_user_id: 'user-1' },
        subscription: 'sub_123',
      }),
      NOW
    )
    if (plan.kind !== 'fulfil-checkout')
      throw new Error(`expected fulfil-checkout, got ${plan.kind}`)
    expect(plan.fulfilment.tier).toBe('creator')
    expect(plan.fulfilment.patch.tier).toBe('creator')
    expect(plan.fulfilment.email).toBeNull()
  })

  it('is a noop when the user id is missing', () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', { metadata: {}, subscription: 'sub_1' }),
      NOW
    )
    expect(plan.kind).toBe('noop')
  })

  it('is a noop when there is no subscription on the session', () => {
    const plan = planWebhookEffect(
      event('checkout.session.completed', { metadata: { supabase_user_id: 'u' } }),
      NOW
    )
    expect(plan.kind).toBe('noop')
  })
})

describe('planWebhookEffect — subscription lifecycle', () => {
  it('maps customer.subscription.updated to a customer-scoped patch with period timestamps', () => {
    const start = 1_700_000_000
    const end = 1_702_592_000
    const plan = planWebhookEffect(
      event('customer.subscription.updated', {
        customer: 'cus_9',
        status: 'active',
        current_period_start: start,
        current_period_end: end,
      }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-customer',
      customerId: 'cus_9',
      patch: {
        status: 'active',
        current_period_start: new Date(start * 1000).toISOString(),
        current_period_end: new Date(end * 1000).toISOString(),
      },
    })
  })

  // The live endpoint is on 2025-06-30.basil, which moved the period onto the
  // subscription items. Reading only the top level threw RangeError on 23 Sep 2026.
  it('reads the period from the item on a basil-shaped subscription', () => {
    const start = 1_700_000_000
    const end = 1_702_592_000
    const plan = planWebhookEffect(
      event('customer.subscription.updated', {
        customer: 'cus_basil',
        status: 'active',
        items: { data: [{ current_period_start: start, current_period_end: end }] },
      }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-customer',
      customerId: 'cus_basil',
      patch: {
        status: 'active',
        current_period_start: new Date(start * 1000).toISOString(),
        current_period_end: new Date(end * 1000).toISOString(),
      },
    })
  })

  it('omits the period rather than throwing when neither shape carries it', () => {
    const plan = planWebhookEffect(
      event('customer.subscription.updated', { customer: 'cus_x', status: 'active' }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-customer',
      customerId: 'cus_x',
      patch: { status: 'active' },
    })
  })

  it('passes through a non-active status verbatim on update', () => {
    const plan = planWebhookEffect(
      event('customer.subscription.updated', {
        customer: 'cus_9',
        status: 'past_due',
        current_period_start: 1,
        current_period_end: 2,
      }),
      NOW
    )
    if (plan.kind !== 'update-by-customer') throw new Error('unreachable')
    expect(plan.patch.status).toBe('past_due')
  })

  it('targets the user from subscription metadata on cancellation', () => {
    const plan = planWebhookEffect(
      event('customer.subscription.deleted', {
        customer: 'cus_9',
        metadata: { supabase_user_id: 'user-9', tier: 'creator' },
      }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-user',
      userId: 'user-9',
      patch: { tier: 'free', status: 'cancelled', stripe_subscription_id: null },
    })
  })

  it('targets the user from subscription metadata on update', () => {
    const plan = planWebhookEffect(
      event('customer.subscription.updated', {
        customer: 'cus_9',
        status: 'past_due',
        metadata: { supabase_user_id: 'user-9' },
      }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-user',
      userId: 'user-9',
      patch: { status: 'past_due' },
    })
  })

  it('resets to the free tier on customer.subscription.deleted', () => {
    const plan = planWebhookEffect(
      event('customer.subscription.deleted', { customer: 'cus_9' }),
      NOW
    )
    expect(plan).toEqual({
      kind: 'update-by-customer',
      customerId: 'cus_9',
      patch: { tier: 'free', status: 'cancelled', stripe_subscription_id: null },
    })
  })

  it('marks the subscription past_due on invoice.payment_failed', () => {
    const plan = planWebhookEffect(event('invoice.payment_failed', { customer: 'cus_9' }), NOW)
    expect(plan).toEqual({
      kind: 'update-by-customer',
      customerId: 'cus_9',
      patch: { status: 'past_due' },
    })
  })
})

describe('planWebhookEffect — unhandled events', () => {
  it('is a noop for an event type we do not act on', () => {
    expect(planWebhookEffect(event('customer.created', {}), NOW).kind).toBe('noop')
  })
})

describe('withoutStateWrites', () => {
  const fulfilment: CheckoutFulfilment = {
    sessionId: 'cs_1',
    userId: 'user-1',
    tier: 'pro',
    billing: 'monthly',
    patch: { tier: 'pro', status: 'active' },
    email: 'a@b.com',
  }

  it('keeps the welcome of a checkout and drops its write', () => {
    expect(withoutStateWrites({ kind: 'fulfil-checkout', fulfilment })).toEqual({
      kind: 'welcome-checkout',
      fulfilment,
    })
  })

  it('drops every subscription update', () => {
    expect(
      withoutStateWrites({ kind: 'update-by-user', userId: 'user-1', patch: { tier: 'free' } })
    ).toEqual({ kind: 'noop' })
    expect(
      withoutStateWrites({
        kind: 'update-by-customer',
        customerId: 'cus_1',
        patch: { status: 'past_due' },
      })
    ).toEqual({ kind: 'noop' })
  })

  it('leaves a noop alone', () => {
    expect(withoutStateWrites({ kind: 'noop' })).toEqual({ kind: 'noop' })
  })
})

describe('billingServiceWrites', () => {
  it('is on only for exactly "1"', () => {
    expect(billingServiceWrites({ BILLING_SERVICE_WRITES: '1' })).toBe(true)
    expect(billingServiceWrites({})).toBe(false)
    expect(billingServiceWrites({ BILLING_SERVICE_WRITES: 'true' })).toBe(false)
    expect(billingServiceWrites({ BILLING_SERVICE_WRITES: '' })).toBe(false)
  })
})
