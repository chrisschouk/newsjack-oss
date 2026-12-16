import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'
import type { Database } from '@/lib/database.types'
import { trackServer } from '@/lib/analytics-server'
import {
  planCheckoutFulfilment,
  type CheckoutFulfilment,
  type SubscriptionPatch,
} from '@/app/api/stripe/webhook/handlers'
import { sendUpgradeEmail } from './upgrade-email'

export type AdminSupabase = SupabaseClient<Database>

export function getSupabaseAdmin(): AdminSupabase {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Supabase service credentials are missing.')
  return createClient<Database>(url, key)
}

export async function applyPatch(
  supabase: AdminSupabase,
  userId: string,
  patch: SubscriptionPatch
): Promise<void> {
  const { error } = await supabase.from('subscriptions').update(patch).eq('user_id', userId)
  if (error) throw error
}

/**
 * The webhook and the confirmation page can both fulfil one checkout. Stripe
 * event ids cannot dedupe them, because the page has no event, so both claim
 * the checkout session id in the same unique column instead. The prefix keeps
 * these rows apart from real `evt_` ids.
 */
function fulfilmentKey(sessionId: string): string {
  return `checkout_session:${sessionId}`
}

async function claimFulfilment(supabase: AdminSupabase, sessionId: string): Promise<boolean> {
  const { error } = await supabase
    .from('processed_webhook_events')
    .insert({ event_id: fulfilmentKey(sessionId), event_type: 'checkout.fulfilment' })
  if (!error) return true
  if (error.code === '23505') return false
  throw error
}

async function releaseFulfilment(supabase: AdminSupabase, sessionId: string): Promise<void> {
  const { error } = await supabase
    .from('processed_webhook_events')
    .delete()
    .eq('event_id', fulfilmentKey(sessionId))
  if (error) console.error(`Failed to release checkout claim ${sessionId}:`, error)
}

async function welcome(fulfilment: CheckoutFulfilment, source: string): Promise<void> {
  if (fulfilment.email)
    await sendUpgradeEmail(fulfilment.email, fulfilment.tier, fulfilment.billing)
  await trackServer(fulfilment.userId, 'checkout_completed', {
    tier: fulfilment.tier,
    billing: fulfilment.billing,
    event_type: source,
  })
}

/**
 * Stripe's event is authoritative, so the webhook always writes the tier, even
 * when the page got there first. Only the welcome email and the analytics event
 * wait on the claim.
 */
export async function fulfilCheckoutFromWebhook(
  supabase: AdminSupabase,
  fulfilment: CheckoutFulfilment,
  eventType: string
): Promise<void> {
  await applyPatch(supabase, fulfilment.userId, fulfilment.patch)
  await welcomeFromWebhook(supabase, fulfilment, eventType)
}

/**
 * The billing service writes the row when BILLING_SERVICE_WRITES=1, so the
 * webhook only welcomes, still once per checkout session.
 */
export async function welcomeFromWebhook(
  supabase: AdminSupabase,
  fulfilment: CheckoutFulfilment,
  eventType: string
): Promise<void> {
  if (await claimFulfilment(supabase, fulfilment.sessionId)) await welcome(fulfilment, eventType)
}

/**
 * The page fallback exists for the minutes after payment when the webhook is
 * late. Past that window a revisited confirmation link must not write a tier,
 * or an old link could undo a cancellation once the claim row is cleaned up.
 */
export const PAGE_FULFILMENT_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * A paid session only proves the buyer paid once. Someone who cancels and then
 * reopens their confirmation link inside the window must not get the plan back,
 * so the page only writes while Stripe says the subscription is live now.
 */
function isLive(status: Stripe.Subscription.Status | null): boolean {
  return status === 'active' || status === 'trialing'
}

function isRecent(session: Stripe.Checkout.Session, now: Date): boolean {
  return now.getTime() - session.created * 1000 < PAGE_FULFILMENT_WINDOW_MS
}

/**
 * The page claims before writing, so a second visit, or a visit after the
 * webhook, writes nothing. The claim is released if the write fails, so the
 * webhook or a reload can still finish the job.
 */
export async function fulfilCheckoutFromPage(
  supabase: AdminSupabase,
  session: Stripe.Checkout.Session,
  now: Date,
  subscriptionStatus: Stripe.Subscription.Status | null
): Promise<void> {
  const fulfilment = planCheckoutFulfilment(session, now)
  if (!fulfilment || !isRecent(session, now) || !isLive(subscriptionStatus)) return
  if (!(await claimFulfilment(supabase, fulfilment.sessionId))) return
  try {
    await applyPatch(supabase, fulfilment.userId, fulfilment.patch)
  } catch (error) {
    await releaseFulfilment(supabase, fulfilment.sessionId)
    throw error
  }
  await welcome(fulfilment, 'upgrade.confirmation_page')
}
