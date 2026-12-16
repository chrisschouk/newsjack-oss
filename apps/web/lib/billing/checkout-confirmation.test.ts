import { describe, expect, it, vi } from 'vitest'
import type Stripe from 'stripe'
import { PRICE_IDS } from '@/lib/stripe'
import { confirmCheckout, loadCheckoutSession, priceLabel } from './checkout-confirmation'

function recurring(interval: 'month' | 'year', count = 1): Stripe.Price.Recurring {
  return { interval, interval_count: count } as Stripe.Price.Recurring
}

function price(overrides: Partial<Stripe.Price> = {}): Stripe.Price {
  return {
    id: PRICE_IDS.creator,
    unit_amount: 900,
    currency: 'gbp',
    recurring: recurring('month'),
    ...overrides,
  } as Stripe.Price
}

function session(
  overrides: Partial<Stripe.Checkout.Session> = {},
  linePrice: Stripe.Price = price()
): Stripe.Checkout.Session {
  return {
    id: 'cs_live_1',
    status: 'complete',
    mode: 'subscription',
    payment_status: 'paid',
    metadata: { supabase_user_id: 'user-1', tier: 'creator' },
    customer_details: { email: 'buyer@example.com' },
    customer_email: null,
    line_items: { data: [{ price: linePrice }] },
    ...overrides,
  } as unknown as Stripe.Checkout.Session
}

describe('confirmCheckout', () => {
  it('confirms a paid NewsJack subscription with the plan, price and receipt email', () => {
    expect(confirmCheckout(session())).toEqual({
      kind: 'confirmed',
      tierName: 'Creator',
      priceLabel: '£9 a month',
      email: 'buyer@example.com',
    })
  })

  it('confirms a trial or fully discounted subscription with nothing charged', () => {
    const trial = session({ payment_status: 'no_payment_required' })
    expect(confirmCheckout(trial)).toMatchObject({ kind: 'confirmed', tierName: 'Creator' })
  })

  it('does not confirm an unpaid session', () => {
    expect(confirmCheckout(session({ payment_status: 'unpaid' }))).toEqual({
      kind: 'unconfirmed',
    })
  })

  it('does not confirm a session that is still open', () => {
    expect(confirmCheckout(session({ status: 'open' }))).toEqual({ kind: 'unconfirmed' })
  })

  it('does not confirm no_payment_required outside a subscription', () => {
    const oneOff = session({ mode: 'payment', payment_status: 'no_payment_required' })
    expect(confirmCheckout(oneOff)).toEqual({ kind: 'unconfirmed' })
  })

  it("fails closed on another product's price on the shared Stripe account", () => {
    const foreign = session({}, price({ id: 'price_spotcheck_pro' }))
    expect(confirmCheckout(foreign)).toEqual({ kind: 'unconfirmed' })
  })

  it('fails closed when the tier and the price disagree', () => {
    const mismatch = session({ metadata: { supabase_user_id: 'user-1', tier: 'agency' } })
    expect(confirmCheckout(mismatch)).toEqual({ kind: 'unconfirmed' })
  })

  it('fails closed on a tier NewsJack does not sell', () => {
    const unknown = session({ metadata: { tier: 'enterprise' } })
    expect(confirmCheckout(unknown)).toEqual({ kind: 'unconfirmed' })
  })

  it('fails closed when Stripe returned no line items', () => {
    expect(confirmCheckout(session({ line_items: undefined }))).toEqual({ kind: 'unconfirmed' })
  })

  it('fails closed when there was no session to read', () => {
    expect(confirmCheckout(null)).toEqual({ kind: 'unconfirmed' })
  })

  it('falls back to customer_email and tolerates no email at all', () => {
    const topLevel = session({ customer_details: null, customer_email: 'top@example.com' })
    expect(confirmCheckout(topLevel)).toMatchObject({ email: 'top@example.com' })
    const none = session({ customer_details: null, customer_email: null })
    expect(confirmCheckout(none)).toMatchObject({ kind: 'confirmed', email: null })
  })
})

describe('priceLabel', () => {
  it('reads the amount and interval as Stripe reports them', () => {
    expect(priceLabel(price({ unit_amount: 2900 }))).toBe('£29 a month')
    expect(priceLabel(price({ unit_amount: 499 }))).toBe('£4.99 a month')
    expect(priceLabel(price({ unit_amount: 9000, recurring: recurring('year') }))).toBe(
      '£90 a year'
    )
    expect(priceLabel(price({ recurring: recurring('month', 3) }))).toBe('£9 every 3 months')
    expect(priceLabel(price({ currency: 'usd' }))).toBe('US$9 a month')
  })

  it('has no label for a one-off or amountless price', () => {
    expect(priceLabel(price({ recurring: null }))).toBeNull()
    expect(priceLabel(price({ unit_amount: null }))).toBeNull()
  })
})

describe('loadCheckoutSession', () => {
  it('retrieves a checkout session by id', async () => {
    const retrieve = vi.fn().mockResolvedValue(session())
    await expect(loadCheckoutSession('cs_live_1', retrieve)).resolves.toMatchObject({
      id: 'cs_live_1',
    })
    expect(retrieve).toHaveBeenCalledWith('cs_live_1')
  })

  it('returns nothing on a Stripe error, which the page shows as unconfirmed', async () => {
    const retrieve = vi.fn().mockRejectedValue(new Error('No such checkout.session'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const loaded = await loadCheckoutSession('cs_live_missing', retrieve)
    expect(loaded).toBeNull()
    expect(confirmCheckout(loaded)).toEqual({ kind: 'unconfirmed' })
  })

  it('does not call Stripe for a missing or malformed id', async () => {
    const retrieve = vi.fn()
    await expect(loadCheckoutSession(undefined, retrieve)).resolves.toBeNull()
    await expect(loadCheckoutSession('{CHECKOUT_SESSION_ID}', retrieve)).resolves.toBeNull()
    expect(retrieve).not.toHaveBeenCalled()
  })
})
