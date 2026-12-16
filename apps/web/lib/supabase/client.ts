import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/database.types'

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) {
    // Static generation (build) and preview deploys without env vars land here.
    // Real runtime always has the public envs inlined by Next.
    return createBrowserClient<Database>('https://placeholder.supabase.co', 'placeholder-anon-key')
  }
  return createBrowserClient<Database>(url, anon)
}
