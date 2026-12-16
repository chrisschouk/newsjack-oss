/**
 * What each paid plan costs, monthly and annually, and which Stripe price
 * charges it. Pure, so the pricing page, billing page, checkout route,
 * confirmation page and upgrade email agree without each holding a copy.
 *
 * Annual prices (Creator £90, Pro £290 a year, approved by Chris on
 * 7 November 2026) are live only when their Stripe price IDs are configured:
 * STRIPE_PRICE_CREATOR_ANNUAL and STRIPE_PRICE_PRO_ANNUAL. Until then the
 * annual switch is hidden and checkout refuses an annual request, so nothing
 * offers a price Stripe cannot charge.
 */

export type PaidTier = 'creator' | 'pro' | 'agency'
export type BillingCycle = 'monthly' | 'annual'

export const MONTHLY_GBP: Record<PaidTier, number> = { creator: 9, pro: 29, agency: 79 }
export const ANNUAL_GBP: Partial<Record<PaidTier, number>> = { creator: 90, pro: 290 }

export interface PriceIds {
  monthly: Record<PaidTier, string>
  annual: Partial<Record<PaidTier, string>>
}

export function isPaidTier(value: unknown): value is PaidTier {
  return value === 'creator' || value === 'pro' || value === 'agency'
}

export function parseCycle(value: unknown): BillingCycle {
  return value === 'annual' ? 'annual' : 'monthly'
}

/** The Stripe price for a plan, or null when that cycle is not on sale. */
export function priceIdFor(ids: PriceIds, tier: PaidTier, cycle: BillingCycle): string | null {
  const id = cycle === 'annual' ? ids.annual[tier] : ids.monthly[tier]
  return id || null
}

/** True when both annual plans can be charged. */
export function annualOnSale(ids: PriceIds): boolean {
  return Boolean(ids.annual.creator && ids.annual.pro)
}

/** The tier and cycle a Stripe price belongs to, or null if it is not NewsJack's. */
export function planForPrice(
  ids: PriceIds,
  priceId: string
): { tier: PaidTier; cycle: BillingCycle } | null {
  for (const tier of ['creator', 'pro', 'agency'] as const) {
    if (ids.monthly[tier] === priceId) return { tier, cycle: 'monthly' }
    if (ids.annual[tier] && ids.annual[tier] === priceId) return { tier, cycle: 'annual' }
  }
  return null
}

/** "£9 a month" or "£90 a year". */
export function chargeLine(tier: PaidTier, cycle: BillingCycle): string {
  const annual = cycle === 'annual' ? ANNUAL_GBP[tier] : undefined
  return annual ? `£${annual} a year` : `£${MONTHLY_GBP[tier]} a month`
}

/** Months saved by paying annually, for the switch label. */
export function annualSaving(tier: PaidTier): number | null {
  const annual = ANNUAL_GBP[tier]
  if (!annual) return null
  return Math.round((MONTHLY_GBP[tier] * 12 - annual) / MONTHLY_GBP[tier])
}

/** The price as a pricing card prints it, for a tier name as printed. */
export function displayPrice(
  tierName: string,
  monthlyPrice: string,
  cycle: BillingCycle
): { amount: string; unit: string | null; note: string | null } {
  if (monthlyPrice === '0') return { amount: 'Free', unit: null, note: null }
  const tier = tierName.toLowerCase()
  const annual = cycle === 'annual' && isPaidTier(tier) ? ANNUAL_GBP[tier] : undefined
  if (annual && isPaidTier(tier)) {
    return { amount: `£${annual}`, unit: '/year', note: `${annualSaving(tier)} months free` }
  }
  return { amount: `£${monthlyPrice}`, unit: '/month', note: null }
}
