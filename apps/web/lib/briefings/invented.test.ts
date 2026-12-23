import { describe, expect, it } from 'vitest'
import { inventedDetails } from './invented'

const now = new Date('2026-12-23T07:00:00Z')
const story = ['Spotify cuts 200 jobs', 'The company blamed a £40m loss.']
const check = (text: string) => inventedDetails(text, story, now)

describe('inventedDetails', () => {
  it('passes figures the story gave, this year and next', () => {
    expect(check('A £40m loss is how 2026 ends, and 2027 will be leaner.')).toEqual([])
  })

  it('catches made-up money, percentages and past years', () => {
    expect(check('It lost £90m, or 35% of revenue, in 2024.')).toEqual(['£90', '35%', '2024'])
  })

  it('catches invented speech but not a phrase in inverted commas', () => {
    expect(check('"We had no choice," the chief executive said.')).toEqual(['We had no choice,'])
    expect(check("Skip the 'streaming is dead' framing.")).toEqual([])
  })

  it('ignores a source that was not fetched', () => {
    expect(inventedDetails('Out in 2026.', ['A headline', undefined], now)).toEqual([])
  })
})
