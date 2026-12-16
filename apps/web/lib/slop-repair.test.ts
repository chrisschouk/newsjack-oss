/**
 * Tests for the repair pass.
 *
 * The threshold is the load-bearing part: set it too high and a draft full of
 * tells ships, set it too low and every generation pays for a second model call.
 * The corpus in slop-fixtures.ts is what decides, and the first block below is
 * what stops the constant drifting away from it as detectors are added.
 */

import { describe, it, expect } from 'vitest'
import {
  SLOP_SCORE_LIMIT,
  needsRepair,
  buildRepairPrompt,
  describeRepair,
  stripTrailingEngagementBait,
} from './slop-repair'
import { scoreSlop } from './slop-score'
import { CLEAN_POSTS, SLOPPY_POSTS } from './slop-fixtures'

describe('the threshold against the calibration corpus', () => {
  it('sends every sloppy fixture back for a rewrite', () => {
    for (const c of SLOPPY_POSTS) {
      expect(needsRepair(scoreSlop(c.post)), `${c.id} should trip the threshold`).toBe(true)
    }
  })

  it('leaves every clean fixture alone', () => {
    for (const c of CLEAN_POSTS) {
      expect(needsRepair(scoreSlop(c.post)), `${c.id} should not trip the threshold`).toBe(false)
    }
  })

  it('sits strictly between the two sets, so the separation is real', () => {
    const worstClean = Math.max(...CLEAN_POSTS.map((c) => scoreSlop(c.post).score))
    const bestSloppy = Math.min(...SLOPPY_POSTS.map((c) => scoreSlop(c.post).score))
    expect(worstClean).toBeLessThan(SLOP_SCORE_LIMIT)
    expect(bestSloppy).toBeGreaterThanOrEqual(SLOP_SCORE_LIMIT)
  })
})

describe('needsRepair', () => {
  it('is false for copy with no hits at all', () => {
    expect(needsRepair(scoreSlop('Spotify cut the podcast team this morning.'))).toBe(false)
  })

  it('fires on a single banned word', () => {
    expect(needsRepair(scoreSlop('We should leverage this.'))).toBe(true)
  })

  it('fires on a single negation-assertion, the tic the rules call the worst one', () => {
    expect(needsRepair(scoreSlop("This isn't a restructure, it's a retreat."))).toBe(true)
  })

  it('does not fire on a lone connector dash, which enforceStyleRules already rewrites', () => {
    const result = scoreSlop('Spotify cut the team — again.')
    expect(result.score).toBeLessThan(SLOP_SCORE_LIMIT)
    expect(needsRepair(result)).toBe(false)
  })
})

describe('buildRepairPrompt', () => {
  const draft = "Spotify isn't restructuring, it's retreating. We should leverage that."
  const prompt = buildRepairPrompt(draft, scoreSlop(draft))

  it('includes the draft so the model rewrites rather than starts over', () => {
    expect(prompt).toContain(draft)
  })

  it('names each offending fragment rather than only the rule', () => {
    expect(prompt).toContain('leverage')
    expect(prompt).toContain('negation-assertion')
  })

  it('says what to do about each category, not just what is wrong', () => {
    expect(prompt).toContain('Delete the negative half')
    expect(prompt).toContain('plain word')
  })

  it('forbids adding facts, so a rewrite cannot invent its way to a cleaner score', () => {
    expect(prompt).toMatch(/Do not add facts/i)
  })

  it('asks for the post alone, with no account of what changed', () => {
    expect(prompt).toMatch(/Return only the rewritten post/i)
  })

  it('holds the format and length steady so a repair cannot silently reshape the post', () => {
    expect(prompt).toMatch(/same format and length/i)
  })
})

describe('describeRepair', () => {
  it('reports the before and after scores for the log', () => {
    const before = scoreSlop('We should leverage this and delve into it.')
    const after = scoreSlop('We should use this.')
    const line = describeRepair(before, after)
    expect(line).toContain(`${before.score}`)
    expect(line).toContain(`${after.score}`)
    expect(line).toContain('banned-word')
  })
})

describe('stripTrailingEngagementBait', () => {
  it('removes a comment-farming closer', () => {
    const post =
      'Spotify cut the podcast team. The commissioning relationships went with them. What do you think?'
    expect(stripTrailingEngagementBait(post)).toBe(
      'Spotify cut the podcast team. The commissioning relationships went with them.'
    )
  })

  it('removes the bait without touching the paragraph structure above it', () => {
    const post = 'Spotify cut the team.\n\nThe relationships went with them.\n\nThoughts?'
    expect(stripTrailingEngagementBait(post)).toBe(
      'Spotify cut the team.\n\nThe relationships went with them.'
    )
  })

  it('leaves a genuine closing question alone', () => {
    const post =
      'Spotify cut the podcast team. Nobody has said where the commissioning budget went.'
    expect(stripTrailingEngagementBait(post)).toBe(post)
  })

  it('leaves a post that is only a question alone', () => {
    const post = 'Who is commissioning podcasts at Spotify now?'
    expect(stripTrailingEngagementBait(post)).toBe(post)
  })

  it('leaves a post that does not end on a question alone', () => {
    const post = 'What did Spotify cut? The podcast team, as of this morning.'
    expect(stripTrailingEngagementBait(post)).toBe(post)
  })

  it('trims trailing whitespace even when there is no bait to remove', () => {
    expect(stripTrailingEngagementBait('Spotify cut the team.   \n')).toBe('Spotify cut the team.')
  })

  it('never returns an empty post', () => {
    expect(stripTrailingEngagementBait('What do you think?')).not.toBe('')
  })
})
