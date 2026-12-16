import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import crypto from 'crypto'
import {
  decodeProviderMessage,
  exchangeCode,
  fetchMember,
  loadLinkedInConfig,
} from '@/lib/social/linkedin'
import { saveAccount } from '@/lib/social/accounts'

/**
 * Finishes the LinkedIn connection.
 *
 * GET /api/social/linkedin/callback?code=…&state=…
 *
 * Every exit from this route lands the user back on Settings with a message in
 * the query string, because they got here from a LinkedIn page and a raw JSON
 * error would be a dead end.
 */

function settingsUrl(params: Record<string, string>): URL {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://newsjack.cc'
  const url = new URL('/dashboard/settings', base)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url
}

/** Constant-time compare, so the state check cannot be probed a byte at a time. */
function statesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function clearState(response: NextResponse): NextResponse {
  response.cookies.set('nj_linkedin_state', '', { path: '/api/social/linkedin', maxAge: 0 })
  return response
}

function redirectToSettings(params: Record<string, string>): NextResponse {
  return clearState(NextResponse.redirect(settingsUrl(params)))
}

function stateCookie(request: Request): string | null {
  return (
    request.headers
      .get('cookie')
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith('nj_linkedin_state='))
      ?.slice('nj_linkedin_state='.length) ?? null
  )
}

function cancelledConnection(url: URL): NextResponse {
  const description = decodeProviderMessage(
    url.searchParams.get('error_description') || 'Connection cancelled'
  )
  return redirectToSettings({ linkedin: 'cancelled', message: description })
}

function validCallbackState(request: Request, code: string | null, state: string | null): boolean {
  const cookieState = stateCookie(request)
  return Boolean(code && state && cookieState && statesMatch(state, cookieState))
}

function invalidStateResponse(): NextResponse {
  return redirectToSettings({
    linkedin: 'error',
    message: 'That connection link was not one this browser started. Try connecting again.',
  })
}

async function connectAccount(userId: string, code: string): Promise<NextResponse> {
  const config = loadLinkedInConfig()
  if (!config) {
    return redirectToSettings({
      linkedin: 'error',
      message: 'LinkedIn is not configured on this deployment.',
    })
  }

  try {
    const tokens = await exchangeCode(config, code)
    const member = await fetchMember(tokens.accessToken)
    await saveAccount({
      userId,
      provider: 'linkedin',
      providerAccountId: member.id,
      displayName: member.name,
      tokens,
    })
    return redirectToSettings({ linkedin: 'connected', name: member.name ?? '' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not connect the account'
    console.error('[linkedin-callback]', message)
    return redirectToSettings({ linkedin: 'error', message: message.slice(0, 200) })
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error')

  // The user pressed Cancel on LinkedIn's consent screen. Not a failure.
  //
  // This is also where a misconfigured app lands: an unapproved scope comes
  // back as `unauthorized_scope_error` naming the scope, which is the only
  // clue there is, so the description is passed through rather than replaced.
  if (error) return cancelledConnection(url)
  if (!validCallbackState(request, code, state)) return invalidStateResponse()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user)
    return redirectToSettings({ linkedin: 'error', message: 'Please sign in and try again.' })
  return connectAccount(user.id, code!)
}
