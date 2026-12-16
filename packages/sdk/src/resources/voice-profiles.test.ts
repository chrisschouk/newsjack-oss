import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'

function operationResponse(structuredContent: Record<string, unknown>) {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      result: { content: [], structuredContent },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  )
}

describe('VoiceProfilesResource', () => {
  it('loads the active profile through get_voice_profile', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      operationResponse({
        voice_profile: {
          id: 'voice-1',
          user_id: 'user-1',
          name: 'Chris',
          tone: 'direct',
          sample_posts: ['Sample'],
          avoid_words: ['delve'],
          allow_emojis: false,
          allow_em_dashes: false,
          allow_hashtags: true,
          is_default: true,
          created_at: '2026-09-04T00:00:00.000Z',
          updated_at: '2026-09-04T00:00:00.000Z',
        },
      })
    )
    const client = new NewsjackClient({ fetch: fetcher })

    await expect(client.voiceProfiles.list()).resolves.toMatchObject([
      { id: 'voice-1', name: 'Chris', tone: 'direct', samples: ['Sample'] },
    ])
    const [, init] = fetcher.mock.calls[0]
    expect(JSON.parse(init.body)).toMatchObject({
      method: 'tools/call',
      params: { name: 'get_voice_profile', arguments: {} },
    })
  })

  it('saves supported fields through set_voice_profile', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      operationResponse({
        voice_profile: {
          id: 'voice-1',
          user_id: 'user-1',
          name: 'My voice',
          tone: 'sharp',
          sample_posts: ['A real post'],
          avoid_words: [],
          is_default: true,
        },
      })
    )
    const client = new NewsjackClient({ fetch: fetcher })

    const profile = await client.voiceProfiles.create({
      name: 'My voice',
      tone: 'sharp',
      samples: ['A real post'],
    })

    expect(profile.tone).toBe('sharp')
    const [, init] = fetcher.mock.calls[0]
    expect(JSON.parse(init.body)).toMatchObject({
      params: {
        name: 'set_voice_profile',
        arguments: { name: 'My voice', tone: 'sharp', sample_posts: ['A real post'] },
      },
    })
  })

  it('fails before the network for profile concepts the hosted contract cannot represent', async () => {
    const fetcher = vi.fn()
    const client = new NewsjackClient({ fetch: fetcher })

    await expect(
      client.voiceProfiles.create({
        name: 'Agency voice',
        samples: [],
        positions: { streaming: 'critical' },
      })
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_SDK_OPTION' })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
