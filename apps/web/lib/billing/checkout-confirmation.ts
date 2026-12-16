import type Stripe from 'stripe'
import { NEWSJACK_PRICES } from '@/lib/stripe'
import { planForPrice } from '@/lib/billing/plans'
import { tierDisplayName } from '@/app/api/stripe/webhook/handlers'

export type CheckoutConfirmation =
  | { kind: 'confirmed'; tierName: string; priceLabel: string; email: string | null }
  | { kind: 'unconfirmed' }

const UNCONFIRMED: CheckoutConfirmation = { kind: 'unconfirmed' }

/**
 * A trial or a 100% promotion code completes a subscription checkout with
 * nothing charged, which Stripe reports as `no_payment_required`.
 */
function isSettled(session: Stripe.Checkout.Session): boolean {
  if (session.status !== 'complete') return false
  if (session.payment_status === 'paid') return true
  return session.mode === 'subscription' && session.payment_status === 'no_payment_required'
}

/**
 * The Stripe account is shared with other products, so a paid session only
 * counts here when its tier and its price are both NewsJack's.
 */
function newsjackPrice(session: Stripe.Checkout.Session) {
  const price = session.line_items?.data[0]?.price
  const plan = price ? planForPrice(NEWSJACK_PRICES, price.id) : null
  if (!price || !plan || plan.tier !== session.metadata?.tier) return null
  return { tier: plan.tier, price }
}

const INTERVAL_NAMES: Record<Stripe.Price.Recurring.Interval, string> = {
  day: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
}

export function priceLabel(price: Stripe.Price): string | null {
  if (price.unit_amount === null || !price.recurring) return null
  const amount = price.unit_amount / 100
  const money = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: price.currency.toUpperCase(),
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
  const { interval, interval_count: count } = price.recurring
  const unit = INTERVAL_NAMES[interval]
  return count === 1 ? `${money} a ${unit}` : `${money} every ${count} ${unit}s`
}

export function confirmCheckout(session: Stripe.Checkout.Session | null): CheckoutConfirmation {
  if (!session || !isSettled(session)) return UNCONFIRMED
  const match = newsjackPrice(session)
  const label = match && priceLabel(match.price)
  if (!match || !label) return UNCONFIRMED
  return {
    kind: 'confirmed',
    tierName: tierDisplayName(match.tier),
    priceLabel: label,
    email: session.customer_details?.email ?? session.customer_email ?? null,
  }
}

export async function loadCheckoutSession(
  sessionId: string | undefined,
  retrieve: (id: string) => Promise<Stripe.Checkout.Session>
): Promise<Stripe.Checkout.Session | null> {
  if (!sessionId?.startsWith('cs_')) return null
  try {
    return await retrieve(sessionId)
  } catch (error) {
    console.error('[upgrade-confirmed] could not retrieve checkout session', error)
    return null
  }
}
