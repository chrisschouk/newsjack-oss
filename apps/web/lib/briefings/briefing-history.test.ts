/**
 * The briefing's filters, measured against a month of real briefings.
 *
 * The fixture is what newsjack.cc published from 24 November to 23 December
 * 2026: every headline, the ones a person marked as being about a death or
 * abuse, and every angle containing a figure. It costs nothing to run, so
 * unlike `pnpm eval:dials` it runs on every pull request. When a filter gets
 * something wrong in production, add the headline here first.
 */

import { describe, expect, it } from 'vitest'
import history from './briefing-history.fixture.json'
import { inventedDetails } from './invented'
import { headlineStems, sameStory } from './same-story'
import { selectBriefingStories } from './select'
import { isDeathOrTragedy } from './sensitive'

const titles = history.days.flatMap((day) => day.titles)
const NOW = new Date('2026-12-23T07:00:00Z')

const same = (a: string, b: string) => sameStory(headlineStems(a), headlineStems(b))

/** What the briefing would pick from one day's headlines, given the days before. */
function pick(index: number, limit: number): string[] {
  const covered = history.days.slice(Math.max(0, index - 3), index).flatMap((day) => day.titles)
  const rows = history.days[index].titles.map((title, i) => ({
    url: `https://example.com/${i}`,
    title,
    metadata: { industry: 'music' },
    relevance_score: 0.85,
  }))
  return selectBriefingStories(rows, limit, covered).map((story) => story.title)
}

describe('a month of published briefings', () => {
  it('catches every death and abuse story, and nothing else', () => {
    expect(titles.filter(isDeathOrTragedy)).toEqual(history.sensitive)
  })

  it('never picks a sensitive story or the same story twice in one day', () => {
    history.days.forEach((_, index) => {
      const picked = pick(index, 5)
      expect(picked.filter((title) => history.sensitive.includes(title))).toEqual([])
      picked.forEach((title, i) => {
        expect(picked.slice(i + 1).filter((other) => same(title, other))).toEqual([])
      })
    })
  })

  it('puts a story from an earlier briefing behind everything new', () => {
    const index = history.days.findIndex((day) => day.date === '2026-12-22')
    const picked = pick(index, 5)
    expect(picked.at(-1)).toMatch(/^Gallows Reunite/)
    expect(picked.length).toBe(4)
  })

  it('stops the stale years that were published, and few angles besides', () => {
    const dropped = history.anglesWithFigures.filter(
      ({ title, summary, angle }) => inventedDetails(angle, [title, summary], NOW).length > 0
    )
    const text = dropped.map(({ angle }) => angle).join('\n')
    expect(text).toContain('A dancing ban in 2024')
    expect(text).toContain('a much harder sell in 2025')
    // Out of 300 published angles. A rise means the check has become too strict.
    expect(dropped.length).toBeLessThanOrEqual(7)
  })
})
