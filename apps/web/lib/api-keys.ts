import crypto from 'node:crypto'
import { z } from 'zod'
import type { NewsjackSupabase } from '@/lib/database'
export type { NewsjackSupabase } from '@/lib/database'

export const API_KEY_NAME_SCHEMA = z.string().trim().min(1).max(80)

export const API_KEY_SCOPES = [
  'read:stories',
  'generate:posts',
  'roast:posts',
  'manage:sources',
  'manage:schedule',
  'read:voice',
  'manage:voice',
] as const

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex')
}

export function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const rawKey = `nj_ak_${crypto.randomBytes(32).toString('hex')}`
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: `${rawKey.slice(0, 12)}...`,
  }
}

export async function listApiKeys(store: NewsjackSupabase, userId: string) {
  const { data, error } = await store
    .from('newsjack_api_keys')
    .select('id, name, created_at, last_used_at')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}

export async function createApiKey(store: NewsjackSupabase, userId: string, requestedName: string) {
  const name = API_KEY_NAME_SCHEMA.parse(requestedName)
  const generated = generateApiKey()
  const { data, error } = await store
    .from('newsjack_api_keys')
    .insert({ user_id: userId, name, key_hash: generated.keyHash })
    .select('id, name, created_at, last_used_at')
    .single()

  if (error) throw error
  if (!data) throw new Error('The API key was not persisted.')

  return { key: data, rawKey: generated.rawKey }
}

export async function revokeApiKey(store: NewsjackSupabase, userId: string, keyId: string) {
  const { data, error } = await store
    .from('newsjack_api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', keyId)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle()

  if (error) throw error
  return data !== null
}
