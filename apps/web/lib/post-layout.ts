/**
 * Deterministic post layout.
 *
 * The prompt asks for paragraphs and one numbered item per line, and models
 * comply unevenly: a listicle often comes back as a single block with "1." to
 * "5." run inline. Like the style rules, layout is enforced after generation.
 *
 * Only inserts line breaks. It never rewrites, drops or reorders a word.
 */

import type { Platform } from './formats'

const NUMBERED_FORMATS = new Set(['listicle', 'how_to'])
const MIN_ITEMS = 3
const MIN_CHARS_TO_PARAGRAPH = 400
const MIN_SENTENCES_TO_PARAGRAPH = 4
const SENTENCES_PER_PARAGRAPH = 2

/** The layout instruction added to the prompt for platforms that take paragraphs. */
export const LAYOUT_RULE =
  'Layout: put a blank line between paragraphs, and put every numbered item on its own line with a blank line after it. Never return the post as one block of text.'

/** Break before each "1.", "2.", "3." marker that runs inline, when the run is a real list. */
function breakNumberedItems(text: string): string {
  const marker = /(^|\s)(\d{1,2})[.)]\s+(?=\S)/g
  const cuts: number[] = []
  let expected = 1
  for (const match of text.matchAll(marker)) {
    if (Number(match[2]) !== expected) continue
    cuts.push(match.index + match[1].length)
    expected += 1
  }
  if (cuts.length < MIN_ITEMS) return text

  let out = ''
  let last = 0
  for (const cut of cuts) {
    out += `${text.slice(last, cut).trimEnd()}${out || cut > 0 ? '\n\n' : ''}`
    last = cut
  }
  return `${out}${text.slice(last)}`.trim()
}

/** Group sentences into short paragraphs when a long post has no breaks at all. */
function paragraphise(text: string): string {
  if (text.includes('\n') || text.length < MIN_CHARS_TO_PARAGRAPH) return text
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  if (sentences.length < MIN_SENTENCES_TO_PARAGRAPH) return text

  const paragraphs: string[] = []
  for (let i = 0; i < sentences.length; i += SENTENCES_PER_PARAGRAPH) {
    paragraphs.push(sentences.slice(i, i + SENTENCES_PER_PARAGRAPH).join(' '))
  }
  return paragraphs.join('\n\n')
}

export function shapeLayout(text: string, platform: Platform, formatId?: string): string {
  if (platform === 'twitter') return text
  const numbered = formatId && NUMBERED_FORMATS.has(formatId) ? breakNumberedItems(text) : text
  return paragraphise(numbered)
}
