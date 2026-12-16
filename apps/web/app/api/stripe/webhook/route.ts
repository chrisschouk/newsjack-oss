import { NextRequest, NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import type Stripe from 'stripe'
import {
  billingServiceWrites,
  planWebhookEffect,
  withoutStateWrites,
  type WebhookPlan,
} from './handlers'
import { flushServer } from '@/lib/analytics-server'
import {
  applyPatch,
  fulfilCheckoutFromWebhook,
  getSupabaseAdmin,
  welcomeFromWebhook,
  type AdminSupabase,
} from '@/lib/billing/checkout-fulfilment'

async function findUserByCustomer(
  supabase: AdminSupabase,
  customerId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle()
  if (error) throw error
  return data?.user_id ?? null
}

async function applyCustomerPlan(
  supabase: AdminSupabase,
  plan: Extract<WebhookPlan, { kind: 'update-by-customer' }>,
  eventType: string
) {
  const userId = await findUserByCustomer(supabase, plan.customerId)
  if (!userId) {
    console.warn('[stripe-webhook] no subscription row for customer', plan.customerId, eventType)
    return
  }
  await applyPatch(supabase, userId, plan.patch)
}

async function applyWebhookPlan(
  supabase: AdminSupabase,
  plan: WebhookPlan,
  eventType: string
): Promise<void> {
  switch (plan.kind) {
    case 'fulfil-checkout':
      return fulfilCheckoutFromWebhook(supabase, plan.fulfilment, eventType)
    case 'welcome-checkout':
      return welcomeFromWebhook(supabase, plan.fulfilment, eventType)
    case 'update-by-user':
      return applyPatch(supabase, plan.userId, plan.patch)
    case 'update-by-customer':
      return applyCustomerPlan(supabase, plan, eventType)
    case 'noop':
      return
  }
}

function planFor(event: Stripe.Event): WebhookPlan {
  const plan = planWebhookEffect(event, new Date())
  return billingServiceWrites(process.env) ? withoutStateWrites(plan) : plan
}

async function claimEvent(supabase: AdminSupabase, event: Stripe.Event): Promise<boolean> {
  const { error } = await supabase
    .from('processed_webhook_events')
    .insert({ event_id: event.id, event_type: event.type })
  if (!error) return true
  if (error.code === '23505') return false
  throw error
}

async function releaseEventClaim(supabase: AdminSupabase, eventId: string): Promise<void> {
  const { error } = await supabase.from('processed_webhook_events').delete().eq('event_id', eventId)
  if (error) console.error(`Failed to release webhook claim ${eventId}:`, error)
}

function constructEvent(body: string, signature: string, secret: string): Stripe.Event {
  return stripe.webhooks.constructEvent(body, signature, secret)
}

export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!signature || !secret) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = constructEvent(await request.text(), signature, secret)
  } catch (error) {
    console.error('Webhook signature verification failed:', error)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  let supabase: AdminSupabase
  try {
    supabase = getSupabaseAdmin()
    if (!(await claimEvent(supabase, event))) {
      return NextResponse.json({ received: true, duplicate: true })
    }
  } catch (error) {
    console.error('Webhook claim failed:', error)
    return NextResponse.json({ error: 'Webhook handler unavailable' }, { status: 500 })
  }

  try {
    await applyWebhookPlan(supabase, planFor(event), event.type)
    await flushServer()
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook handler error:', error)
    await releaseEventClaim(supabase, event.id)
    await flushServer()
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 })
  }
}
