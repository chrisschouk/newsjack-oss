import { afterEach, describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatEditExamples, loadEditExamples, selectEditExamples } from '@/lib/edit-examples'

const draft =
  'The streaming landscape is shifting again. Spotify raised UK Premium to £12.99 and the industry will never be the same.'
const kept =
  'Spotify raised UK Premium to £12.99. Indie labels get paid more per stream from April.'

describe('selectEditExamples', () => {
  it('keeps a pair the writer really changed', () => {
    const examples = selectEditExamples(
      [{ platform: 'linkedin', original_content: draft, content: kept }],
      'linkedin'
    )
    expect(examples).toEqual([{ before: draft, after: kept }])
  })

  it('skips a pair where only punctuation or capitals changed', () => {
    const tweak = draft.replace('again.', 'again!').replace('The streaming', 'the streaming')
    const examples = selectEditExamples(
      [{ platform: 'linkedin', original_content: draft, content: tweak }],
      'linkedin'
    )
    expect(examples).toEqual([])
  })

  it('puts the same platform first and stops at two', () => {
    const row = (platform: string, tag: string) => ({
      platform,
      original_content: `${draft} ${tag}`,
      content: `${kept} ${tag}`,
    })
    const examples = selectEditExamples(
      [row('twitter', 't1'), row('linkedin', 'l1'), row('twitter', 't2'), row('linkedin', 'l2')],
      'linkedin'
    )
    expect(examples.map((e) => e.after.split(' ').pop())).toEqual(['l1', 'l2'])
  })

  it('drops the source line and clips long posts', () => {
    const long = `${'Plain words about royalties. '.repeat(40)}\nSource: Music Week`
    const [example] = selectEditExamples(
      [{ platform: 'linkedin', original_content: draft, content: long }],
      'linkedin'
    )
    expect(example.after).not.toContain('Source: Music Week')
    expect(example.after.length).toBeLessThanOrEqual(701)
  })
})

describe('formatEditExamples', () => {
  it('is empty when there is nothing to show', () => {
    expect(formatEditExamples([])).toBe('')
  })

  it('shows both sides and forbids reusing their facts', () => {
    const block = formatEditExamples([{ before: draft, after: kept }])
    expect(block).toContain(draft)
    expect(block).toContain(kept)
    expect(block).toContain('never reuse their facts')
  })
})

describe('loadEditExamples', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('does not query while the flag is off', async () => {
    vi.stubEnv('NEWSJACK_LEARN_FROM_EDITS', '')
    const from = vi.fn()
    const examples = await loadEditExamples({ from } as unknown as SupabaseClient, 'u1', 'linkedin')
    expect(examples).toEqual([])
    expect(from).not.toHaveBeenCalled()
  })

  it('reads the writer’s own edited rows when on', async () => {
    vi.stubEnv('NEWSJACK_LEARN_FROM_EDITS', '1')
    const calls: unknown[][] = []
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'eq', 'not', 'order']) {
      chain[method] = (...args: unknown[]) => {
        calls.push([method, ...args])
        return chain
      }
    }
    chain.limit = async () => ({
      data: [{ platform: 'linkedin', original_content: draft, content: kept }],
      error: null,
    })
    const supabase = { from: () => chain } as unknown as SupabaseClient
    const examples = await loadEditExamples(supabase, 'u1', 'linkedin')
    expect(examples).toHaveLength(1)
    expect(calls).toContainEqual(['eq', 'user_id', 'u1'])
  })

  it('generates without examples when the lookup fails', async () => {
    vi.stubEnv('NEWSJACK_LEARN_FROM_EDITS', '1')
    const supabase = {
      from: () => {
        throw new Error('db down')
      },
    } as unknown as SupabaseClient
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await loadEditExamples(supabase, 'u1', 'linkedin')).toEqual([])
  })
})
