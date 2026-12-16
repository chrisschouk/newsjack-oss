/**
 * Grounding checks — catching invented facts before a post goes out.
 *
 * A copy of packages/anthropic/src/grounding.ts from total-audio-platform.
 * Duplicated rather than imported because these are separate repos with no
 * shared package; keep the two in step when the detectors change.
 *
 * This widens the older `findUnsupportedNumbers` in lib/sensitive.ts, which
 * caught fabricated statistics only. Same philosophy, more surface: quoted
 * titles, URLs, email addresses and invented organisations as well as figures.
 *
 * Cheap models fabricate specifics when a prompt leaves a gap. Observed in
 * testing on 27 Jul 2026, models invented titles and third-party endorsements
 * and presented them as given, one of them while explicitly instructed not to.
 * Prompt instructions reduce this; they demonstrably do not stop it. The
 * damaging case for this product is a confident fabricated fact going out
 * under the user's own name.
 *
 * So this is a deterministic check rather than another instruction. It extracts
 * the kinds of specifics that get invented and asserts each one appears in the
 * source material the caller supplied. No model involved, no cost, no latency.
 *
 * It is a smoke alarm, not a proof. It catches fabricated titles, statistics and
 * endorsements. It cannot catch a plausible-sounding claim built entirely from
 * words that appear in the source.
 */

/** What kind of unsupported specific was found. */
export type ViolationKind = 'quote' | 'url' | 'email' | 'number' | 'proper-noun'

export interface Violation {
  kind: ViolationKind
  /** The exact text that is not supported by the sources. */
  value: string
}

export interface GroundingReport {
  ok: boolean
  violations: Violation[]
}

export interface GroundingOptions {
  /**
   * Terms that are always allowed even when absent from the sources: the house
   * vocabulary, client names, publication names you know are legitimate.
   */
  allow?: string[]
  /** Skip the proper-noun check, which is the noisiest of the four. */
  skipProperNouns?: boolean
}

/**
 * Words that are capitalised for reasons other than being a proper noun, plus
 * the vocabulary this business uses constantly. Without these the proper-noun
 * check fires on ordinary sentences and gets switched off, which helps nobody.
 */
const COMMON_CAPITALISED = new Set(
  [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
    'i',
    'a',
    'the',
    'this',
    'that',
    'it',
    'we',
    'you',
    'he',
    'she',
    'they',
    'his',
    'her',
    'and',
    'but',
    'or',
    'if',
    'as',
    'at',
    'by',
    'for',
    'from',
    'in',
    'of',
    'on',
    'to',
    'with',
    'best',
    'kind',
    'regards',
    'hi',
    'hello',
    'dear',
    'thanks',
    'thank',
    'new',
    'single',
    'album',
    'track',
    'ep',
    'release',
    'radio',
    'show',
    'station',
    'music',
    'artist',
    'band',
    'producer',
    'editor',
    'playlist',
    'press',
    'pr',
  ].map((w) => w.toLowerCase())
)

/** Strip accents, collapse whitespace, fold case, normalise quote characters. */
function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim()
}

/** Digits only, so "1,200" in the output matches "1200" in the source. */
function normaliseNumber(value: string): string {
  return value.replace(/[,\s]/g, '').replace(/^0+(?=\d)/, '')
}

function extractQuoted(text: string): string[] {
  const out: string[] = []
  // Straight and curly double quotes, and single quotes around 2+ words so
  // ordinary apostrophes ("artist's") do not register as quotations.
  for (const m of text.matchAll(/"([^"\n]{2,80})"|“([^”\n]{2,80})”/g)) {
    out.push((m[1] ?? m[2]).trim())
  }
  for (const m of text.matchAll(/'([A-Za-z][^'\n]{2,60}\s+[^'\n]{1,30})'/g)) {
    out.push(m[1].trim())
  }
  // A single capitalised word in single quotes is nearly always a title
  // ('Silhouettes'), and was slipping through the multi-word rule above. The
  // leading capital plus the closing quote keeps possessives ("artist's") out.
  for (const m of text.matchAll(/'([A-Z][\w-]{2,40})'/g)) {
    out.push(m[1].trim())
  }
  return out
}

function extractUrls(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>()"']+/gi)].map((m) => m[0].replace(/[.,;:]$/, ''))
}

function extractEmails(text: string): string[] {
  return [...text.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)].map((m) => m[0])
}

/**
 * Numbers that carry a claim: percentages, money, counts of things, years.
 * Bare small integers are skipped because they are almost always prose ("one
 * of the", "3 minutes") rather than a fabricated statistic.
 */
function extractNumbers(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(
    /(?:£|\$|€)\s?[\d,]+(?:\.\d+)?|\b[\d,]+(?:\.\d+)?\s?%|\b\d{4}\b|\b[\d,]{4,}\b/g
  )) {
    out.push(m[0].trim())
  }
  return out
}

/**
 * Runs of two or more capitalised words, which is where invented outlets,
 * awards and endorsements show up ("BBC Introducing", "Music Week Award").
 * Requiring two words keeps sentence-initial capitals out of the results.
 */
function extractProperNouns(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/\b([A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*)+)/g)) {
    // Trailing possessive apostrophes are part of the sentence, not the name.
    // Without this, "Low Hours'" fails to match an allow-listed "Low Hours".
    const phrase = m[1].trim().replace(/['’]s?$/, '')
    const words = phrase.split(/\s+/)
    // Drop phrases made entirely of ordinary capitalised words.
    if (words.every((w) => COMMON_CAPITALISED.has(normalise(w)))) continue
    out.push(phrase)
  }
  return out
}

interface GroundingCollector {
  haystack: string
  haystackDigits: string
  allow: Set<string>
  violations: Violation[]
  record(kind: ViolationKind, value: string, supported: boolean): void
}

function createCollector(sources: string[], allowed: string[]): GroundingCollector {
  const haystack = normalise(sources.join('\n'))
  const violations: Violation[] = []
  const seen = new Set<string>()
  return {
    haystack,
    haystackDigits: normaliseNumber(haystack),
    allow: new Set(allowed.map(normalise)),
    violations,
    record(kind, value, supported) {
      if (supported) return
      const key = `${kind}:${normalise(value)}`
      if (seen.has(key)) return
      seen.add(key)
      violations.push({ kind, value })
    },
  }
}

function collectTextSpecifics(
  collector: GroundingCollector,
  kind: Exclude<ViolationKind, 'number'>,
  values: string[]
): void {
  for (const value of values) {
    const normalised = normalise(value)
    collector.record(
      kind,
      value,
      collector.allow.has(normalised) || collector.haystack.includes(normalised)
    )
  }
}

function collectNumbers(collector: GroundingCollector, values: string[]): void {
  for (const value of values) {
    const normalised = normalise(value)
    const bare = normaliseNumber(normalised).replace(/[^\d.]/g, '')
    collector.record(
      'number',
      value,
      collector.allow.has(normalised) || bare === '' || collector.haystackDigits.includes(bare)
    )
  }
}

/**
 * Check generated text against the material it was supposed to be based on.
 *
 * `sources` should be everything the model was legitimately given: the prompt
 * inputs, the artist brief, the contact record. Anything specific in `output`
 * that does not appear there is reported.
 */
export function checkGrounding(
  output: string,
  sources: string[],
  opts: GroundingOptions = {}
): GroundingReport {
  const collector = createCollector(sources, opts.allow ?? [])
  collectTextSpecifics(collector, 'quote', extractQuoted(output))
  collectTextSpecifics(collector, 'url', extractUrls(output))
  collectTextSpecifics(collector, 'email', extractEmails(output))
  collectNumbers(collector, extractNumbers(output))
  if (!opts.skipProperNouns) {
    collectTextSpecifics(collector, 'proper-noun', extractProperNouns(output))
  }
  return { ok: collector.violations.length === 0, violations: collector.violations }
}

/** One-line summary for logs and for telling a model what it got wrong. */
export function describeViolations(violations: Violation[]): string {
  return violations.map((v) => `${v.kind} "${v.value}"`).join(', ')
}
