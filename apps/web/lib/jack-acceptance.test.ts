import { describe, expect, it, vi } from 'vitest'
import { acceptJack, JackAcceptanceError } from './jack-acceptance'

const story = {
  title: 'Royalty terms change',
  summary: 'The new terms apply today.',
  source_name: 'Example Music',
  url: 'https://example.com/story',
}

const clean =
  'Royalty terms changed today. Independent teams should check the detail before their next release.'

describe('Jack acceptance', () => {
  it('retries a refusal and appends owned attribution after acceptance', async () => {
    const retryRefusal = vi.fn(async () => clean)

    const result = await acceptJack({
      draft: "I can't write this because the story may be fabricated.",
      story,
      includeSource: true,
      maxChars: 3000,
      logLabel: 'test',
      polish: (text) => text,
      repair: async () => ({ text: clean }),
      retryRefusal,
    })

    expect(retryRefusal).toHaveBeenCalledOnce()
    expect(result.jack).toBe(`${clean}\n\nSource: Example Music, https://example.com/story`)
  })

  it('rejects a second refusal before it can become a Post', async () => {
    await expect(
      acceptJack({
        draft: "I can't write this.",
        story,
        includeSource: false,
        maxChars: 3000,
        logLabel: 'test',
        polish: (text) => text,
        repair: async () => ({ text: clean }),
        retryRefusal: async () => "I'm sorry, I cannot verify this.",
      })
    ).rejects.toThrow(JackAcceptanceError)
  })

  it("counts figures from the writer's notes as grounded", async () => {
    const draft = 'Royalty terms changed today. Our playlist adds fell 30% after the last change.'
    const accept = (notes?: string) =>
      acceptJack({
        draft,
        story,
        notes,
        includeSource: false,
        maxChars: 3000,
        logLabel: 'test',
        polish: (text) => text,
        repair: async () => ({ text: draft }),
      })

    expect((await accept()).grounding.ok).toBe(false)
    expect((await accept('Playlist adds fell 30% after the last change.')).grounding.ok).toBe(true)
  })
})
