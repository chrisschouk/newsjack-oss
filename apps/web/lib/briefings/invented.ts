/**
 * Figures and quotations the model made up.
 *
 * The briefing is posted from under a reader's own name, and nothing checked
 * its copy against the story. The commonest slip is giving a past year as the
 * present.
 *
 * This is narrower than checkGrounding on purpose. Its quotation and name
 * checks mostly fire on phrases an angle has put in inverted commas for
 * effect. Only figures, links and
 * double-quoted speech count here.
 */

import { checkGrounding } from '@/lib/grounding'

const DOUBLE_QUOTED = /["“]([^"”\n]{2,200})["”]/g

function spokenQuotes(text: string): Set<string> {
  return new Set([...text.matchAll(DOUBLE_QUOTED)].map((match) => match[1].trim()))
}

/** Each figure, link or quotation in `text` that no source contains. */
export function inventedDetails(
  text: string,
  sources: Array<string | undefined>,
  now: Date = new Date()
): string[] {
  const year = now.getUTCFullYear()
  const given = sources.filter((source): source is string => Boolean(source))
  const { violations } = checkGrounding(text, given, {
    allow: [String(year), String(year + 1)],
    skipProperNouns: true,
  })
  const spoken = spokenQuotes(text)
  return violations
    .filter(({ kind, value }) => kind !== 'quote' || spoken.has(value))
    .map(({ value }) => value)
}
