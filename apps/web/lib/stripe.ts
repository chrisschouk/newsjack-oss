import Stripe from 'stripe'
import type { PriceIds } from '@/lib/billing/plans'

// Lazy initialization to avoid build-time errors
let stripeInstance: Stripe | null = null

export function getStripe(): Stripe {
  if (!stripeInstance) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error('Missing STRIPE_SECRET_KEY environment variable')
    }
    // Guard: fail loudly in production if a test-mode key is detected.
    // A sk_test_ key means every checkout session is sandboxed — no real card
    // can be charged and no real subscription is created.
    // Replace STRIPE_SECRET_KEY (and STRIPE_PRICE_* IDs) in Vercel production
    // with live-mode values, recreate the webhook in live mode, then redeploy.
    // See: https://linear.app/totalaudiopromo/issue/TOT-145
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.STRIPE_SECRET_KEY.startsWith('sk_test_')
    ) {
      throw new Error(
        '[STRIPE GUARD] Production is running with a Stripe TEST secret key (sk_test_). ' +
          'No real payment can complete. ' +
          'Replace STRIPE_SECRET_KEY in Vercel production with a live key (sk_live_…), ' +
          'update STRIPE_PRICE_* with live-mode price IDs, recreate the webhook, ' +
          'then redeploy. See TOT-145.'
      )
    }
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2025-02-24.acacia',
      typescript: true,
    })
  }
  return stripeInstance
}

// Backwards compatible export - use getStripe() for direct access
export const stripe = new Proxy({} as Stripe, {
  get(_, prop) {
    return getStripe()[prop as keyof Stripe]
  },
})

// Price IDs come from the environment only. Unset means that plan is not on
// sale: checkout refuses it (lib/billing/plans.ts priceIdFor). A self-hosted
// instance leaves all of them unset.
export const PRICE_IDS = {
  creator: process.env.STRIPE_PRICE_CREATOR || '',
  pro: process.env.STRIPE_PRICE_PRO || '',
  agency: process.env.STRIPE_PRICE_AGENCY || '',
}

// Annual prices (Creator £90, Pro £290 a year). Unset means not on sale yet:
// the annual switch stays hidden and checkout refuses an annual request.
// Create them with scripts/stripe-newsjack-setup.mjs, then set these in Vercel.
export const ANNUAL_PRICE_IDS: Partial<Record<'creator' | 'pro', string>> = {
  creator: process.env.STRIPE_PRICE_CREATOR_ANNUAL || undefined,
  pro: process.env.STRIPE_PRICE_PRO_ANNUAL || undefined,
}

/** Every NewsJack price, by plan and cycle (lib/billing/plans.ts). */
export const NEWSJACK_PRICES: PriceIds = { monthly: PRICE_IDS, annual: ANNUAL_PRICE_IDS }

// Tier to price mapping. Annual prices appear as `<tier>_annual` once set.
export const TIER_PRICES: Record<string, string> = {
  creator: PRICE_IDS.creator,
  pro: PRICE_IDS.pro,
  agency: PRICE_IDS.agency,
  ...(ANNUAL_PRICE_IDS.creator ? { creator_annual: ANNUAL_PRICE_IDS.creator } : {}),
  ...(ANNUAL_PRICE_IDS.pro ? { pro_annual: ANNUAL_PRICE_IDS.pro } : {}),
}
