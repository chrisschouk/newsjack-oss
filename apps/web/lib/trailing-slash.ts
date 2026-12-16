/**
 * The path a trailing-slash URL should redirect to, or null to leave it alone.
 *
 * next.config sets `skipTrailingSlashRedirect` so PostHog's `/ingest/e/` calls
 * reach the proxy intact, which also switched off Next's own redirect for every
 * page: `/pricing/` answered 200 alongside `/pricing`, two URLs for one page.
 * The canonical tag papered over it; a 308 removes the duplicate outright.
 * API, ingest and .well-known paths keep their slash because clients send it
 * on purpose.
 */
const KEEP_SLASH = ['/ingest', '/api', '/.well-known', '/_next']

export function trailingSlashRedirect(pathname: string): string | null {
  if (pathname.length < 2 || !pathname.endsWith('/')) return null
  if (KEEP_SLASH.some((prefix) => pathname === prefix + '/' || pathname.startsWith(prefix + '/'))) {
    return null
  }
  return pathname.replace(/\/+$/, '') || '/'
}
