import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  foldApostrophes,
  isEngagementBaitClosing,
  scoreSlop,
  describeSlop,
  splitSentences,
  countHedges,
  scoreStance,
  sentenceLengthCV,
  BANNED_PHRASES,
  FAUX_INSIGHT_OPENERS,
  CLOSING_RECAP_OPENERS,
} from './slop-score'
import { SLOP_WORDS } from './voice'
import { RED_FLAG_PHRASES, RED_FLAG_WORDS } from './slop-red-flags'
import { scrubSlop } from './slop-scrub'
import { CLEAN_POSTS, SLOPPY_POSTS } from './slop-fixtures'

describe('lexicon parity with scripts/slop/lexicon.json', () => {
  const lexiconPath = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../scripts/slop/lexicon.json'
  )
  const lexicon = JSON.parse(readFileSync(lexiconPath, 'utf8')) as {
    slopWords: string[]
    bannedPhrases: string[]
    fauxInsightOpeners: string[]
    closingRecapOpeners: string[]
    redFlagWords: string[]
    redFlagPhrases: string[]
  }

  it('matches banned words', () => {
    expect([...SLOP_WORDS].sort()).toEqual([...lexicon.slopWords].sort())
  })

  it('matches banned phrases', () => {
    expect([...BANNED_PHRASES].sort()).toEqual([...lexicon.bannedPhrases].sort())
  })

  it('matches faux-insight openers', () => {
    expect([...FAUX_INSIGHT_OPENERS].sort()).toEqual([...lexicon.fauxInsightOpeners].sort())
  })

  it('matches closing-recap openers', () => {
    expect([...CLOSING_RECAP_OPENERS].sort()).toEqual([...lexicon.closingRecapOpeners].sort())
  })

  it('matches red-flag words and phrases', () => {
    expect([...RED_FLAG_WORDS].sort()).toEqual([...lexicon.redFlagWords].sort())
    expect([...RED_FLAG_PHRASES].sort()).toEqual([...lexicon.redFlagPhrases].sort())
  })
})

describe('red-flag vocabulary', () => {
  it('flags every entry as written', () => {
    for (const word of RED_FLAG_WORDS) {
      const result = scoreSlop(`The label said ${word} on Tuesday.`)
      expect(
        result.hits.some((h) => h.category === 'banned-word'),
        word
      ).toBe(true)
    }
    for (const phrase of RED_FLAG_PHRASES) {
      const result = scoreSlop(`The label said ${phrase} on Tuesday.`)
      expect(
        result.hits.some((h) => h.category === 'banned-phrase'),
        phrase
      ).toBe(true)
    }
  })

  it('does not repeat an entry from another list', () => {
    const elsewhere = new Set(
      [...SLOP_WORDS, ...BANNED_PHRASES, ...FAUX_INSIGHT_OPENERS, ...CLOSING_RECAP_OPENERS].map(
        (p) => p.toLowerCase()
      )
    )
    const repeats = [...RED_FLAG_WORDS, ...RED_FLAG_PHRASES].filter((p) => elsewhere.has(p))
    expect(repeats).toEqual([])
  })

  it('is left for the rewrite rather than deleted by the scrubber', () => {
    const draft = 'The new deal is a game changer for indie labels.'
    expect(scrubSlop(draft)).toContain('game changer')
  })
})

describe('scoreSlop, detector by detector', () => {
  it('penalises every word on the shared banned list', () => {
    // The scorer imports SLOP_WORDS from voice.ts, so this also proves the two
    // cannot drift: a word added to the prompt's list starts scoring here.
    for (const word of SLOP_WORDS) {
      const result = scoreSlop(`We should ${word} the opportunity here.`)
      expect(result.hits.some((h) => h.category === 'banned-word')).toBe(true)
    }
  })

  it('matches banned words only on a word boundary', () => {
    // "realm" is banned; "realms" of a longer word should not false-positive.
    expect(scoreSlop('Unrealistic targets again.').hits).toHaveLength(0)
  })

  it('catches the multi-word banned phrases', () => {
    expect(scoreSlop("It's worth noting that the deal closed.").hits[0].category).toBe(
      'banned-phrase'
    )
    expect(scoreSlop('At the end of the day, streaming pays badly.').hits[0].category).toBe(
      'banned-phrase'
    )
  })

  it('catches negation-assertion in its common forms', () => {
    const forms = [
      "It's not a pivot, it's a retreat.",
      'This is not about money, this is about control.',
      "They're not cutting costs, they're cutting ambition.",
    ]
    for (const form of forms) {
      expect(scoreSlop(form).hits.some((h) => h.category === 'negation-assertion')).toBe(true)
    }
  })

  it('catches negation-assertion when a dash or colon replaces the comma', () => {
    // The sample post that sat on the homepage for months. The dash form
    // scored 2, for the dash alone, while the construction the rules call the
    // most damaging tell went unrecorded.
    const forms = [
      "The real shift in AI agents isn't just model benchmarks \u2014 it's direct tool execution.",
      "The shift isn't cosmetic \u2013 it's structural.",
      "This isn't a restructure: it's a retreat.",
    ]
    for (const form of forms) {
      expect(
        scoreSlop(form).hits.some((h) => h.category === 'negation-assertion'),
        form
      ).toBe(true)
    }
  })

  it('leaves an ordinary negation alone', () => {
    const result = scoreSlop('This is not a good week for podcast staff.')
    expect(result.hits.some((h) => h.category === 'negation-assertion')).toBe(false)
  })

  it('catches the bare comma contrast (X, not Y) that shipped in the briefing email', () => {
    // The exact lead draft the owner flagged as still AI slop after merge.
    const draft =
      "Vijay Pande's shift from a $4B biotech fund to AI-native VZVC underscores a quiet revolution: biology as engineering, not discovery. Clinical trials remain costly, but open datasets could be AI's real catalyst, not proprietary silos."
    const result = scoreSlop(draft)
    const categories = result.hits.map((h) => h.category)
    expect(categories).toContain('negation-comma-contrast')
    expect(result.score).toBeGreaterThanOrEqual(4)
  })

  it('catches the comma-contrast tail (X: not Y) in the closing clause', () => {
    const result = scoreSlop('The strategy is simple: momentum, not perfection.')
    expect(result.hits.some((h) => h.category === 'negation-comma-contrast')).toBe(true)
  })

  it('does not flag a plain list or a colon summary as a comma contrast', () => {
    const clean = 'Three things: focus, timing and luck.'
    expect(scoreSlop(clean).hits.some((h) => h.category === 'negation-comma-contrast')).toBe(false)
  })

  it('catches faux-insight setups and rhetorical openers', () => {
    expect(scoreSlop("Here's the thing about Spotify.").hits[0].category).toBe('faux-insight')
    expect(
      scoreSlop('What if I told you the numbers were worse?').hits.some(
        (h) => h.category === 'rhetorical-opener'
      )
    ).toBe(true)
  })

  it('catches weasel attribution and importance puffery', () => {
    expect(scoreSlop('Experts agree the model is broken.').hits[0].category).toBe(
      'weasel-attribution'
    )
    expect(scoreSlop('This marks a pivotal moment for the industry.').hits[0].category).toBe(
      'importance-puffery'
    )
  })

  it('catches connector dashes but not numeric ranges', () => {
    expect(scoreSlop('Spotify cut the team — again.').hits[0].category).toBe('connector-dash')
    expect(scoreSlop('Revenue fell across 2023–2024.').hits).toHaveLength(0)
  })

  it('catches a staccato tricolon', () => {
    expect(
      scoreSlop('Fast. Focused. Relentless.').hits.some((h) => h.category === 'tricolon')
    ).toBe(true)
  })

  it('catches a closing recap', () => {
    expect(
      scoreSlop('The team is gone.\nIn short, podcasting was never the plan.').hits.some(
        (h) => h.category === 'closing-recap'
      )
    ).toBe(true)
  })
})

describe('uniform rhythm', () => {
  it('flags sentences that are all the same length', () => {
    const flat = [
      'The label signed a new artist today.',
      'The artist released a single last week.',
      'The single reached the playlist on Friday.',
      'The playlist added another track on Monday.',
    ].join(' ')
    expect(scoreSlop(flat).hits.some((h) => h.category === 'uniform-rhythm')).toBe(true)
  })

  it('leaves genuinely varied writing alone', () => {
    const varied =
      'Spotify cut the podcast team. This is the same company that spent three years and a reported billion dollars telling everyone podcasting was the future of audio, right up until the quarter it stopped being convenient. Now it is gone. Watch what they do next.'
    expect(scoreSlop(varied).hits.some((h) => h.category === 'uniform-rhythm')).toBe(false)
  })

  it('exempts posts too short to measure, so a single tweet is not scored on noise', () => {
    const twoSentences = 'Spotify cut the team. That tells you plenty.'
    expect(scoreSlop(twoSentences).hits.some((h) => h.category === 'uniform-rhythm')).toBe(false)
  })
})

describe('scoring shape', () => {
  it('scores clean text at zero', () => {
    const result = scoreSlop('Spotify cut its podcast team. Pitch the orphaned shows on Monday.')
    expect(result.score).toBe(0)
    expect(result.density).toBe(0)
    expect(describeSlop(result)).toBe('clean')
  })

  it('handles empty input without dividing by zero', () => {
    expect(scoreSlop('')).toMatchObject({ score: 0, density: 0, wordCount: 0 })
  })

  it('reports density per 100 words so long and short posts compare fairly', () => {
    const short = scoreSlop('We must leverage this.')
    const padded = scoreSlop(`We must leverage this. ${'word '.repeat(100)}`)
    expect(short.score).toBe(padded.score)
    expect(padded.density).toBeLessThan(short.density)
  })

  it('summarises hits by category', () => {
    const result = scoreSlop('We leverage and delve into the realm.')
    expect(describeSlop(result)).toContain('banned-word×3')
  })
})

describe('countHedges', () => {
  it('counts hedging phrases', () => {
    expect(countHedges('Arguably this is, perhaps, a bit of a retreat.')).toBe(3)
  })

  it('is zero for a firm statement', () => {
    expect(countHedges('Spotify gave up on podcasting. They just will not say so.')).toBe(0)
  })

  it('is kept out of the slop score, since hedging is correct at low heat', () => {
    expect(scoreSlop('Arguably, perhaps this is a retreat.').score).toBe(0)
  })
})

describe('scoreStance', () => {
  const report =
    'Spotify said it will cut around 200 roles. The company announced the restructure on Monday. According to the filing, spending moves to video. However, independent producers keep distribution for now.'
  // Varied sentence length on purpose: a metronomic take trips uniform-rhythm,
  // which would confuse what this block is trying to measure.
  const take =
    'I pitched that team for four years. You will never get a warm contact there again, and nobody inside the company is going to say out loud that the commissioning relationships walked out of the building with them. Gone. This is the week the video pivot stopped being a rumour.'

  it('scores a committed take above a straight report', () => {
    expect(scoreStance(take).net).toBeGreaterThan(scoreStance(report).net)
  })

  it('counts reported speech and both-sides connectives as detachment', () => {
    const result = scoreStance(report)
    expect(result.detached).toBeGreaterThan(0)
    expect(result.net).toBeLessThan(0)
  })

  it('counts first person, direct address and absolutes as assertion', () => {
    const result = scoreStance(take)
    expect(result.assertive).toBeGreaterThan(0)
    expect(result.net).toBeGreaterThan(0)
  })

  it('counts a sentence-initial declarative claim', () => {
    expect(scoreStance('This is the end of that strategy.').assertive).toBeGreaterThan(0)
  })

  it('normalises per 100 words so length does not skew it', () => {
    const padded = `${take} ${'filler '.repeat(200)}`
    expect(scoreStance(padded).net).toBeLessThan(scoreStance(take).net)
  })

  it('handles empty input', () => {
    expect(scoreStance('')).toEqual({ assertive: 0, detached: 0, net: 0 })
  })

  it('is independent of the slop score', () => {
    // A firm stance must not itself be penalised as slop, or the heat dial
    // would be fighting the humanise dial.
    expect(scoreSlop(take).score).toBe(0)
  })
})

describe('sentenceLengthCV', () => {
  it('is near zero for metronomic writing', () => {
    const flat = [
      'The label signed a new artist today.',
      'The artist released a single last week.',
      'The single reached the playlist on Friday.',
      'The playlist added another track on Monday.',
    ].join(' ')
    expect(sentenceLengthCV(flat)).toBeLessThan(0.2)
  })

  it('rises with genuinely varied sentence length', () => {
    const varied =
      'Spotify cut the podcast team. This is the same company that spent three years and a reported billion dollars telling everyone podcasting was the future of audio, right up until the quarter it stopped being convenient. Now it is gone. Watch what they do next.'
    expect(sentenceLengthCV(varied)).toBeGreaterThan(0.5)
  })

  it('agrees with the uniform-rhythm detector at the threshold', () => {
    const flat = [
      'The label signed a new artist today.',
      'The artist released a single last week.',
      'The single reached the playlist on Friday.',
      'The playlist added another track on Monday.',
    ].join(' ')
    const trips = scoreSlop(flat).hits.some((h) => h.category === 'uniform-rhythm')
    expect(trips).toBe(sentenceLengthCV(flat) < 0.3)
  })

  it('is zero for text too short to have a rhythm', () => {
    expect(sentenceLengthCV('Spotify cut the team. Plenty said there.')).toBe(0)
    expect(sentenceLengthCV('')).toBe(0)
  })
})

describe('splitSentences', () => {
  it('splits on terminators and newlines', () => {
    expect(splitSentences('One. Two! Three?\nFour')).toEqual(['One.', 'Two!', 'Three?', 'Four'])
  })

  it('returns nothing for empty input', () => {
    expect(splitSentences('   ')).toEqual([])
  })
})

/**
 * The corpus check. Individual detectors can each be right while the scorer as
 * a whole still fails to separate good writing from bad, which is the only
 * thing it exists to do.
 */
describe('fixture corpus separation', () => {
  it.each(CLEAN_POSTS)('scores the clean post "$id" at zero', ({ post }) => {
    const result = scoreSlop(post)
    expect(result.score, `unexpected hits: ${JSON.stringify(result.hits, null, 2)}`).toBe(0)
  })

  it.each(SLOPPY_POSTS)('flags the sloppy post "$id"', ({ post, expectCategory }) => {
    const result = scoreSlop(post)
    expect(result.score).toBeGreaterThan(0)
    expect(result.hits.map((h) => h.category)).toContain(expectCategory)
  })

  it('separates the two corpora with no overlap in density', () => {
    const cleanWorst = Math.max(...CLEAN_POSTS.map((c) => scoreSlop(c.post).density))
    const sloppyBest = Math.min(...SLOPPY_POSTS.map((c) => scoreSlop(c.post).density))
    expect(cleanWorst).toBeLessThan(sloppyBest)
  })
})

describe('isEngagementBaitClosing', () => {
  it('matches the comment-farming family', () => {
    for (const closer of [
      'What do you think?',
      "Who'd you bet on?",
      'Thoughts?',
      'Am I wrong?',
      'How would you handle it?',
    ]) {
      expect(isEngagementBaitClosing(`Spotify cut the team. ${closer}`), closer).toBe(true)
    }
  })

  it('does not match a closing question the rules genuinely allow', () => {
    expect(
      isEngagementBaitClosing('Spotify cut the team. Nobody has said where the budget went.')
    ).toBe(false)
    expect(
      isEngagementBaitClosing('Spotify cut the team. Is anyone still commissioning podcasts there?')
    ).toBe(false)
  })

  it('does not match a post that is only a question', () => {
    expect(isEngagementBaitClosing('What do you think?')).toBe(false)
  })

  it('is a strict subset of what the scorer flags as engagement bait', () => {
    // The scorer flags every closing question so the eval can count them; this
    // is the narrower set it is safe to delete without asking a model.
    const post = 'Spotify cut the team. Is anyone still commissioning podcasts there?'
    expect(scoreSlop(post).hits.some((h) => h.category === 'engagement-bait')).toBe(true)
    expect(isEngagementBaitClosing(post)).toBe(false)
  })
})

/**
 * The apostrophe blind spot.
 *
 * Every negation regex was written with a straight apostrophe, so real output
 * using U+2019 walked past the detector the rules call the most important one.
 * The live eval scored 82% of drafts clean partly on the back of this.
 */
describe('curly apostrophes', () => {
  const straight = "But the real shift isn't about algorithms, it's about attention spans."
  const curly = 'But the real shift isn\u2019t about algorithms, it\u2019s about attention spans.'

  it('catches the negation-assertion either way round', () => {
    for (const [label, text] of [
      ['straight', straight],
      ['curly', curly],
    ] as const) {
      expect(
        scoreSlop(text).hits.some((h) => h.category === 'negation-assertion'),
        `${label} apostrophe should be detected`
      ).toBe(true)
    }
  })

  it('scores both forms identically', () => {
    expect(scoreSlop(curly).score).toBe(scoreSlop(straight).score)
  })

  it("quotes the writer's own apostrophe back in the evidence", () => {
    // The evidence goes into the repair prompt. A quotation the model cannot
    // find in its own draft is worse than no quotation at all.
    const hit = scoreSlop(curly).hits.find((h) => h.category === 'negation-assertion')
    expect(hit?.evidence).toContain('\u2019')
    expect(hit?.evidence).not.toContain("isn't")
  })

  it('folds the three apostrophe characters and leaves everything else alone', () => {
    expect(foldApostrophes('isn\u2019t \u2018quoted\u2019 caf\u00e9')).toBe(
      "isn't 'quoted' caf\u00e9"
    )
    expect(foldApostrophes('already straight')).toBe('already straight')
  })
})

describe('the detectors added from live output', () => {
  it('catches "not X, but Y"', () => {
    const result = scoreSlop(
      'That is the real bottleneck, not another feature set, but making it affordable.'
    )
    expect(result.hits.map((h) => h.category)).toContain('negation-correction')
  })

  it('catches the same word opening three items', () => {
    const result = scoreSlop(
      'Cheaper agents mean more experiments, more failures, more weird tools.'
    )
    expect(result.hits.map((h) => h.category)).toContain('anaphoric-triple')
  })

  it('leaves a pair alone, since two is ordinary writing', () => {
    const result = scoreSlop('Cheaper agents mean more experiments and more failures.')
    expect(result.hits.map((h) => h.category)).not.toContain('anaphoric-triple')
  })

  it('leaves a list whose items differ alone', () => {
    // "No A&R, no budget, just the right moment" is a real sentence from live
    // output and only repeats twice, so it must not trip.
    const result = scoreSlop('No A&R, no budget, just the right moment.')
    expect(result.hits.map((h) => h.category)).not.toContain('anaphoric-triple')
  })

  it('catches a question answered by its own one-word fragment', () => {
    const result = scoreSlop(
      'The ones running stale formulas with stock vocals? Gone. Others survive.'
    )
    expect(result.hits.map((h) => h.category)).toContain('question-fragment')
  })

  it('catches the manufactured binary', () => {
    for (const closer of ['No in-between.', 'No middle ground.', 'No half measures.']) {
      const result = scoreSlop(`Radio is about to get boring or interesting. ${closer}`)
      expect(
        result.hits.map((h) => h.category),
        closer
      ).toContain('false-dichotomy')
    }
  })

  it('catches the negation-assertion in the future tense', () => {
    const result = scoreSlop("AI jingle tools won't kill composers. They'll expose the hacks.")
    expect(result.hits.map((h) => h.category)).toContain('negation-assertion')
  })

  it('catches the weary dismissal used as a hook', () => {
    const result = scoreSlop('Another AI agent framework? Yawn. This one is cheaper though.')
    expect(result.hits.map((h) => h.category)).toContain('rhetorical-opener')
  })

  it('catches the listicle preamble and the significance announcement', () => {
    expect(scoreSlop("AI will expose the hacks. Here's why:").hits[0].category).toBe('faux-insight')
    expect(scoreSlop("That's the real story here.").hits[0].category).toBe('faux-insight')
  })

  it('still leaves the clean corpus untouched', () => {
    // The point of adding detectors is catching more slop, not catching more.
    for (const c of CLEAN_POSTS) {
      expect(scoreSlop(c.post).score, `${c.id} should stay clean`).toBe(0)
    }
  })
})
