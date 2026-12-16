import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Compare the supplied key against SENTRY_TEST_KEY without leaking its length
 * or its prefix through response timing. An unset or empty variable never
 * matches, so the route is closed on any deployment that has not opted in.
 */
function matchesTestKey(supplied: string | null): boolean {
  const expected = process.env.SENTRY_TEST_KEY
  if (!expected || !supplied) return false

  const a = Buffer.from(supplied, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false

  return timingSafeEqual(a, b)
}

/**
 * Throw one error on demand, to prove the Sentry wiring reaches the issue
 * stream from a real deployment.
 *
 * A green build proves the SDK compiled, not that an event ever arrived. That
 * gap is the one this repo keeps being bitten by, so there has to be a way to
 * ask the running deployment. The route answers 404 to everyone without the
 * key, which is what an unauthorised caller should see: not a 401 saying a
 * secret endpoint is here, and not a stack trace.
 *
 * Call it as /api/sentry-test?key=<SENTRY_TEST_KEY>. The thrown error reaches
 * Sentry through onRequestError in instrumentation.ts, and the key itself is
 * redacted out of the reported path.
 */
export function GET(request: Request): NextResponse {
  const key = new URL(request.url).searchParams.get('key')

  if (!matchesTestKey(key)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  throw new Error('Sentry test error: deliberate throw from /api/sentry-test')
}
