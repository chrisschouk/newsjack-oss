import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { trailingSlashRedirect } from '@/lib/trailing-slash'

export async function middleware(request: NextRequest) {
  const acceptHeader = request.headers.get('accept') || ''
  const pathname = request.nextUrl.pathname

  const withoutSlash = trailingSlashRedirect(pathname)
  if (withoutSlash) {
    // A plain URL: NextURL remembers the original trailing slash and would
    // put it back, redirecting /pricing/ to itself.
    return NextResponse.redirect(new URL(withoutSlash + request.nextUrl.search, request.url), 308)
  }

  if (
    acceptHeader.includes('text/markdown') &&
    !pathname.startsWith('/api') &&
    !pathname.startsWith('/.well-known') &&
    !pathname.endsWith('.md')
  ) {
    const url = request.nextUrl.clone()
    url.pathname = '/api/markdown'
    url.searchParams.set('path', pathname)
    return NextResponse.rewrite(url)
  }

  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     * - auth/v1 and rest/v1 (the self-hosted Supabase proxy in next.config.ts)
     */
    '/((?!_next/static|_next/image|favicon.ico|auth/v1|rest/v1|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
