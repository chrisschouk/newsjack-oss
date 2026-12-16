import type { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'
import type { CreateVoiceProfileParams, UpdateVoiceProfileParams, VoiceProfile } from '../types'

type VoiceRow = Record<string, unknown>

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function textArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function toVoiceProfile(row: VoiceRow): VoiceProfile {
  return {
    id: text(row.id),
    userId: text(row.user_id),
    name: text(row.name) || 'My voice',
    description: text(row.tone) || undefined,
    tone: text(row.tone) || undefined,
    samples: textArray(row.sample_posts),
    avoidPhrases: textArray(row.avoid_words),
    avoidWords: textArray(row.avoid_words),
    allowEmDashes: Boolean(row.allow_em_dashes),
    allowEmojis: Boolean(row.allow_emojis),
    allowHashtags: row.allow_hashtags !== false,
    signOff: text(row.sign_off) || undefined,
    isDefault: row.is_default !== false,
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }
}

function unsupported(message: string): never {
  throw new NewsjackApiError({
    status: 400,
    code: 'UNSUPPORTED_SDK_OPTION',
    message,
    isRetryable: false,
  })
}

function validateSupported(params: CreateVoiceProfileParams | UpdateVoiceProfileParams): void {
  if (params.keyPhrases?.length || (params.positions && Object.keys(params.positions).length)) {
    unsupported('keyPhrases and positions are not part of the hosted voice profile contract.')
  }
  if (params.isDefault === false) {
    unsupported('NewsJack currently supports one default voice profile per account.')
  }
}

function operationInput(params: CreateVoiceProfileParams | UpdateVoiceProfileParams) {
  return {
    name: params.name,
    tone: params.tone ?? params.description,
    sample_posts: params.samples,
    avoid_words: params.avoidWords ?? params.avoidPhrases,
    allow_em_dashes: params.allowEmDashes,
    allow_emojis: params.allowEmojis,
    allow_hashtags: params.allowHashtags,
    sign_off: params.signOff,
  }
}

export class VoiceProfilesResource {
  constructor(private client: NewsjackClient) {}

  /** List the account's single active voice profile through the hosted operation. */
  async list(): Promise<VoiceProfile[]> {
    const profile = await this.read()
    return profile ? [profile] : []
  }

  /** Get the active voice profile when its ID matches. */
  async get(id: string): Promise<VoiceProfile> {
    const profile = await this.read()
    if (profile?.id === id) return profile
    throw new NewsjackApiError({
      status: 404,
      code: 'VOICE_PROFILE_NOT_FOUND',
      message: `Voice profile ${id} was not found for this account.`,
      isRetryable: false,
    })
  }

  /** Create the account's active voice profile through the hosted operation. */
  async create(params: CreateVoiceProfileParams): Promise<VoiceProfile> {
    validateSupported(params)
    return this.write(params)
  }

  /** Update the active voice profile when its ID matches. */
  async update(id: string, params: UpdateVoiceProfileParams): Promise<VoiceProfile> {
    await this.get(id)
    validateSupported(params)
    return this.write(params)
  }

  async delete(_id: string): Promise<never> {
    return unsupported('Deleting a voice profile is not exposed as a hosted Agent Operation.')
  }

  private async read(): Promise<VoiceProfile | null> {
    const result = await this.client.agentOperations.invokeChecked<{
      voice_profile: VoiceRow | null
      [key: string]: unknown
    }>('get_voice_profile', {})
    return result.structuredContent?.voice_profile
      ? toVoiceProfile(result.structuredContent.voice_profile)
      : null
  }

  private async write(
    params: CreateVoiceProfileParams | UpdateVoiceProfileParams
  ): Promise<VoiceProfile> {
    const result = await this.client.agentOperations.invokeChecked<{
      voice_profile: VoiceRow
      [key: string]: unknown
    }>('set_voice_profile', operationInput(params))
    if (!result.structuredContent?.voice_profile) {
      throw new NewsjackApiError({
        status: 502,
        code: 'INVALID_OPERATION_RESULT',
        message: 'NewsJack did not return the saved voice profile.',
        isRetryable: true,
      })
    }
    return toVoiceProfile(result.structuredContent.voice_profile)
  }
}
