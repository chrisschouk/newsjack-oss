import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type Stripe from 'stripe'
import { NEWSJACK_PRICES, stripe } from '@/lib/stripe'
import { annualOnSale, isPaidTier, parseCycle, priceIdFor } from '@/lib/billing/plans'
import { checkoutBranding, isBrandingRejection } from '@/lib/billing/checkout-branding'

/** Whether the annual switch should show. Public: it reveals no price IDs. */
export async function GET() {
  return NextResponse.json({ annual: annualOnSale(NEWSJACK_PRICES) })
}

/**
 * Creates the session with NewsJack's branding. If Stripe refuses the
 * branding block itself (an unsupported value, a missing file), the session is
 * created without it: a checkout in Total Audio Promo colours still takes the
 * payment, a failed one does not.
 */
async function createBrandedSession(params: Stripe.Checkout.SessionCreateParams) {
  const branded = {
    ...params,
    branding_settings: checkoutBranding(process.env),
  } as Stripe.Checkout.SessionCreateParams
  try {
    return await stripe.checkout.sessions.create(branded)
  } catch (error) {
    if (!isBrandingRejection(error)) throw error
    console.error('[checkout] Stripe refused branding_settings; creating without it', error)
    return stripe.checkout.sessions.create(params)
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const tier = body?.tier
    const billing = parseCycle(body?.billing)

    if (!isPaidTier(tier)) {
      return NextResponse.json({ error: 'Invalid tier' }, { status: 400 })
    }

    const priceId = priceIdFor(NEWSJACK_PRICES, tier, billing)
    if (!priceId) {
      return NextResponse.json(
        { error: 'Annual billing is not available for that plan yet. Choose monthly.' },
        { status: 400 }
      )
    }

    // Get or create Stripe customer
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single()

    let customerId = subscription?.stripe_customer_id

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          supabase_user_id: user.id,
        },
      })
      customerId = customer.id

      // Save customer ID
      await supabase
        .from('subscriptions')
        .update({ stripe_customer_id: customerId })
        .eq('user_id', user.id)
    }

    // Create checkout session
    const session = await createBrandedSession({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${request.nextUrl.origin}/upgrade/confirmed?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${request.nextUrl.origin}/dashboard/billing?upgrade=cancelled`,
      metadata: {
        supabase_user_id: user.id,
        tier: tier,
        billing,
      },
      subscription_data: {
        // No trial period. The free tier is the trial: one jack a day, no
        // card, no end date, so a paid plan bills from the first day. Homepage,
        // /pricing and billing all say so; keep them in step with this.
        metadata: {
          supabase_user_id: user.id,
          tier: tier,
          billing,
        },
      },
      allow_promotion_codes: true,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Checkout error:', error)
    return NextResponse.json({ error: 'Failed to create checkout session' }, { status: 500 })
  }
}
