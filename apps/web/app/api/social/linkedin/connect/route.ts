import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { buildAuthorizeUrl, loadLinkedInConfig } from '@/lib/social/linkedin'
import { tokenCryptoAvailable } from '@/lib/social/crypto'

/**
 * Starts the LinkedIn connection.
 *
 * GET /api/social/linkedin/connect — redirects the signed-in user to LinkedIn.
 *
 * Both preconditions are checked here rather than in the callback: finding out
 * that the app is unconfigured, or that tokens cannot be encrypted, after the
 * user has already granted permission means an authorisation dropped on the
 * floor and a confusing error on a page they did not expect to see.
 */

/** How long the user has to finish authorising before the state cookie dies. */
const STATE_TTL_SECONDS = 600

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.redirect(new URL('/signin', process.env.NEXT_PUBLIC_SITE_URL || 'https://newsjack.cc'))
  }

  const config = loadLinkedInConfig()
  if (!config) {
    return NextResponse.json(
      { error: 'LinkedIn posting is not configured on this deployment.' },
      { status: 503 }
    )
  }

  if (!tokenCryptoAvailable()) {
    return NextResponse.json(
      { error: 'Token encryption is not configured, so a connection cannot be stored safely.' },
      { status: 503 }
    )
  }

  // The state is bound to the browser through an httpOnly cookie. A returned
  // state that does not match the cookie is an authorisation this browser did
  // not start.
  const state = crypto.randomBytes(24).toString('base64url')

  const response = NextResponse.redirect(buildAuthorizeUrl(config, state))
  response.cookies.set('nj_linkedin_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/social/linkedin',
    maxAge: STATE_TTL_SECONDS,
  })

  return response
}
