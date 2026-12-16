/**
 * A deterministic slop scorer.
 *
 * `ANTI_SLOP_RULES` tells the model what not to do. Nothing until now checked
 * whether it listened, so "the output still reads as AI" was only ever a
 * judgement call. This measures it.
 *
 * The banned-word list is imported from `voice.ts` rather than restated, so the
 * rulebook and its measurement cannot drift apart — adding a word to
 * `SLOP_WORDS` starts penalising it here on the same commit.
 *
 * Deliberately conservative. Every detector here fires on a tell that the house
 * rules explicitly ban, so a hit is a rule violation rather than a matter of
 * taste. Things a human might dislike but the rules permit are left alone: the
 * score is meant to be evidence, not an opinion.
 *
 * Known gap, left open on purpose: the portentous closing generality, e.g.
 * "San Francisco's playing the long game." It is real slop and it turns up in
 * live output, but it is a judgement about whether a sentence says anything,
 * not a rule anyone stated. Any regex broad enough to catch it also catches
 * legitimate closers, so it stays a job for a human or the refine controls.
 *
 * Pure and model-free, so it runs in CI for nothing. Every generation is scored
 * in `lib/generate.ts`, where a draft that trips a detector goes back for one
 * rewrite (`lib/slop-repair.ts`). Also used by the fixture tests and by
 * `apps/web/eval/dials.eval.ts`.
 */

import { SLOP_WORDS } from './voice'
import { RED_FLAG_PHRASES, RED_FLAG_WORDS } from './slop-red-flags'

export type SlopCategory =
  | 'banned-word'
  | 'banned-phrase'
  | 'negation-assertion'
  | 'faux-insight'
  | 'rhetorical-opener'
  | 'weasel-attribution'
  | 'importance-puffery'
  | 'negation-correction'
  | 'negation-comma-contrast'
  | 'connector-dash'
  | 'tricolon'
  | 'anaphoric-triple'
  | 'question-fragment'
  | 'false-dichotomy'
  | 'closing-recap'
  | 'engagement-bait'
  | 'uniform-rhythm'
  /** Model-judged, from `substance-check.ts`. Never produced by `scoreSlop` itself. */
  | 'empty-sentence'

export interface SlopHit {
  category: SlopCategory
  /** The offending text, trimmed to something readable in a report. */
  evidence: string
  /** How much this adds to the score. Higher is worse. */
  weight: number
}

export interface SlopResult {
  /** Total penalty. 0 is clean; there is no upper bound. */
  score: number
  /** Penalty per 100 words, so long and short posts compare fairly. */
  density: number
  hits: SlopHit[]
  wordCount: number
}

/**
 * Phrases the rules ban by name but that are not single words, so they cannot
 * live in SLOP_WORDS (which is also used to build a comma-joined prompt list).
 */
/** Exported so the deterministic scrubber strips the same phrases the scorer flags. */
export const BANNED_PHRASES: readonly string[] = [
  "it's worth noting",
  'it is worth noting',
  'at the end of the day',
  'when it comes to',
  "in today's world",
  "in today's fast-paced world",
  "let's dive in",
  'in conclusion',
  'needless to say',
  'that being said',
]

/**
 * Faux-insight openers. Shared with the scrubber, which deletes them rather
 * than asking a model to rewrite. Kept in sync with scripts/slop/lexicon.json
 * by the lexicon parity test.
 */
export const FAUX_INSIGHT_OPENERS: readonly string[] = [
  'what most people get wrong',
  "here's the thing",
  'here is the thing',
  "here's the kicker",
  'the truth is',
  'let that sink in',
  'plot twist',
  // Concessive throat-clearing: announces candour instead of just being candid.
  "let's be honest",
  'let us be honest',
  "let's be clear",
  'make no mistake',
  "let's be real",
  'the reality is',
  'here is what',
  "here's what nobody",
  // Listicle preamble: promises the reasoning instead of starting it.
  "here's why",
  'here is why',
  // Announces which fact matters rather than letting the fact show it. Turned
  // up in two unrelated live generations on the same day.
  "that's the real",
  'that is the real',
  // Live LinkedIn 31 Aug 2026 shipped with these and the shorter list missed them.
  "here's the truth",
  'here is the truth',
  "here's what no one",
  'here is what no one',
]

/** Sentence-initial recap openers the scrubber deletes wholesale. */
export const CLOSING_RECAP_OPENERS: readonly string[] = [
  'in short',
  'to sum up',
  'to summarise',
  'to summarize',
  'the bottom line',
  'tldr',
  'tl;dr',
  'in summary',
]

const WEASEL_ATTRIBUTION: readonly string[] = [
  'experts agree',
  'studies show',
  'research shows',
  'many believe',
  'it is widely known',
  "it's widely known",
  'sources say',
]

const IMPORTANCE_PUFFERY: readonly string[] = [
  'pivotal moment',
  'plays a vital role',
  'plays a crucial role',
  'cannot be overstated',
  "can't be overstated",
  'marks a turning point',
  'serves as a hub',
  'a stark reminder',
]

/**
 * "It's not X, it's Y" — the construction the house rules ban and the one that
 * survives most stubbornly in real output.
 *
 * Three patterns because it mutates. The original only matched a pronoun
 * subject, which caught "It's not just Kneecap, it's..." while missing
 * "Qwen3.8-Max isn't raising the bar, it's flattening it" and "Real coding
 * isn't about generating lines faster, it's about solving problems" — the same
 * tic with a noun in front, and by far the more common form.
 */

/**
 * Any subject: "<something> isn't X, it's/that's Y".
 *
 * The separator is a comma, an em/en dash or a colon. It was a comma alone
 * until a homepage sample post read "The real shift in AI agents isn't just
 * model benchmarks \u2014 it's direct tool execution" and scored 2, for the dash,
 * with the construction the rules call the most damaging tell going unnoticed.
 * Swapping the punctuation does not change the move, so neither should the
 * score.
 */
const NEGATION_ASSERTION_CLASSIC =
  /\b(?:is|are|was|were|'s|'re)\s*n[o']t\s+(?:just\s+)?[^.!?;]{2,70}[,\u2013\u2014:]\s*(?:it|this|that|these|those|they|he|she|we|you)(?:'s|'re|\s+is|\s+are|\s+was|\s+were)\b/gi

/** Reversed tail: "<X> isn't news, <Y> kind of is." */
const NEGATION_ASSERTION_REVERSED =
  /\b(?:is|are|was|were|'s|'re)\s*n[o']t\s+[^.!?;]{2,70},\s*[^.!?;]{2,70}\b(?:is|are|was|were)\s*[.!?]/gi

/**
 * Split across a full stop: "It's not some triumphant comeback narrative. It's
 * just a musician figuring out how to keep going."
 *
 * The restart must reuse the same subject stem (It/We/This/…) so ordinary
 * consecutive sentences ("The deal is not closed yet. We're waiting on legal.")
 * are not swept up. An intensifier is no longer required: the Astra tweet of
 * 4 Sep 2026 ("We're not chatting with a bot anymore. We're hiring one.")
 * scored clean under the old rule and shipped.
 *
 * Stem and clitic are separate groups so `\1` is `We`/`It`, not `We're`/`It's`,
 * and the restart can attach `'re`/`'s`/` is` cleanly.
 */
const NEGATION_ASSERTION_SPLIT =
  /\b((?:It|This|That|We|They|He|She|You))('s|'re)?\s+(?:is|are|was|were)?\s*n(?:ot|'t)\s+[^.!?]{2,80}[.!?]\s+\1(?:'s|'re|\s+is|\s+are)\b/gi

/**
 * The same tic in the future tense: "won't kill composers. They'll expose the
 * hacks." The three patterns above only cover is/are/was/were, so every modal
 * form of the construction walked straight through.
 */
const NEGATION_ASSERTION_MODAL =
  /\b(?:won'?t|will not|can'?t|cannot|doesn'?t|don'?t)\s+[^.!?;]{2,70}[.!?;,]\s*(?:it|this|that|these|those|they|he|she|we|you)(?:'ll|'d|\s+will|\s+would|\s+can)\b/gi

/**
 * "X, not Y, but Z" — the correction shape. A cousin of negation-assertion
 * rather than the same thing: it defines by contrast in one clause instead of
 * across two, so it needs its own pattern and its own category.
 */
const NEGATION_CORRECTION = /\bnot\s+[^.!?;]{2,60},\s*but\s+[^.!?;]{2,60}/gi

/**
 * "X as engineering, not discovery" / "the real catalyst, not proprietary
 * silos" — a bare comma or colon contrast with no "but" and no pronoun
 * restart. NEGATION_CORRECTION requires "but" and NEGATION_ASSERTION_*
 * require a "it's/that's" restart, so the passive comma form — by far the
 * most common in model output — walked past everything. Weighted with its
 * cousins because it is the same move: defining a thing by what it is not.
 */
const NEGATION_COMMA_CONTRAST = /(?:,|:)\s+not\s+[a-z][^.!?;]{2,60}/gi

/**
 * The same word opening three comma-separated items: "more experiments, more
 * failures, more weird little tools". {@link TRICOLON} only catches the
 * three-sentence form, so the far commoner in-sentence version was free.
 *
 * Three is the threshold on purpose. Two is a pair, which is ordinary writing.
 */
const ANAPHORIC_TRIPLE = /\b(\w+)\s+[^,.!?;]{1,40},\s*\1\s+[^,.!?;]{1,40},\s*\1\s+/gi

/**
 * A question answered by its own one-or-two-word fragment: "The ones running
 * stale formulas with stock vocals? Gone."
 */
const QUESTION_FRAGMENT = /\?\s+([A-Z][a-z]*(?:\s+[a-z]+)?)\.(?:\s|$)/g

/**
 * The manufactured binary: "very boring or very interesting. No in-between."
 * Matched on the disclaimer rather than the two options, because the options
 * are ordinary prose and the disclaimer is what makes it a pose.
 */
const FALSE_DICHOTOMY = /\bno\s+(?:in[- ]between|middle ground|halfway|half measures)\b/gi

/** A question used as a run-up rather than a genuine ask. */
const RHETORICAL_OPENER =
  /(?:^|\n)\s*(?:what if i told you|ever wonder(?:ed)?|have you ever|sound familiar|why does this matter|what does this mean)\b[^\n]*/gi

/** The weary dismissal used as a hook: "Another AI agent framework? Yawn." */
const DISMISSIVE_OPENER =
  /(?:^|\n)\s*another\s+[^.!?\n]{2,60}\?\s*(?:yawn|meh|shrug|sure|great|cool|groundbreaking)\b/gi

/** Em and en dashes joining clauses. Ranges between digits are real typography. */
const CONNECTOR_DASH = /(?<!\d\s?)[–—](?!\s?\d)/g

/**
 * Three parallel fragments in a row: "Fast. Focused. Relentless." Requires all
 * three to be short and verbless-looking, so ordinary short sentences in a row
 * are not punished.
 */
const TRICOLON =
  /(?:^|[.!?\n]\s)((?:[A-Z][a-z]+(?:\s[a-z]+){0,2}\.\s){2}[A-Z][a-z]+(?:\s[a-z]+){0,2}\.)/g

const CLOSING_RECAP =
  /(?:^|\n)\s*(?:in short|to sum up|to summarise|to summarize|the bottom line|tl;?dr|in summary)\b[^\n]*/gi

export interface ScoreSlopOptions {
  /** Profile avoid_words — scored as banned-word hits when present. */
  avoidWords?: readonly string[]
}

/**
 * Comment-farming openers on a closing question. Kept separate from the
 * end-on-a-question check so an ordinary closing question scores lower than one
 * of these, which exist purely to manufacture engagement.
 */
const ENGAGEMENT_OPENERS =
  /^(?:what|how|who|which|where|when)(?:'s|\s+do|\s+would|\s+d'you|\s+would you|\s+do you|\s+are you|\s+did you|'d you)\b|^(?:thoughts|agree|am i wrong|change my mind)\b/i

export const SLOP_WEIGHTS: Record<SlopCategory, number> = {
  'banned-word': 3,
  'banned-phrase': 3,
  'negation-assertion': 4,
  'faux-insight': 3,
  'rhetorical-opener': 3,
  'weasel-attribution': 3,
  'importance-puffery': 3,
  'negation-correction': 4,
  'negation-comma-contrast': 4,
  'connector-dash': 2,
  tricolon: 4,
  'anaphoric-triple': 4,
  'question-fragment': 3,
  'false-dichotomy': 3,
  'closing-recap': 3,
  'engagement-bait': 4,
  'uniform-rhythm': 4,
  'empty-sentence': 4,
}

/**
 * The post ends on a question aimed at farming replies.
 *
 * Weighted as heavily as the worst lexical tells because it is the single most
 * recognisable "written by AI for LinkedIn" signature, and because it was being
 * *requested* by the format briefs in formats.ts until this was caught.
 */
function engagementBaitHit(text: string): SlopHit | null {
  const sentences = splitSentences(text)
  const last = sentences[sentences.length - 1]
  if (!last || !last.endsWith('?')) return null

  // A one-line post that is simply a question is a rhetorical device in its own
  // right, not a bolted-on call to action.
  if (sentences.length < 2) return null

  return {
    category: 'engagement-bait',
    evidence: last.slice(0, 80),
    weight: ENGAGEMENT_OPENERS.test(last) ? SLOP_WEIGHTS['engagement-bait'] : 3,
  }
}

/**
 * The post ends on a comment-farming question specifically, rather than on any
 * question at all.
 *
 * Narrower than {@link engagementBaitHit} on purpose. That one flags every
 * closing question so the eval can count them; this one is the subset it is
 * safe to delete without a model, which is what `stripTrailingEngagementBait`
 * needs. A closing question the rules genuinely permit does not match.
 */
export function isEngagementBaitClosing(text: string): boolean {
  const sentences = splitSentences(text)
  const last = sentences[sentences.length - 1]
  if (!last || !last.endsWith('?') || sentences.length < 2) return false
  return ENGAGEMENT_OPENERS.test(last)
}

/**
 * Curly apostrophes folded to straight ones.
 *
 * Every detector below was written with a straight apostrophe, so a draft
 * reading "the real shift isn\u2019t about algorithms, it\u2019s about attention spans"
 * walked past the negation-assertion check untouched: the tell the rules call
 * the most common one, invisible because of a single character. `enforceStyleRules`
 * normalises dashes and emoji but never apostrophes, so nothing upstream caught
 * it either, and the live eval scored 82% of real drafts clean partly on this.
 *
 * Folding once here fixes every present and future detector at the same time.
 * The replacement is one character for one character, so offsets still line up
 * with the original and `evidence` can be sliced from the text the user wrote.
 */
const TYPOGRAPHIC_APOSTROPHE = /[\u2018\u2019\u02BC]/g

export function foldApostrophes(text: string): string {
  return text.replace(TYPOGRAPHIC_APOSTROPHE, "'")
}

/** Word-boundary match for a literal phrase, case-insensitive. */
function literalMatches(text: string, phrase: string): string[] {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`\\b${escaped}\\b`, 'gi')
  return text.match(pattern) ?? []
}

function collect(
  text: string,
  phrases: readonly string[],
  category: SlopCategory,
  hits: SlopHit[]
): void {
  for (const phrase of phrases) {
    for (const match of literalMatches(text, phrase)) {
      hits.push({ category, evidence: match.trim(), weight: SLOP_WEIGHTS[category] })
    }
  }
}

function collectPattern(
  haystack: string,
  original: string,
  pattern: RegExp,
  category: SlopCategory,
  hits: SlopHit[]
): void {
  for (const match of haystack.matchAll(pattern)) {
    // Quote what the writer actually wrote, not the folded copy: the evidence
    // string is handed back to the model in the repair prompt, and a quotation
    // it cannot find in its own draft is worse than useless.
    const evidence =
      match.index === undefined
        ? match[0]
        : original.slice(match.index, match.index + match[0].length)
    hits.push({
      category,
      evidence: evidence.trim().slice(0, 80),
      weight: SLOP_WEIGHTS[category],
    })
  }
}

/** Sentences, roughly. Good enough for a rhythm measure. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

/**
 * Uniform sentence length is the quietest AI tell and the one the humanise dial
 * exists to fix. Measured as the coefficient of variation of sentence length:
 * below 0.3 means every sentence is nearly the same size, which no human writes
 * by accident.
 *
 * Needs at least four sentences to mean anything, so single tweets are exempt
 * rather than being scored on noise.
 */
const MIN_SENTENCES_FOR_RHYTHM = 4
const UNIFORM_CV_THRESHOLD = 0.3

/**
 * Coefficient of variation of sentence length: standard deviation over mean.
 *
 * This is the continuous measure behind the binary `uniform-rhythm` detector,
 * exported because it is the only thing that directly measures what the
 * humanise dial asks for — "vary sentence length hard, put a five-word sentence
 * next to a twenty-five-word one". Counting banned words tells you nothing
 * about rhythm.
 *
 * Returns 0 for text too short to have a rhythm worth measuring.
 */
export function sentenceLengthCV(text: string): number {
  const sentences = splitSentences(text)
  if (sentences.length < MIN_SENTENCES_FOR_RHYTHM) return 0

  const lengths = sentences.map(wordsIn)
  const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length
  if (mean === 0) return 0

  const variance = lengths.reduce((sum, n) => sum + (n - mean) ** 2, 0) / lengths.length
  return Math.sqrt(variance) / mean
}

function rhythmHit(sentences: string[]): SlopHit | null {
  if (sentences.length < MIN_SENTENCES_FOR_RHYTHM) return null

  const lengths = sentences.map(wordsIn)
  const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length
  if (mean === 0) return null

  const variance = lengths.reduce((sum, n) => sum + (n - mean) ** 2, 0) / lengths.length
  const cv = Math.sqrt(variance) / mean
  if (cv >= UNIFORM_CV_THRESHOLD) return null

  return {
    category: 'uniform-rhythm',
    evidence: `${sentences.length} sentences averaging ${mean.toFixed(1)} words, variation ${cv.toFixed(2)}`,
    weight: SLOP_WEIGHTS['uniform-rhythm'],
  }
}

function collectVocabularyHits(
  folded: string,
  avoidWords: readonly string[] | undefined,
  hits: SlopHit[]
): void {
  collect(folded, SLOP_WORDS, 'banned-word', hits)
  collect(folded, BANNED_PHRASES, 'banned-phrase', hits)
  collect(folded, FAUX_INSIGHT_OPENERS, 'faux-insight', hits)
  collect(folded, WEASEL_ATTRIBUTION, 'weasel-attribution', hits)
  collect(folded, IMPORTANCE_PUFFERY, 'importance-puffery', hits)
  // After the house lists, so "pivotal moment" reports as puffery first.
  collect(folded, RED_FLAG_WORDS, 'banned-word', hits)
  collect(folded, RED_FLAG_PHRASES, 'banned-phrase', hits)
  if (!avoidWords?.length) return
  collect(folded, avoidWords.map((word) => word.trim()).filter(Boolean), 'banned-word', hits)
}

function collectNegationHits(folded: string, original: string, hits: SlopHit[]): void {
  const seen = new Set<number>()
  const patterns = [
    NEGATION_ASSERTION_CLASSIC,
    NEGATION_ASSERTION_REVERSED,
    NEGATION_ASSERTION_SPLIT,
    NEGATION_ASSERTION_MODAL,
  ]
  for (const pattern of patterns) {
    for (const match of folded.matchAll(pattern)) {
      if (match.index === undefined || seen.has(match.index)) continue
      seen.add(match.index)
      hits.push({
        category: 'negation-assertion',
        evidence: original
          .slice(match.index, match.index + match[0].length)
          .trim()
          .slice(0, 80),
        weight: SLOP_WEIGHTS['negation-assertion'],
      })
    }
  }
}

function collectPatternHits(folded: string, original: string, hits: SlopHit[]): void {
  const patterns: Array<[RegExp, SlopCategory]> = [
    [NEGATION_CORRECTION, 'negation-correction'],
    [NEGATION_COMMA_CONTRAST, 'negation-comma-contrast'],
    [RHETORICAL_OPENER, 'rhetorical-opener'],
    [DISMISSIVE_OPENER, 'rhetorical-opener'],
    [CONNECTOR_DASH, 'connector-dash'],
    [TRICOLON, 'tricolon'],
    [ANAPHORIC_TRIPLE, 'anaphoric-triple'],
    [QUESTION_FRAGMENT, 'question-fragment'],
    [FALSE_DICHOTOMY, 'false-dichotomy'],
    [CLOSING_RECAP, 'closing-recap'],
  ]
  for (const [pattern, category] of patterns) {
    collectPattern(folded, original, pattern, category, hits)
  }
}

function collectOptionalHit(hit: SlopHit | null, hits: SlopHit[]): void {
  if (hit) hits.push(hit)
}

/** Scores a Jack. Higher is more slop. */
export function scoreSlop(text: string, options: ScoreSlopOptions = {}): SlopResult {
  const hits: SlopHit[] = []

  // Every detector runs against the folded copy so a curly apostrophe cannot
  // hide a tell. Offsets are unchanged, so evidence still quotes the original.
  const folded = foldApostrophes(text)

  collectVocabularyHits(folded, options.avoidWords, hits)
  collectNegationHits(folded, text, hits)
  collectPatternHits(folded, text, hits)
  collectOptionalHit(engagementBaitHit(folded), hits)
  collectOptionalHit(rhythmHit(splitSentences(folded)), hits)

  const score = hits.reduce((sum, h) => sum + h.weight, 0)
  const wordCount = wordsIn(text)

  return {
    score,
    density: wordCount ? (score / wordCount) * 100 : 0,
    hits,
    wordCount,
  }
}

/**
 * Hedges — the words that drain a position of conviction. Not scored as slop,
 * because a low-heat post is *supposed* to be measured and hedging there is
 * correct. Counted separately so the dial eval has a deterministic way to check
 * that raising heat actually produces a firmer stance rather than just a
 * differently-worded one.
 */
export const HEDGES: readonly string[] = [
  'arguably',
  'perhaps',
  'possibly',
  'it could be said',
  'to be fair',
  'in my opinion',
  'i think',
  'somewhat',
  'a bit of a',
  'kind of',
  'sort of',
  'it seems',
  'seemingly',
  'more or less',
  'to some extent',
  'if anything',
]

/** How many hedging phrases a post leans on. Lower is a firmer stance. */
export function countHedges(text: string): number {
  return HEDGES.reduce((total, hedge) => total + literalMatches(text, hedge).length, 0)
}

/**
 * Stance markers — the fingerprints of a writer taking a side.
 *
 * Hedge counting turned out to be useless for separating heat levels, because
 * HOUSE_EDITORIAL_STANDARDS already bans hedging at every level, so there was
 * nothing left to measure. This counts what a committed post *does* rather than
 * what a cautious one avoids.
 */
const ASSERTIVE_MARKERS: readonly string[] = [
  // Owning the claim.
  'i',
  'my',
  "i'd",
  "i've",
  "i'm",
  // Talking to the reader rather than about the subject.
  'you',
  'your',
  "you're",
  // Absolutes: a writer with a position deals in them, a reporter does not.
  'never',
  'always',
  'nobody',
  'no one',
  'everyone',
  'nothing',
  'worst',
  'best',
  'every time',
]

/**
 * Detachment markers — reported speech and both-sides connectives. A straight
 * report is built from these; a hot take should barely use them.
 */
const DETACHED_MARKERS: readonly string[] = [
  'said',
  'says',
  'announced',
  'reported',
  'confirmed',
  'stated',
  'according to',
  'however',
  'on the other hand',
  'that said',
  'meanwhile',
  'although',
  'is expected to',
  'is set to',
]

/** Sentence-initial declarative claims: "This is the...", "That's what...". */
const ASSERTIVE_OPENER = /(?:^|[.!?\n]\s)(?:this|that|it)(?:'s|\s+is|\s+isn't|\s+was)\s+/gi

export interface StanceResult {
  /** Assertive markers per 100 words. */
  assertive: number
  /** Detachment markers per 100 words. */
  detached: number
  /** assertive − detached. Higher means a firmer position. */
  net: number
}

/**
 * Measures how far a post commits to a position, normalised per 100 words so a
 * long post and a short one compare fairly.
 */
export function scoreStance(text: string): StanceResult {
  const words = text.split(/\s+/).filter(Boolean).length
  if (!words) return { assertive: 0, detached: 0, net: 0 }

  const assertiveHits =
    ASSERTIVE_MARKERS.reduce((total, m) => total + literalMatches(text, m).length, 0) +
    [...text.matchAll(ASSERTIVE_OPENER)].length
  const detachedHits = DETACHED_MARKERS.reduce(
    (total, m) => total + literalMatches(text, m).length,
    0
  )

  const per100 = (n: number) => (n / words) * 100
  const assertive = per100(assertiveHits)
  const detached = per100(detachedHits)

  return { assertive, detached, net: assertive - detached }
}

/** A one-line summary of what a post was penalised for, for eval reports. */
export function describeSlop(result: SlopResult): string {
  if (!result.hits.length) return 'clean'
  const counts = new Map<SlopCategory, number>()
  for (const hit of result.hits) {
    counts.set(hit.category, (counts.get(hit.category) ?? 0) + 1)
  }
  return [...counts.entries()].map(([category, n]) => `${category}×${n}`).join(', ')
}
