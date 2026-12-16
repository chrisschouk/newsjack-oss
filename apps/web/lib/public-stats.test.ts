import { describe, expect, it } from 'vitest'
import { summariseStories } from './public-stats'

const at = new Date('2026-11-06T12:00:00Z')

describe('summariseStories', () => {
  it('counts an article once however many users it was stored for', () => {
    const stats = summariseStories(
      [
        { url: 'https://a.example/1', source_name: 'Music Ally' },
        { url: 'https://a.example/1', source_name: 'Music Ally' },
        { url: 'https://b.example/2', source_name: 'Music Week' },
      ],
      at
    )
    expect(stats).toEqual({ storiesLast24h: 2, sourcesLast24h: 2, measuredAt: at.toISOString() })
  })

  it('prints nothing rather than a zero when there are no rows', () => {
    expect(summariseStories([], at)).toBeNull()
    expect(summariseStories([{ url: null, source_name: null }], at)).toBeNull()
  })
})
