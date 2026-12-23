/**
 * Deterministic anti-slop scrubber.
 *
 * The prompt asks the model not to write tells. The scorer measures whether it
 * listened. This is what removes the tells that can be deleted safely without
 * inventing new prose — before any LLM repair is spent.
 *
 * Only patterns that are safe to rewrite mechanically belong here. Tricolon,
 * uniform rhythm, and free-form contrast that needs new wording stay for the
 * rare repair pass or ship as stillDirty.
 */

import {
  foldApostrophes,
  splitSentences,
  BANNED_PHRASES,
  FAUX_INSIGHT_OPENERS,
  CLOSING_RECAP_OPENERS,
} from './slop-score'

export interface ScrubOptions {
  /** Profile avoid_words — stripped on word boundaries, case-insensitive. */
  avoidWords?: readonly string[]
  /**
   * When false, `#hashtag` tokens are removed. Undefined leaves hashtags alone
   * (house default allows them on some platforms via styleConstraints).
   */
  hashtags?: boolean
}

/**
 * Collapse spacing damage left after deletions. Newlines survive so LinkedIn
 * paragraph breaks stay intact.
 */
function tidySpacing(text: string): string {
  return text
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/[^\S\n]+([,.!?;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Escape a literal for use inside a RegExp. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Strip outer `"""` wrappers and markdown fences the model sometimes returns
 * as if the post were a code block (seen live 31 Aug 2026).
 */
export function stripWrappers(text: string): string {
  let out = text.trim()
  const fence = out.match(/^```(?:\w+)?\s*\n?([\s\S]*?)\n?```$/u)
  if (fence) out = fence[1].trim()
  if (out.startsWith('"""') && out.endsWith('"""') && out.length > 6) {
    out = out.slice(3, -3).trim()
  }
  return out
}

/** Strip `#Hashtag` tokens when the voice forbids them. */
export function stripHashtags(text: string): string {
  return tidySpacing(text.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1'))
}

/**
 * Remove a literal phrase on word boundaries. Longer phrases first so
 * "proprietary silos" wins over "silos".
 */
function stripPhrases(text: string, phrases: readonly string[]): string {
  const ordered = [...phrases]
    .map((p) => p.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)

  let out = foldApostrophes(text)
  // Work on folded text for matching, but we need to edit the original.
  // Matching against folded and splicing original by index only works when
  // lengths match (apostrophe fold is 1:1). So fold a working copy and apply
  // the same replacements to both via the folded form as the edit target,
  // then... actually simplest: fold once, strip on the folded string, return
  // folded. Curly apostrophes becoming straight is a fine normalisation for
  // published copy.
  for (const phrase of ordered) {
    const pattern = new RegExp(`\\b${escapeRegExp(foldApostrophes(phrase))}\\b`, 'gi')
    out = out.replace(pattern, '')
  }
  return tidySpacing(out)
}

/**
 * Plain words for the banned ones. Deleting a noun or a verb breaks the
 * sentence: "whoever holds the masters holds the leverage in any licensing
 * conversation" becomes "holds the in any licensing conversation".
 *
 * First match wins, so phrases and nouns come before the bare word. Every
 * replacement starts with a consonant sound, so the "a" in front stays right.
 */
const PLAIN_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bnavigate the landscape\b/gi, 'find a way through'],
  [/\bproprietary silos\b/gi, 'closed systems'],
  [/\bsilos\b/gi, 'closed systems'],
  [/\bparadigm shift\b/gi, 'change'],
  [/\bquiet revolution\b/gi, 'slow change'],
  [/\bgame-changer\b/gi, 'big change'],
  [/\b(?:game-changing|transformative)\b/gi, 'major'],
  [/\bcutting-edge\b/gi, 'new'],
  [/\brobust\b/gi, 'strong'],
  [/\ba testament to\b/gi, 'proof of'],
  [/\btestament\b/gi, 'proof'],
  [/\bdelve\b/gi, 'dig'],
  [/\bfoster\b/gi, 'build'],
  [
    /(?<=\b(?:to|can|could|will|would|should|must|and|or|you|we|they|artists|labels) )leverage\b/gi,
    'use',
  ],
  [/(?<=^|[.!?:]\s|\n)leverage\b/gi, 'use'],
  [/\bleverage\b/gi, 'power'],
  [/\butilise\b/gi, 'use'],
  [/\b(?:facilitate|empower)\b/gi, 'help'],
  [/\bstreamline\b/gi, 'simplify'],
  [/\belevate\b/gi, 'raise'],
  [/\bembark on\b/gi, 'start'],
  [/\bembark\b/gi, 'set off'],
  [/\bunlock\b/gi, 'open up'],
  [/\brealm\b/gi, 'field'],
  [/\btapestry\b/gi, 'mix'],
  [/\bunderscores\b/gi, 'shows'],
  [/\bcatalyst\b/gi, 'cause'],
  [/\bcatalysts\b/gi, 'causes'],
  [/\bspearhead\b/gi, 'lead'],
  [/\bbeacon\b/gi, 'signal'],
]

/** Swap each banned word for a plain one, keeping a leading capital. */
export function replaceSlopWords(text: string): string {
  return PLAIN_WORDS.reduce(
    (out, [pattern, plain]) =>
      out.replace(pattern, (found) =>
        /^[A-Z]/.test(found) ? plain[0].toUpperCase() + plain.slice(1) : plain
      ),
    text
  )
}

/**
 * Faux-insight openers that lead a sentence or follow a colon.
 * "Here's the thing about X. Claim." → "Claim." / "Here's the truth: Claim." → "Claim."
 */
export function stripFauxInsightOpeners(text: string): string {
  let out = foldApostrophes(text)
  const openers = [...FAUX_INSIGHT_OPENERS].sort((a, b) => b.length - a.length)

  for (const opener of openers) {
    const escaped = escapeRegExp(foldApostrophes(opener))
    // Sentence-initial opener ending in colon or comma, rest of sentence kept.
    const leadIn = new RegExp(`(?:^|[\\n.!?]\\s*)(?:${escaped})\\s*[:：,]\\s*`, 'gi')
    out = out.replace(leadIn, (match, offset: number) => {
      // Keep the preceding punctuation/newline; drop only the opener.
      if (offset === 0) return ''
      const lead = match.match(/^[.\n!?]\s*/)?.[0] ?? '\n'
      return lead.endsWith('\n') || lead.match(/[.!?]/) ? lead : '. '
    })

    // Whole-sentence opener: "Here's the thing about the cuts that most people miss."
    // Drop the entire sentence when it is only the wind-up.
    const wholeSentence = new RegExp(`(?:^|\\n)\\s*${escaped}\\b[^.!?\\n]*[.!?]?\\s*`, 'gi')
    out = out.replace(wholeSentence, (match, offset: number) => {
      // If there is substantial claim text after a colon already handled, skip.
      if (/[:：]/.test(match)) return match
      return offset === 0 ? '' : '\n'
    })
  }

  return tidySpacing(out)
}

/** Delete sentences that open with a closing-recap tell. */
export function stripClosingRecapSentences(text: string): string {
  const folded = foldApostrophes(text)
  const sentences = splitSentences(folded)
  if (sentences.length < 2) return text.trim()

  const openers = CLOSING_RECAP_OPENERS.map((o) => foldApostrophes(o).toLowerCase())
  const kept = sentences.filter((s) => {
    const lower = s.trim().toLowerCase()
    return !openers.some((o) => lower.startsWith(o))
  })
  if (!kept.length) return text.trim()
  return tidySpacing(kept.join(' '))
}

/**
 * Split negation across a full stop: "We're not X. We're Y."
 * Drop the negative sentence; keep the positive. Intensifier not required —
 * that was the hole that let the Astra tweet through.
 *
 * Ordinary "The deal is not closed yet. We're waiting on legal." stays: the
 * second sentence must restart with the same subject family as the first.
 */
export function scrubSplitNegation(text: string): string {
  const folded = foldApostrophes(text)
  // Stem and clitic are separate so the restart can reuse the stem alone.
  const pattern =
    /\b((?:It|This|That|We|They|He|She|You))('s|'re)?\s+(?:is|are|was|were)?\s*n(?:ot|'t)\s+[^.!?]{2,80}[.!?]\s+(\1(?:'s|'re|\s+is|\s+are)\s+[^.!?\n]+[.!?]?)/gi

  const out = folded.replace(pattern, (_match, _stem: string, _clitic: string, positive: string) =>
    positive.trim()
  )
  return tidySpacing(out)
}

/**
 * Run every safe, model-free scrub. Idempotent: scrubbing a clean post is a
 * no-op aside from apostrophe folding and spacing tidy.
 */
export function scrubSlop(text: string, options: ScrubOptions = {}): string {
  let out = stripWrappers(text)
  out = stripFauxInsightOpeners(out)
  out = stripClosingRecapSentences(out)
  out = replaceSlopWords(out)
  out = stripPhrases(out, BANNED_PHRASES)
  if (options.avoidWords?.length) out = stripPhrases(out, options.avoidWords)
  if (options.hashtags === false) out = stripHashtags(out)
  out = scrubSplitNegation(out)
  return tidySpacing(out)
}
