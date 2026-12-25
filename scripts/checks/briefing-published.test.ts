import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain .mjs probe, no type declarations
import { faultsIn, run } from './briefing-published.mjs'

const story = (n: number, extra = {}) => ({
  title: `Story number ${n}`,
  summary: 'What happened.',
  angles: [{ platform: 'twitter', text: 'An angle.' }],
  ...extra,
})
const good = { stories: [1, 2, 3, 4, 5].map((n) => story(n)) }
const now = new Date('2026-12-24T07:45:00Z')
const answering = (status: number, body: unknown) => async () =>
  new Response(JSON.stringify(body), { status })

describe('faultsIn', () => {
  it('finds nothing wrong with a full briefing, blurbs or not', () => {
    expect(faultsIn(good)).toEqual([])
    expect(faultsIn({ stories: good.stories.map((s) => ({ ...s, summary: '' })) })).toEqual([])
  })

  it('names each fault', () => {
    const stories = [
      story(1, { summary: 'Story number 1 - NME' }),
      story(1, { angles: [] }),
      story(2, { angles: [] }),
    ]
    expect(faultsIn({ stories })).toEqual([
      'only 3 of 5 stories',
      'the same headline appears twice',
      '2 of 3 stories have no angle',
      'the blurb repeats the headline: Story number 1',
    ])
  })
})

describe('run', () => {
  it('passes a good morning', async () => {
    expect(await run({ now, fetchImpl: answering(200, { briefing: good }) })).toMatchObject({
      ok: true,
    })
  })

  it('fails when nothing was published', async () => {
    expect(await run({ now, fetchImpl: answering(404, {}) })).toMatchObject({ ok: false })
  })

  it('cannot tell before the email is due, or when the site is unreachable', async () => {
    const early = new Date('2026-12-24T07:05:00Z')
    expect(await run({ now: early, fetchImpl: answering(404, {}) })).toMatchObject({ ok: null })
    const down = async () => {
      throw new Error('offline')
    }
    expect(await run({ now, fetchImpl: down })).toMatchObject({ ok: null })
  })
})
