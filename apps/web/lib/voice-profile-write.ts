import { z } from 'zod'
import type { NewsjackSupabase, TableInsert, TableUpdate } from '@/lib/database'
import { VOICE_MAX_SAMPLES, VOICE_SAMPLE_MAX_LENGTH } from '@/lib/voice'

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

export const VOICE_PROFILE_UPDATE_SCHEMA = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    tone: optionalText(500),
    sample_posts: z
      .array(z.string().trim().min(1).max(VOICE_SAMPLE_MAX_LENGTH))
      .max(VOICE_MAX_SAMPLES)
      .optional(),
    avoid_words: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    allow_em_dashes: z.boolean().optional(),
    allow_emojis: z.boolean().optional(),
    allow_hashtags: z.boolean().optional(),
    sign_off: optionalText(200),
  })
  .strict()

export type VoiceProfileUpdateInput = z.infer<typeof VOICE_PROFILE_UPDATE_SCHEMA>

function updateRow(input: VoiceProfileUpdateInput): TableUpdate<'voice_profiles'> {
  return { ...input, updated_at: new Date().toISOString() }
}

function insertRow(userId: string, input: VoiceProfileUpdateInput): TableInsert<'voice_profiles'> {
  return {
    user_id: userId,
    name: input.name ?? 'My voice',
    tone: input.tone ?? null,
    sample_posts: input.sample_posts ?? [],
    avoid_words: input.avoid_words ?? [],
    allow_em_dashes: input.allow_em_dashes ?? false,
    allow_emojis: input.allow_emojis ?? false,
    allow_hashtags: input.allow_hashtags ?? true,
    sign_off: input.sign_off ?? null,
    is_default: true,
    updated_at: new Date().toISOString(),
  }
}

export async function saveVoiceProfileUpdate(
  store: NewsjackSupabase,
  userId: string,
  rawInput: unknown
) {
  const input = VOICE_PROFILE_UPDATE_SCHEMA.parse(rawInput)
  const { data: existing, error: readError } = await store
    .from('voice_profiles')
    .select('id')
    .eq('user_id', userId)
    .eq('is_default', true)
    .maybeSingle()
  if (readError) throw readError

  const write = existing
    ? store
        .from('voice_profiles')
        .update(updateRow(input))
        .eq('id', existing.id)
        .eq('user_id', userId)
    : store.from('voice_profiles').insert(insertRow(userId, input))
  const { data, error } = await write.select().single()
  if (error) throw error
  if (!data) throw new Error('The voice profile was not persisted.')
  return data
}
