/**
 * Substance check: the model-judged half of the slop gate.
 *
 * `scoreSlop` catches word slop: banned vocabulary and sentence shapes. It
 * cannot catch the sentence that sounds weighty and says nothing ("San
 * Francisco's playing the long game."), which is why the August eval had the
 * scorer calling 82% of real drafts clean while a human called most of them
 * slop. Any regex broad enough to catch that sentence also catches honest
 * closers, so this asks a model instead.
 *
 * The judge only names sentences. It never rewrites, so its reply cannot leak
 * into a post, and a sentence it names is kept only when it appears verbatim in
 * the draft. Flagged sentences become ordinary `SlopHit`s, which sends the
 * draft to the existing repair rewrite with those sentences quoted.
 *
 * Off unless NEWSJACK_SUBSTANCE_CHECK=1: it adds one model call per generation.
 */

import { foldApostrophes, SLOP_WEIGHTS, type SlopHit } from './slop-score'

/** At most this many sentences per draft, so one verdict cannot swamp the repair prompt. */
const MAX_FLAGGED = 3

/** Room for three quoted sentences in JSON, with slack for a model that pads. */
export const SUBSTANCE_MAX_TOKENS = 400

export function substanceCheckEnabled(): boolean {
  return process.env.NEWSJACK_SUBSTANCE_CHECK === '1'
}

type Complete = (options: {
  prompt: string
  maxTokens?: number
  temperature?: number
}) => Promise<{ text: string }>

/**
 * The gate's `substance` call for a surface, or undefined when the flag is
 * off. Every surface passes its own `complete` so tests can stub it. The judge
 * runs without the surface's voice or system prompt: it reads, it does not write.
 */
export function substanceJudge(
  complete: Complete
): ((prompt: string) => Promise<{ text: string }>) | undefined {
  if (!substanceCheckEnabled()) return undefined
  return (prompt) => complete({ prompt, maxTokens: SUBSTANCE_MAX_TOKENS, temperature: 0 })
}

export function buildSubstancePrompt(draft: string): string {
  return `You are a strict editor. Read the social post below and find sentences that sound meaningful but give the reader nothing.

A sentence is empty when it has no fact, number, name, event or specific claim a reader could check or disagree with. Typical examples: "San Francisco's playing the long game.", "The industry will never be the same.", "This changes everything for artists.", "Time will tell.", "The message is clear."

A sentence is fine when it states something concrete, even if it is short or opinionated: "Spotify cut 200 podcast jobs.", "Labels should pay session players before the stream count does."

Return only JSON, with each empty sentence copied exactly as written, at most ${MAX_FLAGGED}:
{"empty": ["..."]}
Return {"empty": []} when every sentence earns its place.

Post:
"""
${draft}
"""`
}

function parseJson(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = (fenced ? fenced[1] : raw).trim()
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(body.slice(start, end + 1))
  } catch {
    return null
  }
}

/**
 * Turn the judge's reply into hits. Anything malformed, or any sentence that
 * is not in the draft, is dropped: a quotation the repair model cannot find in
 * its own draft is worse than no hit.
 */
export function parseSubstanceVerdict(raw: string, draft: string): SlopHit[] {
  const parsed = parseJson(raw) as { empty?: unknown } | null
  if (!parsed || !Array.isArray(parsed.empty)) return []

  const folded = foldApostrophes(draft)
  const seen = new Set<string>()
  const hits: SlopHit[] = []
  for (const item of parsed.empty) {
    if (typeof item !== 'string') continue
    const sentence = foldApostrophes(item).trim()
    if (sentence.length < 4 || seen.has(sentence) || !folded.includes(sentence)) continue
    seen.add(sentence)
    hits.push({
      category: 'empty-sentence',
      evidence: sentence.slice(0, 80),
      weight: SLOP_WEIGHTS['empty-sentence'],
    })
    if (hits.length === MAX_FLAGGED) break
  }
  return hits
}
