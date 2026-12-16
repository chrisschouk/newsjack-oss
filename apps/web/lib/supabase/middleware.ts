import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { CookieOptions } from '@supabase/ssr'
import { safeRedirect } from '@/lib/safe-redirect'
import type { Database } from '@/lib/database.types'

type CookieToSet = { name: string; value: string; options?: CookieOptions }

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session if expired - required for Server Components
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Protect dashboard routes. Carry the original path + query through as
  // ?redirect= so deep links survive the sign-in detour — the "Draft this post"
  // links in the morning digest land on /dashboard/content/generate with the
  // story in the query string, and dropping it sends readers to an empty
  // dashboard with no idea which story they clicked.
  if (!user && request.nextUrl.pathname.startsWith('/dashboard')) {
    const url = request.nextUrl.clone()
    const destination = `${request.nextUrl.pathname}${request.nextUrl.search}`
    url.pathname = '/signin'
    url.search = ''
    url.searchParams.set('redirect', destination)
    return NextResponse.redirect(url)
  }

  // Redirect logged-in users away from auth pages, honouring ?redirect= so an
  // already-signed-in reader following a deep link still reaches the story.
  if (user && (request.nextUrl.pathname === '/signin' || request.nextUrl.pathname === '/signup')) {
    const url = request.nextUrl.clone()
    // safeRedirect always returns a rooted in-app path, so the first "?" (if
    // any) splits it into the pathname and query to copy onto the clone.
    const destination = safeRedirect(request.nextUrl.searchParams.get('redirect'))
    const queryAt = destination.indexOf('?')
    url.pathname = queryAt === -1 ? destination : destination.slice(0, queryAt)
    url.search = queryAt === -1 ? '' : destination.slice(queryAt + 1)
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
