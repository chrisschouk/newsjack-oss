/**
 * Source attribution — crediting the article a post was written from.
 *
 * Appended deterministically after generation rather than asked for in the
 * prompt. A model that is told to "include the source" paraphrases the outlet
 * name, drops the link, or invents a plausible-looking URL, and the one thing
 * an attribution line has to be is correct. This builds it from the story
 * record, so it says exactly what the story says or it says nothing.
 *
 * Plain data and pure functions, the same convention as `formats.ts` and
 * `controls.ts`, so the prompt builder and the generation pipeline can both
 * read from it without dragging server dependencies anywhere.
 */

/** The fields an attribution needs. Satisfied by both StoryData and a story row. */
export interface AttributionSource {
  source_name: string | null
  url: string | null
}

/** Separates the credit from the post body. */
const SEPARATOR = '\n\n'

/**
 * A line that already credits a source. Checked against the last line of a
 * draft so a model that volunteered its own credit is left alone rather than
 * given a second one.
 */
const EXISTING_ATTRIBUTION = /^\s*(?:source|via|credit)\s*:/i

function clean(value: string | null): string {
  return value?.trim() ?? ''
}

/**
 * The attribution line for a story, or null when there is nothing to credit.
 *
 * A comma joins the name and the link rather than a dash: the house rules ban
 * dash connectors, and `enforceStyleRules` would rewrite one anyway.
 */
export function attributionLine(story: AttributionSource): string | null {
  const name = clean(story.source_name)
  const url = clean(story.url)

  if (name && url) return `Source: ${name}, ${url}`
  if (name) return `Source: ${name}`
  if (url) return `Source: ${url}`
  return null
}

/**
 * How many characters the attribution will cost, separator included.
 *
 * The single-tweet formats have a hard 280 ceiling, so the prompt has to budget
 * for this before the model writes rather than discovering it afterwards.
 * Returns 0 when there is nothing to append.
 */
export function attributionCost(story: AttributionSource): number {
  const line = attributionLine(story)
  return line ? line.length + SEPARATOR.length : 0
}

/**
 * Appends the attribution to a finished post.
 *
 * Idempotent in the two ways that matter: a draft whose last line is already a
 * credit is returned untouched, and so is one that already carries the story's
 * URL somewhere in the body. Both happen — models volunteer sources even when
 * nothing asked them to — and a post with the same link twice looks broken.
 */
export function appendAttribution(text: string, story: AttributionSource): string {
  const line = attributionLine(story)
  if (!line) return text

  const body = text.trimEnd()
  if (!body) return body

  const lastLine = body.slice(body.lastIndexOf('\n') + 1)
  if (EXISTING_ATTRIBUTION.test(lastLine)) return body

  const url = clean(story.url)
  if (url && body.includes(url)) return body

  return `${body}${SEPARATOR}${line}`
}

/**
 * Splits a trailing credit off a post.
 *
 * A refine must never show the credit to the model. The line is ours rather
 * than the model's, it is built from the story record precisely so it cannot be
 * paraphrased, and a rewrite asked to shorten a post would happily drop or
 * reword it. Holding it aside and re-appending it afterwards keeps that
 * guarantee through any number of edits.
 */
export function splitAttribution(text: string): { body: string; attribution: string | null } {
  const trimmed = text.trimEnd()
  const cut = trimmed.lastIndexOf('\n')
  if (cut === -1) return { body: trimmed, attribution: null }

  const lastLine = trimmed.slice(cut + 1)
  if (!EXISTING_ATTRIBUTION.test(lastLine)) return { body: trimmed, attribution: null }

  return { body: trimmed.slice(0, cut).trimEnd(), attribution: lastLine.trim() }
}
