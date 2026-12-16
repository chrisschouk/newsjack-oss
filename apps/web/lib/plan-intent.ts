/**
 * Carrying a plan choice from the pricing page through sign-up to Stripe.
 *
 * "Choose Creator" used to link to a bare `/signup`, which ends at the first-run
 * flow and then the dashboard. Nobody who picked a paid plan was ever shown the
 * checkout they asked for. The plan (and, for Creator and Pro, the billing
 * cycle) now rides on the sign-up link and the post-sign-in redirect, and the
 * billing page offers that plan's checkout as the first thing on screen.
 *
 * Agency is self-serve too since 7 November 2026; "Talk to us" stays beside it
 * as a secondary link.
 */

import { ANNUAL_GBP, parseCycle, type BillingCycle, type PaidTier } from '@/lib/billing/plans'

export const SELF_SERVE_PLANS = ['creator', 'pro', 'agency'] as const
export type SelfServePlan = (typeof SELF_SERVE_PLANS)[number] & PaidTier

export function parsePlan(value: string | null | undefined): SelfServePlan | null {
  const plan = value?.trim().toLowerCase()
  return (SELF_SERVE_PLANS as readonly string[]).includes(plan ?? '')
    ? (plan as SelfServePlan)
    : null
}

/** Annual is only offered where an annual price exists. */
export function cycleFor(plan: SelfServePlan, cycle: BillingCycle): BillingCycle {
  return cycle === 'annual' && ANNUAL_GBP[plan] ? 'annual' : 'monthly'
}

export function billingPath(plan: SelfServePlan, cycle: BillingCycle = 'monthly'): string {
  const billing = cycleFor(plan, cycle)
  return `/dashboard/billing?plan=${plan}${billing === 'annual' ? '&billing=annual' : ''}`
}

/** Where a pricing card's main button goes, by tier name as printed. */
export function planCtaHref(tierName: string, cycle: BillingCycle = 'monthly'): string {
  const plan = parsePlan(tierName)
  if (!plan) return '/signup'
  const billing = cycleFor(plan, cycle)
  const query = billing === 'annual' ? '&billing=annual' : ''
  return `/signup?plan=${plan}${query}&redirect=${encodeURIComponent(billingPath(plan, billing))}`
}

export function readPlanChoice(search: string): {
  plan: SelfServePlan | null
  cycle: BillingCycle
} {
  const params = new URLSearchParams(search)
  const plan = parsePlan(params.get('plan'))
  return { plan, cycle: plan ? cycleFor(plan, parseCycle(params.get('billing'))) : 'monthly' }
}
