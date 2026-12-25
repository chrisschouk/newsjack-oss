#!/usr/bin/env node
/**
 * Did today's briefing come out, and is it fit to read?
 *
 * Why this exists. When the morning build failed, the send cron answered 200
 * with "no briefing" and nobody was emailed. The only alarm was a reader
 * noticing a quiet inbox.
 *
 * It reads the public JSON, so it needs no credentials. Set NEWSJACK_SITE_URL
 * to check your own install. It cannot see whether the email left: the send
 * cron reports that to Sentry itself.
 *
 * Marked slow so CI skips it. A missed briefing must not block the pull request
 * that fixes it.
 *
 * Node built-ins only.
 */

const SITE = (process.env.NEWSJACK_SITE_URL || 'https://newsjack.cc').replace(/\/$/, '')
/** The email leaves at 07:20 UTC. Before this, a missing briefing means nothing. */
const DUE_UTC = '07:20'
const FULL = 5

export const meta = {
  id: 'briefing-published',
  question: "Did today's briefing come out in full, with angles and no repeated headlines?",
  reads: 'the public briefings JSON at https://newsjack.cc/api/briefings',
  cost: 'slow',
}

const plain = (text) =>
  (text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Every fault a reader would notice. */
export function faultsIn(briefing) {
  const stories = briefing.stories ?? []
  const faults = []
  if (stories.length < FULL) faults.push(`only ${stories.length} of ${FULL} stories`)
  if (new Set(stories.map((s) => plain(s.title))).size < stories.length) {
    faults.push('the same headline appears twice')
  }
  const bare = stories.filter((s) => !s.angles?.length).length
  if (bare > stories.length / 2) faults.push(`${bare} of ${stories.length} stories have no angle`)
  for (const story of stories) {
    if (story.summary && plain(story.summary).startsWith(plain(story.title))) {
      faults.push(`the blurb repeats the headline: ${story.title}`)
    }
  }
  return faults
}

export async function run({ fetchImpl = fetch, now = new Date() } = {}) {
  const date = now.toISOString().slice(0, 10)
  if (now.toISOString().slice(11, 16) < DUE_UTC) {
    return { ok: null, summary: `today's briefing is not due until ${DUE_UTC} UTC` }
  }

  let response
  try {
    // The answer is cached for an hour. A fresh query string gets a fresh copy.
    response = await fetchImpl(`${SITE}/api/briefings?date=${date}&check=${now.getTime()}`, {
      signal: AbortSignal.timeout(20_000),
    })
  } catch (error) {
    return { ok: null, summary: `could not reach ${SITE}: ${error.message}` }
  }
  if (response.status === 404)
    return { ok: false, summary: `no briefing was published for ${date}` }
  if (!response.ok) return { ok: false, summary: `${SITE} answered ${response.status}` }

  const { briefing } = await response.json()
  const faults = faultsIn(briefing)
  return faults.length === 0
    ? { ok: true, summary: `${date}: ${briefing.stories.length} stories, nothing wrong` }
    : { ok: false, summary: `${date}: ${faults.length} problem(s)`, detail: faults }
}
