import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'

/**
 * Database adapter for authenticated Agent Operations.
 *
 * API-key and OAuth principals do not carry a Supabase browser session. The
 * hosted adapter has already verified their credentials, so operations use the
 * service role and must include the principal's user ID in every owned query.
 */
export function createAgentOperationStore() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error('The Agent Operation store is not configured.')
  }

  return createClient<Database>(url, key, { auth: { persistSession: false } })
}
