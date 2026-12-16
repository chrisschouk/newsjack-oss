/**
 * Pure decision logic for the Stripe webhook.
 *
 * The route (route.ts) owns all I/O — signature verification, the Supabase
 * writes, the Resend email. Everything here is a deterministic function of the
 * Stripe event, so it can be unit-tested without a live Stripe or database:
 * given an event, what subscription-row patch should be applied and to whom.
 */

import type Stripe from 'stripe'

/** Monthly price (GBP) per paid tier, used in the upgrade email. */
export const TIER_PRICES: Record<string, number> = { creator: 9, pro: 29, agency: 79 }

/** Human-friendly tier name: "creator" -> "Creator". */
export function tierDisplayName(tier: string): string {
  if (!tier) return ''
  return tier.charAt(0).toUpperCase() + tier.slice(1)
}

/** The GBP price for a tier, or 0 for an unknown tier. */
export function tierPrice(tier: string): number {
  return TIER_PRICES[tier] || 0
}

/** Fields written to the `subscriptions` row. */
export interface SubscriptionPatch {
  tier?: string
  status?: string
  stripe_subscription_id?: string | null
  stripe_customer_id?: string
  current_period_start?: string
  current_period_end?: string
}

/**
 * A paid checkout, planned once and applied by whichever of the webhook or the
 * confirmation page gets there first. `sessionId` is the key both claim.
 */
export interface CheckoutFulfilment {
  sessionId: string
  userId: string
  tier: string
  /** From the session metadata the checkout route writes. */
  billing: 'monthly' | 'annual'
  patch: SubscriptionPatch
  email: string | null
}

/**
 * What the route should do for an event:
 * - `fulfil-checkout`: upgrade the buyer and welcome them once.
 * - `welcome-checkout`: welcome the buyer once, writing no subscription state.
 * - `update-by-user`: patch the subscription for a known user id.
 * - `update-by-customer`: look the user up by Stripe customer id, then patch.
 * - `noop`: event we don't act on (or one missing the data we need).
 */
export type WebhookPlan =
  | { kind: 'fulfil-checkout'; fulfilment: CheckoutFulfilment }
  | { kind: 'welcome-checkout'; fulfilment: CheckoutFulfilment }
  | { kind: 'update-by-user'; userId: string; patch: SubscriptionPatch }
  | { kind: 'update-by-customer'; customerId: string; patch: SubscriptionPatch }
  | { kind: 'noop' }

/** The billing cycle the checkout route wrote into the session metadata. */
function sessionBilling(session: Stripe.Checkout.Session): CheckoutFulfilment['billing'] {
  return session.metadata?.billing === 'annual' ? 'annual' : 'monthly'
}

export function planCheckoutFulfilment(
  session: Stripe.Checkout.Session,
  now: Date
): CheckoutFulfilment | null {
  const userId = session.metadata?.supabase_user_id
  const tier = session.metadata?.tier || 'creator'
  if (!userId || !session.subscription) return null

  return {
    sessionId: session.id,
    userId,
    tier,
    billing: sessionBilling(session),
    patch: {
      tier,
      status: 'active',
      stripe_subscription_id: session.subscription as string,
      current_period_start: now.toISOString(),
      ...(typeof session.customer === 'string' ? { stripe_customer_id: session.customer } : {}),
    },
    email: session.customer_details?.email ?? session.customer_email ?? null,
  }
}

function checkoutPlan(event: Stripe.Event, now: Date): WebhookPlan {
  const fulfilment = planCheckoutFulfilment(event.data.object as Stripe.Checkout.Session, now)
  return fulfilment ? { kind: 'fulfil-checkout', fulfilment } : { kind: 'noop' }
}

type PeriodField = 'current_period_start' | 'current_period_end'

/**
 * Webhook payloads use the endpoint's 2025-06-30.basil version, which moved the
 * billing period onto the subscription items. Reading only the top level threw
 * RangeError on every subscription event (23 Sep 2026). Absent in both shapes,
 * the field is left out rather than written as garbage.
 */
function periodIso(subscription: Stripe.Subscription, field: PeriodField): string | undefined {
  const item = subscription.items?.data?.[0] as Partial<Record<PeriodField, number>> | undefined
  const seconds = (subscription as Partial<Record<PeriodField, number>>)[field] ?? item?.[field]
  return typeof seconds === 'number' ? new Date(seconds * 1000).toISOString() : undefined
}

/**
 * Checkout never managed to save stripe_customer_id (every row was null on
 * 23 Sep 2026), so a customer-id lookup matched nothing and cancellations,
 * renewals and failed payments were silently dropped. The subscription carries
 * the user id in its metadata from checkout, so prefer that.
 */
function subscriptionTarget(
  subscription: Stripe.Subscription,
  patch: SubscriptionPatch
): WebhookPlan {
  const userId = subscription.metadata?.supabase_user_id
  if (userId) return { kind: 'update-by-user', userId, patch }
  return { kind: 'update-by-customer', customerId: subscription.customer as string, patch }
}

function subscriptionUpdatedPlan(event: Stripe.Event): WebhookPlan {
  const subscription = event.data.object as Stripe.Subscription
  const start = periodIso(subscription, 'current_period_start')
  const end = periodIso(subscription, 'current_period_end')
  return subscriptionTarget(subscription, {
    status: subscription.status === 'active' ? 'active' : subscription.status,
    ...(start ? { current_period_start: start } : {}),
    ...(end ? { current_period_end: end } : {}),
  })
}

function subscriptionDeletedPlan(event: Stripe.Event): WebhookPlan {
  const subscription = event.data.object as Stripe.Subscription
  return subscriptionTarget(subscription, {
    tier: 'free',
    status: 'cancelled',
    stripe_subscription_id: null,
  })
}

function paymentFailedPlan(event: Stripe.Event): WebhookPlan {
  const invoice = event.data.object as Stripe.Invoice
  return {
    kind: 'update-by-customer',
    customerId: invoice.customer as string,
    patch: { status: 'past_due' },
  }
}

/**
 * Maps a verified Stripe event to the subscription change it implies. `now` is
 * injected so the checkout timestamp is deterministic and testable (the route
 * passes `new Date()`).
 */
export function planWebhookEffect(event: Stripe.Event, now: Date): WebhookPlan {
  switch (event.type) {
    case 'checkout.session.completed':
      return checkoutPlan(event, now)
    case 'customer.subscription.updated':
      return subscriptionUpdatedPlan(event)
    case 'customer.subscription.deleted':
      return subscriptionDeletedPlan(event)
    case 'invoice.payment_failed':
      return paymentFailedPlan(event)
    default:
      return { kind: 'noop' }
  }
}

/**
 * With BILLING_SERVICE_WRITES=1 the Total Audio billing service owns the
 * subscription row: it re-reads Stripe for every event and writes what Stripe
 * holds now. This webhook then keeps only what the billing service does not
 * do, the welcome email and the checkout_completed event, so a stale or
 * out-of-order payload can never overwrite the row.
 */
export function withoutStateWrites(plan: WebhookPlan): WebhookPlan {
  switch (plan.kind) {
    case 'fulfil-checkout':
      return { kind: 'welcome-checkout', fulfilment: plan.fulfilment }
    case 'welcome-checkout':
    case 'noop':
      return plan
    case 'update-by-user':
    case 'update-by-customer':
      return { kind: 'noop' }
  }
}

/** Off unless set to exactly "1", so a typo leaves the webhook writing as before. */
export function billingServiceWrites(env: Record<string, string | undefined>): boolean {
  return env.BILLING_SERVICE_WRITES === '1'
}
