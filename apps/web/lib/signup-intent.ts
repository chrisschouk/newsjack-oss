/**
 * What a visitor asked for on the way into sign-up, read from the sign-up URL.
 *
 * `/signup?intent=briefing&industry=music` comes from the roast page's "send me
 * tomorrow's briefing" offer; `/signup?plan=creator` from a pricing card; `src=`
 * from an answer-engine arrival. The heading, the redirect and the analytics
 * properties all follow from it, so the page says what the visitor clicked.
 */

import { isIndustrySlug, INDUSTRY_LABELS, type IndustrySlug } from '@/lib/domain/industries'
import { isAnswerEngineId, type AnswerEngineId } from '@/lib/answer-engine'
import { readPlanChoice, type SelfServePlan } from '@/lib/plan-intent'
import { chargeLine, type BillingCycle } from '@/lib/billing/plans'

export interface SignupIntent {
  plan: SelfServePlan | null
  cycle: BillingCycle
  briefing: boolean
  industry: IndustrySlug | null
  source: AnswerEngineId | null
}

export function readSignupIntent(search: string): SignupIntent {
  const params = new URLSearchParams(search)
  const industry = params.get('industry')
  const source = params.get('src')
  const { plan, cycle } = readPlanChoice(search)
  return {
    plan,
    cycle,
    briefing: params.get('intent') === 'briefing',
    industry: industry && isIndustrySlug(industry) ? industry : null,
    source: isAnswerEngineId(source) ? source : null,
  }
}

/** Where to go after sign-in when the URL did not say. */
export function intentRedirect(intent: SignupIntent): string | null {
  if (!intent.briefing) return null
  return intent.industry ? `/welcome?industry=${intent.industry}` : '/welcome'
}

export function signupHeading(intent: SignupIntent): { title: string; lede: string } {
  if (intent.plan) {
    const name = intent.plan.charAt(0).toUpperCase() + intent.plan.slice(1)
    return {
      title: `Create your account for ${name}`,
      lede: `${chargeLine(intent.plan, intent.cycle)}. Confirm your email, then you go straight to the secure Stripe page to pay.`,
    }
  }
  if (intent.briefing) {
    const label = intent.industry ? INDUSTRY_LABELS[intent.industry] : 'your industry'
    return {
      title: `Get tomorrow's ${label} briefing`,
      lede: 'Confirm your email and the lead story lands in your inbox each morning. No password, no card.',
    }
  }
  return {
    title: 'Start free',
    lede: 'One Jack a day, no card, no end date. We email you a six-digit code; there is no password.',
  }
}

/** Marks the sign-up as asking for the briefing, so first run can opt the account in. */
export const BRIEFING_INTENT_KEY = 'nj_briefing_intent'

/** Builds the roast page's briefing offer link. */
export function briefingSignupHref(industry: IndustrySlug): string {
  return `/signup?intent=briefing&industry=${industry}`
}
