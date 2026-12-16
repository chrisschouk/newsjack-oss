#!/usr/bin/env node
/**
 * Has a LinkedIn publish ever actually succeeded?
 *
 * Why this exists. Publishing was built over several PRs: an OAuth callback,
 * encrypted token storage, a claim-before-send lock so a double click cannot
 * double post, a versioned Posts API client, an error table mapping every
 * status to something a user can act on, and thirty-six unit tests. All of it
 * green. On 1 Sep 2026 it turned out that every publish the product had ever
 * attempted had failed, and there had been exactly one, because the article
 * payload was missing a required `title` and came back 422.
 *
 * Nothing in the codebase could have told you that. The tests passed because
 * they tested the code, and the code was self-consistent. Only production knew.
 *
 * This is the probe for the class of failure Chris named in his own notes:
 * "features can look correct, pass every test, and have never once run. Ask
 * production whether a feature has ever succeeded, don't infer it from code."
 *
 * It reports three distinct states, and the third is the point:
 *   ok      a publish has succeeded, so the path demonstrably works
 *   FALSE   attempts exist and every one of them failed
 *   ?       nobody has ever tried, so nothing is proven either way
 *
 * A feature nobody has exercised is not healthy. It is unknown, and saying so
 * is the whole job.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

export const meta = {
  id: 'linkedin-publish',
  question: 'Has a LinkedIn publish ever succeeded in production?',
  reads: 'production database (generated_content)',
  cost: 'cheap',
}

async function query(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Prefer: 'count=exact',
    },
  })
  if (!res.ok) {
    throw new Error(`Supabase returned ${res.status} for ${path.split('?')[0]}`)
  }
  return res.json()
}

export async function run() {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return {
      ok: null,
      summary: 'could not check: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY not set',
      detail: ['Locally:  set -a; source .env; set +a', 'In CI:    GitHub Actions secrets'],
    }
  }

  const posted = await query('generated_content?status=eq.posted&select=id,published_at&limit=1')
  const failed = await query('generated_content?status=eq.failed&select=id,error_message&limit=5')

  if (posted.length > 0) {
    return {
      ok: true,
      summary: `publishing works: at least one post has gone out (${posted[0].published_at})`,
      detail: failed.length > 0 ? [`${failed.length} failed attempt(s) also on record`] : [],
    }
  }

  if (failed.length > 0) {
    return {
      ok: false,
      summary: `every publish attempt has failed; none has ever succeeded`,
      detail: failed
        .map((row) => `${row.id.slice(0, 8)}: ${row.error_message ?? 'no message recorded'}`)
        .concat('If the message above is generic, the provider detail is in the Vercel logs.'),
    }
  }

  return {
    ok: null,
    summary: 'nobody has ever pressed Publish, so the path is unproven rather than working',
    detail: ['Publishing is a send, so proving it needs a person. It cannot be automated away.'],
  }
}
