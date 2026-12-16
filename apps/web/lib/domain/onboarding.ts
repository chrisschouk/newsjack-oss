/**
 * Where a new account is in its first run, and whether it should be there.
 *
 * There was no onboarding at all: signup routes to `/dashboard`, where an
 * account that has picked no industries sees an empty feed and four zeroes.
 * This module is the flow as data, so the route, the API and the dashboard
 * redirect all read the same rules instead of each deciding for itself.
 *
 * The whole thing is pure. It takes signals and returns a step, which is what
 * makes the awkward sequences testable without a browser or a database.
 */

/** The order they are walked in. */
export const ONBOARDING_STEPS = ['industry', 'focus', 'stories', 'first-jack'] as const

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

/**
 * What the flow reads about an account. Every field is a fact already stored
 * for another reason, which is the point: there is no cursor to keep in sync.
 *
 * `hasStories` and `hasDraft` are row-existence checks rather than the more
 * obvious `profiles.last_manual_scan_at`. That stamp looks like "step 3 has
 * run" and is not:
 *
 *   - `/api/engine/scan` writes it *before* calling `runScan`, on purpose, so a
 *     scan that throws still leaves it set.
 *   - The Refresh button on the stories page posts to the same endpoint, so a
 *     user who picked an industry, wandered off and pressed Refresh would come
 *     back to the last step with their focus never asked for.
 *   - The five-minute cron uses GET, which does not stamp, so stories can exist
 *     while the stamp is null.
 *
 * A story row cannot lie about whether there are stories.
 */
export interface OnboardingSignals {
  /** `profiles.onboarded_at`. Null means the first run was never finished. */
  onboardedAt: string | null
  /** At least one row in `user_industries` with `is_active`. */
  hasActiveIndustry: boolean
  /** At least one `stories` row for this user. */
  hasStories: boolean
  /** At least one `generated_content` row for this user. */
  hasDraft: boolean
}

/**
 * Which step to open on, or null when there is nothing left to do.
 *
 * Each step is judged by what the *next* one needs, so resuming lands on the
 * first thing that is actually missing rather than on a remembered position.
 *
 * Focus is skippable and leaves no trace, so it cannot be a resume target on
 * its own; someone who skipped it and got stories back resumes at the draft.
 * That is the intended reading of "skippable from step 2 on": a skip moves you
 * forward for good, it is not asked twice.
 */
export function resumeStep(signals: OnboardingSignals): OnboardingStep | null {
  if (signals.onboardedAt) return null
  if (!signals.hasActiveIndustry) return 'industry'
  if (!signals.hasStories) return 'focus'
  if (!signals.hasDraft) return 'first-jack'
  return null
}

/**
 * Should the dashboard send this account to `/welcome`?
 *
 * Both conditions are load-bearing. `onboarded_at` alone would drag every
 * account that predates the flow into it, since none of them has the column
 * set. "No industries" alone would bounce someone who deliberately cleared
 * their industries to start again. Together they describe exactly the broken
 * state the flow exists to fix: an account that has never finished the first
 * run and has nothing configured, so its dashboard cannot show anything.
 */
export function needsOnboarding(signals: OnboardingSignals): boolean {
  return !signals.onboardedAt && !signals.hasActiveIndustry
}

/**
 * The signals for an account whose state could not be read.
 *
 * Used when the `onboarded_at` select fails, which is what happens between a
 * deploy and its migration: Vercel ships the code on merge and the database is
 * not part of that deploy. Reading this as "already onboarded" means the
 * dashboard renders normally instead of redirecting, and nobody is trapped in
 * a flow because a column has not landed yet.
 */
export const UNKNOWN_SIGNALS: OnboardingSignals = {
  onboardedAt: 'unknown',
  hasActiveIndustry: true,
  hasStories: true,
  hasDraft: true,
}

/** True when a value names a step the flow actually has. */
export function isOnboardingStep(value: unknown): value is OnboardingStep {
  return typeof value === 'string' && (ONBOARDING_STEPS as readonly string[]).includes(value)
}

/**
 * What each step needs before it can render anything truthful.
 *
 * A prerequisite, not a position. Comparing against the resume point instead
 * looks equivalent and is not: `resumeStep` never returns 'stories', because
 * scanning leaves the same trace as skipping focus does, so a positional bound
 * would refuse to move on from 'focus' and the flow would sit between the two
 * for ever.
 */
const PREREQUISITE: Record<OnboardingStep, (signals: OnboardingSignals) => boolean> = {
  // Always reachable. It is the step that fixes an account with nothing set.
  industry: () => true,
  focus: (s) => s.hasActiveIndustry,
  // Scanning needs an industry to scan for, and nothing else.
  stories: (s) => s.hasActiveIndustry,
  // The one that matters: landing here with no stories is the empty dashboard
  // this flow exists to prevent, one screen further in.
  'first-jack': (s) => s.hasStories,
}

/**
 * The step a `?step=` parameter asks for, if the account can honestly be shown
 * it, and the resume point otherwise.
 *
 * This is what stops a stale link, a shared URL or a back button dropping
 * someone on a screen with nothing to put in it.
 */
export function stepFromParam(
  requested: unknown,
  signals: OnboardingSignals
): OnboardingStep | null {
  const resume = resumeStep(signals)
  if (!resume) return null
  if (!isOnboardingStep(requested)) return resume
  return PREREQUISITE[requested](signals) ? requested : resume
}
