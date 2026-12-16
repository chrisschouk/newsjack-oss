/**
 * Validate a post-sign-in redirect target.
 *
 * The `?redirect=` parameter is attacker-controllable (it rides in on a link),
 * so only rooted in-app paths are allowed through. Anything absolute, scheme
 * relative ("//evil.example"), or otherwise unparseable falls back to the
 * dashboard.
 */
const FALLBACK = '/dashboard'

/** Control characters can smuggle a host past naive URL parsing. */
function hasControlChars(s: string): boolean {
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

export function safeRedirect(raw: string | null | undefined): string {
  if (!raw) return FALLBACK
  // Must be a rooted path. "//host" is a protocol-relative URL in browsers,
  // not a local path.
  if (!raw.startsWith('/') || raw.startsWith('//')) return FALLBACK
  // Browsers normalise backslashes to slashes, so a leading "/\" would leave
  // the site.
  if (raw.includes('\\')) return FALLBACK
  if (hasControlChars(raw)) return FALLBACK
  return raw
}
