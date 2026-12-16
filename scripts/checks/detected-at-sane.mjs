#!/usr/bin/env node
/**
 * Is any story dated in the future?
 *
 * Why this exists. `stories.detected_at` is taken from the feed's own
 * publication date, because the feed knows when a story broke better than
 * the five-minute scan that picked it up. That makes it feed data, and feed
 * data lies: Content Marketing Institute lists webinars under the date they
 * will happen, and on 1 Sep 2026 the newest story in production was dated
 * 16 September. A future-dated story matches every "last 24 hours" filter
 * until the date passes, sits at the top of every feed, and the cleanup cron,
 * which removes rows older than its cutoff, would never have aged it out.
 *
 * The scan, the community lane and Story Intake now clamp at ingestion
 * (apps/web/lib/engine/policy.ts, five minutes of grace for clock skew). This
 * asks production whether anything got past them, or predates them. Left
 * behind under the accretion rule in docs/system/DESIGN.md, as TOT-406 asked.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

/** Matches the ingestion clamp: a date this far ahead is clock skew, not a claim. */
export const GRACE_MS = 5 * 60_000
const SAMPLE = 5

export const meta = {
  id: 'detected-at-sane',
  question: 'Is any story dated in the future?',
  reads: 'production database (stories)',
  cost: 'cheap',
}

/** The PostgREST query: the newest rows past the grace window, with an exact count. */
export function futureStoriesPath(now = Date.now()) {
  const params = new URLSearchParams({
    select: 'id,source_name,detected_at,metadata',
    detected_at: `gt.${new Date(now + GRACE_MS).toISOString()}`,
    order: 'detected_at.desc',
    limit: String(SAMPLE),
  })
  return `stories?${params}`
}

/** PostgREST reports the exact count as `content-range: 0-4/7`; the part after the slash. */
export function countFromContentRange(header) {
  const total = String(header ?? '').split('/')[1]
  const count = Number(total)
  return Number.isFinite(count) ? count : null
}

export function describeRow(row, now = Date.now()) {
  const detected = new Date(row.detected_at)
  const daysAhead = Math.round((detected.getTime() - now) / 86_400_000)
  const lane = row.metadata?.community ? 'community' : row.metadata?.intake ? 'intake' : 'scan'
  return `${String(row.id).slice(0, 8)}  ${detected.toISOString().slice(0, 16)}Z  (+${daysAhead}d, ${lane}, ${row.source_name ?? 'no source'})`
}

/** Turn the rows and the count into the probe's verdict. */
export function assess(rows, count, now = Date.now()) {
  if (count === 0 || (count === null && rows.length === 0)) {
    return { ok: true, summary: 'no story is dated in the future', detail: [] }
  }
  const total = count ?? `${rows.length}+`
  return {
    ok: false,
    summary: `${total} story row(s) are dated in the future`,
    detail: [
      ...rows.map((row) => describeRow(row, now)),
      'Rows from before the clamp: apply supabase/migrations/20260906000000_clamp_future_detected_at.sql.',
      'Rows after it: a writer is storing a feed date unclamped; every insert into stories must go through normalisePublicationDate.',
    ],
  }
}

export async function run({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return {
      ok: null,
      summary: 'could not check: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY not set',
      detail: ['Locally:  set -a; source .env; set +a', 'In CI:    GitHub Actions secrets'],
    }
  }

  const res = await fetchImpl(`${SUPABASE_URL}/rest/v1/${futureStoriesPath(now)}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'count=exact',
    },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Supabase returned ${res.status} for stories`)

  const rows = await res.json()
  return assess(rows, countFromContentRange(res.headers.get('content-range')), now)
}
