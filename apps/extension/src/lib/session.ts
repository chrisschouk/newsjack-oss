// Pure session logic: no chrome.* imports, so it runs under vitest in node.

export interface AuthConfig {
  supabaseUrl: string
  supabaseAnonKey: string
}

export interface TokenPair {
  accessToken: string
  refreshToken: string
}

export type RefreshResult =
  | { kind: 'refreshed'; tokens: TokenPair }
  // Supabase rejected the refresh token: the session is over.
  | { kind: 'revoked' }
  // Network or server trouble: keep the session and let the caller retry later.
  | { kind: 'unavailable' }

const EXPIRY_SKEW_MS = 60_000

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  return atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='))
}

export function accessTokenExpiry(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const { exp } = JSON.parse(decodeBase64Url(payload)) as { exp?: unknown }
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

export function isExpiringSoon(token: string, nowMs: number): boolean {
  const expiry = accessTokenExpiry(token)
  return expiry !== null && expiry - nowMs <= EXPIRY_SKEW_MS
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

export function parseAuthConfig(input: unknown): AuthConfig | null {
  if (typeof input !== 'object' || input === null) return null
  const { supabaseUrl, supabaseAnonKey } = input as Record<string, unknown>
  if (typeof supabaseUrl !== 'string' || typeof supabaseAnonKey !== 'string') return null
  if (!supabaseAnonKey) return null
  try {
    const url = new URL(supabaseUrl)
    const secure = url.protocol === 'https:' || LOCAL_HOSTS.has(url.hostname)
    return secure ? { supabaseUrl: url.origin, supabaseAnonKey } : null
  } catch {
    return null
  }
}

function parseTokenPair(body: unknown): TokenPair | null {
  const { access_token, refresh_token } = (body ?? {}) as Record<string, unknown>
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') return null
  return { accessToken: access_token, refreshToken: refresh_token }
}

export async function refreshSession(
  config: AuthConfig,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<RefreshResult> {
  let response: Response
  try {
    response = await fetchImpl(`${config.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: config.supabaseAnonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
  } catch {
    return { kind: 'unavailable' }
  }

  const rejected = response.status >= 400 && response.status < 500 && response.status !== 429
  if (rejected) return { kind: 'revoked' }
  if (!response.ok) return { kind: 'unavailable' }

  const tokens = parseTokenPair(await response.json().catch(() => null))
  return tokens ? { kind: 'refreshed', tokens } : { kind: 'unavailable' }
}
