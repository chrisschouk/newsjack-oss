import { createClient } from '@/lib/supabase/server'
import { NextResponse, after } from 'next/server'
import { runScan } from '@/lib/engine/scan'
import {
  saveIndustries,
  saveIndustryFocus,
  getSubscriptionLimit,
} from '@/app/dashboard/settings/actions'
import { isIndustrySlug } from '@/lib/domain/industries'
import { resumeStep } from '@/lib/domain/onboarding'
import { readOnboardingState, markOnboarded } from './state'

/**
 * The first-run flow's only server surface.
 *
 * GET returns everything `/welcome` needs to render and resume; POST advances
 * it. Steps 3 and 4 use the endpoints that already exist
 * (`/api/engine/scan`, `/api/generate`), so this route is the industry, the
 * focus and the finish line.
 *
 * It exists as an API rather than the page reading the database directly for a
 * reason worth keeping: every round trip the flow makes is then an ordinary
 * browser request, which the Playwright suite can stub. A `/welcome` that read
 * its own state server-side could not be driven in a test at all, because
 * `page.route` never sees a server component's fetches. Auth still happens on
 * the server, here, which is where the writes are.
 */

/**
 * Room for the first-run scan, which runs after the response. `after()` work
 * counts against this ceiling and a scan budgets itself 240s, so this names the
 * same 300 as `/api/engine/scan`.
 */
export const maxDuration = 300

/** Delegates to the settings actions, which own the schema and the revalidation. */
type ActionResult = { success?: boolean; error?: string }

function fromAction(result: ActionResult) {
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ success: true })
}

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const [state, subscription] = await Promise.all([
      readOnboardingState(supabase, user.id),
      getSubscriptionLimit(),
    ])

    return NextResponse.json({
      step: resumeStep(state.signals),
      signals: state.signals,
      industries: state.industries,
      focus: state.focus,
      stories: state.stories,
      tier: subscription.tier,
      industriesLimit: subscription.limit,
    })
  } catch (error) {
    console.error('Onboarding GET error:', error)
    return NextResponse.json({ error: 'Could not load your setup.' }, { status: 500 })
  }
}

/**
 * Picking industries.
 *
 * The cap is enforced here, which is new. `saveIndustries` does not check it —
 * the settings screen enforces the limit in the browser only
 * (`settings/sources/page.tsx:70,79`), so a request that skipped the UI could
 * always have saved more than the tier allows. A new surface should not inherit
 * that, and onboarding is the one place a brand-new free account arrives.
 */
async function chooseIndustries(industries: unknown) {
  if (!Array.isArray(industries) || industries.length === 0) {
    return NextResponse.json({ error: 'Pick an industry to carry on.' }, { status: 400 })
  }

  const slugs = industries.filter(isIndustrySlug)
  if (slugs.length !== industries.length) {
    return NextResponse.json({ error: 'That is not an industry we cover.' }, { status: 400 })
  }

  const { limit, tier } = await getSubscriptionLimit()
  if (slugs.length > limit) {
    return NextResponse.json(
      {
        error: `The ${tier} plan covers ${limit} ${limit === 1 ? 'industry' : 'industries'}.`,
        limit,
      },
      { status: 400 }
    )
  }

  return fromAction(await saveIndustries(slugs))
}

/**
 * Saving the focus text.
 *
 * `saveIndustryFocus` refuses a slug the account is not following, so this can
 * only be called after the industry step has committed. The flow enforces that
 * by ordering, and the error is passed through rather than dressed up if it
 * ever happens anyway.
 */
async function saveFocus(industry: unknown, focus: unknown) {
  if (!isIndustrySlug(industry)) {
    return NextResponse.json({ error: 'That is not an industry we cover.' }, { status: 400 })
  }
  if (typeof focus !== 'string') {
    return NextResponse.json({ error: 'Focus must be text.' }, { status: 400 })
  }

  return fromAction(await saveIndustryFocus(industry, focus))
}

/**
 * Finishing the first run, and scanning for this account straight away.
 *
 * Step 3 already scans, but a run can reach the finish with an empty feed and
 * the cron is up to five minutes off. The scan runs after the response so the
 * last panel is not held on it. A second scan is safe: articles the account
 * already holds are skipped before any scoring.
 */
async function complete(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const result = await markOnboarded(supabase, userId)
  if ('success' in result) {
    after(() =>
      runScan({ onlyUserId: userId }).catch((error) =>
        console.error('First-run scan error:', error)
      )
    )
  }
  return fromAction(result as ActionResult)
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const { action } = body as { action?: string }

    if (action === 'industry')
      return await chooseIndustries((body as { industries?: unknown }).industries)
    if (action === 'focus') {
      const { industry, focus } = body as { industry?: unknown; focus?: unknown }
      return await saveFocus(industry, focus)
    }
    if (action === 'complete') return await complete(supabase, user.id)

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error) {
    console.error('Onboarding POST error:', error)
    return NextResponse.json({ error: 'Could not save that. Try again.' }, { status: 500 })
  }
}
