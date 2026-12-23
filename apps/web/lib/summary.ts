// Summary sanitising, shared by the engine scan (write path) and the stories UI
// (read path). It lives in lib/ rather than the route folder because the client
// components need it too — rows written before the decode-order fix still hold
// raw markup, and cleaning on read means they render properly without a backfill.

export function decodeHTMLEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)))
}

// How many decode/strip rounds to run before giving up. Two covers every real
// feed we've seen; the third is only there so a pathologically nested payload
// exits on a bound rather than looping.
const MAX_UNWRAP_ROUNDS = 3

// Remove HTML from a feed value, whatever form it arrives in.
//
// Feeds are inconsistent about escaping. DJ Mag's description is CDATA-wrapped
// *and* entity-encoded, so the markup reaches us as `&lt;div class="clearfix
// text-formatted field..."&gt;`. Stripping tags before decoding is a no-op on
// that — there are no angle brackets yet — and decoding afterwards turns the
// entities into literal `<div class="clearfix...` text, which is exactly what
// surfaced in the story feed. So decode first, then strip, and repeat: one
// round can expose another layer of encoding underneath.
export function stripHtml(raw: string): string {
  let text = raw

  for (let round = 0; round < MAX_UNWRAP_ROUNDS; round++) {
    const decoded = decodeHTMLEntities(text)
    const stripped = decoded
      // Script and style bodies are content, not markup — drop them whole
      // rather than leaving their source behind once the tags go.
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]*>/g, ' ')

    if (stripped === text) break
    text = stripped
  }

  // A tag opened but never closed leaves a dangling `<div class="…` that the
  // tag regex cannot match — feeds truncate their own descriptions mid-element
  // often enough for this to matter. Drop from the unmatched `<` to the end.
  return text.replace(/<[^>]*$/, ' ')
}

const MAX_SUMMARY_CHARS = 400

// Strip feed boilerplate from a summary. Some feeds (notably Hacker News)
// put "Article URL: … Comments URL: … Points: N # Comments: N" in the
// description, which reads as broken junk in the UI. Remove that, drop stray
// URLs, and collapse whitespace so stories show a clean blurb (or none).
export function cleanSummary(raw: string): string {
  if (!raw) return ''
  const cleaned = stripHtml(raw)
    .replace(/Article URL:\s*\S+/gi, '')
    .replace(/Comments URL:\s*\S+/gi, '')
    .replace(/Points:\s*\d+/gi, '')
    .replace(/#\s*Comments:\s*\d+/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    // WordPress feeds end every description with this line, and some, such as
    // Stereogum's, send nothing else.
    .replace(/\s*The post (?:(?!The post ).)+ appeared first on .+$/i, '')
    .trim()
  if (cleaned.length <= MAX_SUMMARY_CHARS) return cleaned
  return `${cleaned.slice(0, MAX_SUMMARY_CHARS - 1).replace(/\s+\S*$/, '')}…`
}

function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/['’]/g, '')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

/** Long enough for a publisher's name after the headline, too short to be a sentence of news. */
const MAX_WORDS_AFTER_HEADLINE = 8

/**
 * The summary, or '' when it only says the headline again.
 *
 * Google News sends no summary, just the headline and the publisher's name, so
 * most of the stories in a briefing read as the same line twice.
 */
export function usefulSummary(title: string, summary: string): string {
  const cleaned = cleanSummary(summary)
  const heading = words(title)
  const body = words(cleaned)
  const shared = Math.min(heading.length, body.length)
  const repeats = heading.slice(0, shared).every((word, i) => word === body[i])
  return repeats && body.length <= heading.length + MAX_WORDS_AFTER_HEADLINE ? '' : cleaned
}
