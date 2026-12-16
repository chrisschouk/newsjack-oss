/**
 * Reading and writing connected social accounts.
 *
 * Everything here runs with the service role, because the token columns are
 * deliberately unreachable from a user session. Nothing in this module returns
 * a token to a caller that did not ask for one by name.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import type { NewsjackSupabase } from '@/lib/database'
import { decryptToken, encryptToken } from './crypto'
import {
  loadLinkedInConfig,
  needsRefresh,
  refreshAccessToken,
  LinkedInError,
  type LinkedInTokens,
} from './linkedin'

export type SocialProvider = 'linkedin'

/** What the browser is allowed to know about a connection. */
export interface ConnectedAccount {
  provider: SocialProvider
  displayName: string | null
  connectedAt: string
  needsReconnect: boolean
  /** Why, when it does. Null when the connection is healthy. */
  reconnectReason: 'failed' | 'expired' | null
}

/**
 * The fields deciding whether a connection still works. Narrower than
 * AccountRow so a caller reading the safe columns does not have to invent
 * ciphertext it has no business holding.
 */
export interface AccountHealthFields {
  provider: SocialProvider
  display_name: string | null
  created_at: string
  invalid_at: string | null
  expires_at: string | null
  /** Whether a refresh token is stored. Never the token itself. */
  has_refresh_token: boolean
}

/** A connection with its credentials, for the publish path only. */
export interface AccountWithToken {
  id: string
  provider: SocialProvider
  providerAccountId: string
  accessToken: string
  displayName: string | null
}

interface AccountRow {
  id: string
  provider: SocialProvider
  provider_account_id: string
  display_name: string | null
  access_token_enc: string
  refresh_token_enc: string | null
  expires_at: string | null
  invalid_at: string | null
  created_at: string
}

export function serviceClient(): NewsjackSupabase {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Supabase service credentials are not configured')
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

/**
 * The safe view of a user's connections. Never touches the token columns.
 *
 * `needsReconnect` used to mean `invalid_at !== null`, and invalid_at is only
 * written when a publish attempt has already failed. So the one moment a user
 * could learn their LinkedIn connection was dead was the moment they pressed
 * Publish, which is the wrong moment: on the free tier the draft in front of
 * them cost the whole day's allowance.
 *
 * A token near expiry with a refresh token is not a problem, because
 * getAccountForPublish renews it on read. A token near expiry *without* one is a
 * reconnect that has not happened yet, and saying so early is the whole point.
 */
export function toConnectedAccount(
  row: AccountHealthFields,
  now: Date = new Date()
): ConnectedAccount {
  const expiresAt = row.expires_at ? new Date(row.expires_at) : null
  const willExpireUnrenewed = !row.has_refresh_token && needsRefresh(expiresAt, now)

  return {
    provider: row.provider,
    displayName: row.display_name,
    connectedAt: row.created_at,
    needsReconnect: row.invalid_at !== null || willExpireUnrenewed,
    reconnectReason: row.invalid_at !== null ? 'failed' : willExpireUnrenewed ? 'expired' : null,
  }
}

/** Stores a fresh connection, replacing any previous one for that provider. */
export async function saveAccount(params: {
  userId: string
  provider: SocialProvider
  providerAccountId: string
  displayName: string | null
  tokens: LinkedInTokens
  supabase?: SupabaseClient
}): Promise<void> {
  const supabase = params.supabase ?? serviceClient()

  const { error } = await supabase.from('social_accounts').upsert(
    {
      user_id: params.userId,
      provider: params.provider,
      provider_account_id: params.providerAccountId,
      display_name: params.displayName,
      access_token_enc: encryptToken(params.tokens.accessToken),
      refresh_token_enc: params.tokens.refreshToken
        ? encryptToken(params.tokens.refreshToken)
        : null,
      expires_at: params.tokens.expiresAt?.toISOString() ?? null,
      scopes: params.tokens.scopes,
      // Reconnecting is how a user clears a dead connection, so this has to be
      // wiped rather than left behind to keep showing "reconnect".
      invalid_at: null,
      invalid_reason: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,provider' }
  )

  if (error) throw new Error(`Could not save the connection: ${error.message}`)
}

/** Marks a connection dead so the UI asks for a reconnect instead of retrying. */
export async function markAccountInvalid(
  accountId: string,
  reason: string,
  supabase: SupabaseClient = serviceClient()
): Promise<void> {
  const { error } = await supabase
    .from('social_accounts')
    .update({ invalid_at: new Date().toISOString(), invalid_reason: reason.slice(0, 300) })
    .eq('id', accountId)
  if (error) throw new Error(`Could not mark the connection invalid: ${error.message}`)
}

export interface AccountForPublishParams {
  userId: string
  provider: SocialProvider
  supabase?: SupabaseClient
  now?: Date
}

async function loadAccountRow(
  supabase: SupabaseClient,
  params: AccountForPublishParams
): Promise<AccountRow | null> {
  const { data, error } = await supabase
    .from('social_accounts')
    .select('*')
    .eq('user_id', params.userId)
    .eq('provider', params.provider)
    .maybeSingle()
  if (error) throw new Error(`Could not read the connection: ${error.message}`)
  return (data as AccountRow | null) ?? null
}

function assertAccountValid(row: AccountRow): void {
  if (!row.invalid_at) return
  throw new LinkedInError(
    'This LinkedIn connection is no longer valid. Reconnect the account in Settings.',
    { needsReconnect: true }
  )
}

function accountWithToken(row: AccountRow, accessToken: string): AccountWithToken {
  return {
    id: row.id,
    provider: row.provider,
    providerAccountId: row.provider_account_id,
    accessToken,
    displayName: row.display_name,
  }
}

async function invalidateAccount(
  supabase: SupabaseClient,
  row: AccountRow,
  reason: string
): Promise<void> {
  try {
    await markAccountInvalid(row.id, reason, supabase)
  } catch (error) {
    console.error(`[social/accounts] could not invalidate ${row.id}:`, error)
  }
}

async function refreshStoredAccount(
  supabase: SupabaseClient,
  row: AccountRow,
  params: AccountForPublishParams
): Promise<AccountWithToken> {
  const config = loadLinkedInConfig()
  if (!config) throw new LinkedInError('LinkedIn is not configured on this deployment')
  if (!row.refresh_token_enc) {
    await invalidateAccount(supabase, row, 'Access token expired with no refresh token')
    throw new LinkedInError(
      'The LinkedIn connection has expired. Reconnect the account in Settings.',
      { needsReconnect: true }
    )
  }

  try {
    const refreshed = await refreshAccessToken(config, decryptToken(row.refresh_token_enc))
    await saveAccount({
      userId: params.userId,
      provider: params.provider,
      providerAccountId: row.provider_account_id,
      displayName: row.display_name,
      tokens: refreshed,
      supabase,
    })
    return accountWithToken(row, refreshed.accessToken)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Refresh failed'
    await invalidateAccount(supabase, row, message)
    throw new LinkedInError(
      'The LinkedIn connection could not be renewed. Reconnect the account in Settings.',
      { needsReconnect: true }
    )
  }
}

/**
 * Returns a usable access token, refreshing it first when it is close to
 * expiring.
 *
 * Refreshing on read rather than on a schedule: LinkedIn tokens last 60 days,
 * so a cron to renew them would run 60 days between useful runs and break
 * silently in between. Doing it at the point of use means the only code path
 * that needs a live token is the one that proves it.
 */
export async function getAccountForPublish(
  params: AccountForPublishParams
): Promise<AccountWithToken | null> {
  const supabase = params.supabase ?? serviceClient()
  const now = params.now ?? new Date()
  const row = await loadAccountRow(supabase, params)
  if (!row) return null
  assertAccountValid(row)
  const expiresAt = row.expires_at ? new Date(row.expires_at) : null
  if (needsRefresh(expiresAt, now)) return refreshStoredAccount(supabase, row, params)
  return accountWithToken(row, decryptToken(row.access_token_enc))
}
