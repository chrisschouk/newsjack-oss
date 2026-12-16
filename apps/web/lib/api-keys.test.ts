import { describe, expect, it, vi } from 'vitest'
import type { NewsjackSupabase } from './api-keys'
import { API_KEY_NAME_SCHEMA, createApiKey, generateApiKey, hashApiKey } from './api-keys'

function createStore(result: { data: unknown; error: unknown }): NewsjackSupabase {
  const chain = {
    insert: vi.fn(),
    select: vi.fn(),
    single: vi.fn().mockResolvedValue(result),
  }
  chain.insert.mockReturnValue(chain)
  chain.select.mockReturnValue(chain)
  return { from: vi.fn().mockReturnValue(chain) } as unknown as NewsjackSupabase
}

describe('API key management', () => {
  it('creates an opaque key and stores only its hash', async () => {
    const store = createStore({
      data: { id: 'key-id', name: 'Studio', created_at: '2026-09-04', last_used_at: null },
      error: null,
    })

    const created = await createApiKey(store, 'user-id', ' Studio ')

    expect(created.rawKey).toMatch(/^nj_ak_[a-f0-9]{64}$/)
    const insert = vi.mocked(store.from).mock.results[0].value.insert
    expect(insert).toHaveBeenCalledWith({
      user_id: 'user-id',
      name: 'Studio',
      key_hash: hashApiKey(created.rawKey),
    })
  })

  it('does not return a raw key when persistence fails', async () => {
    const failure = new Error('database unavailable')
    await expect(
      createApiKey(createStore({ data: null, error: failure }), 'user-id', 'Studio')
    ).rejects.toBe(failure)
  })

  it('enforces useful key labels', () => {
    expect(API_KEY_NAME_SCHEMA.safeParse(' ').success).toBe(false)
    expect(API_KEY_NAME_SCHEMA.safeParse('x'.repeat(81)).success).toBe(false)
  })

  it('hashes generated keys deterministically', () => {
    const generated = generateApiKey()
    expect(generated.keyHash).toBe(hashApiKey(generated.rawKey))
  })
})
