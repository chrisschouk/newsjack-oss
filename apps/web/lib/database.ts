import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/database.types'

export type NewsjackSupabase = SupabaseClient<Database>

export type TableRow<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Row']

export type TableInsert<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Insert']

export type TableUpdate<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Update']

/** Serialize a domain value before it crosses into a json/jsonb column. */
export function toJson(value: unknown): Json {
  const serialised = JSON.stringify(value)
  if (serialised === undefined) throw new TypeError('Value cannot be represented as JSON.')
  return JSON.parse(serialised) as Json
}
