import {
  createClient as createTokenClient,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { createClient as createCookieClient } from './server'

export type RequestAuth =
  | { user: User; supabase: SupabaseClient<Database> }
  | { user: null; supabase: null }

const UNAUTHENTICATED: RequestAuth = { user: null, supabase: null }

// `nj_ak_` keys belong to the Agent Operations boundary (lib/mcp/auth.ts), not
// to Supabase Auth, so they never reach getUser here.
function supabaseBearer(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  if (!/^bearer /i.test(header)) return null
  const token = header.slice(7).trim()
  if (!token || token.startsWith('nj_ak_')) return null
  return token
}

// The client carries the user's token on every request so reads and writes stay
// under RLS as that user, the same scope the cookie session gives.
async function authenticateBearer(token: string): Promise<RequestAuth> {
  const supabase = createTokenClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }
  )
  const { data } = await supabase.auth.getUser(token)
  return data.user ? { user: data.user, supabase } : UNAUTHENTICATED
}

/**
 * The signed-in user for a route that serves both the web app (session cookie)
 * and the Chrome extension (Supabase access token as a Bearer header).
 */
export async function authenticateRequest(request: Request): Promise<RequestAuth> {
  const cookieClient = await createCookieClient()
  const { data } = await cookieClient.auth.getUser()
  if (data.user) return { user: data.user, supabase: cookieClient }

  const token = supabaseBearer(request)
  return token ? authenticateBearer(token) : UNAUTHENTICATED
}
