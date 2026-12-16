/**
 * Post-format registry — the "what shape of post" choice, one level below the
 * platform choice. Each platform offers several formats that research shows
 * perform differently (e.g. threads out-engage single tweets, listicles and
 * how-tos are LinkedIn's strongest text formats). The first entry for a
 * platform is its default, and reproduces NewsJack's original behaviour so
 * existing callers that pass no format are unchanged.
 *
 * Kept as plain data (no zod, no SDK types) so it can be imported by both the
 * server prompt builder and the client format picker without dragging server
 * deps into the browser bundle.
 */

export type Platform = 'twitter' | 'linkedin' | 'newsletter'

export interface PostFormat {
  /** Stable id sent by the client and stored nowhere else — safe to rename labels. */
  id: string
  /** Short label for the picker UI. */
  label: string
  /** One-line description shown under the label. */
  description: string
  /** Noun phrase dropped into "Write ___ based on this story". */
  intro: string
  /** The bulleted format brief injected under "Format:" in the prompt. */
  brief: string
  /** Twitter only: whether the 280-char counter/limit applies (false for threads). */
  singleTweet?: boolean
}

export const FORMATS: Record<Platform, PostFormat[]> = {
  twitter: [
    {
      id: 'single',
      label: 'Single post',
      description: 'One punchy post under 280 characters',
      intro: 'a Twitter/X post',
      singleTweet: true,
      brief: `- Under 280 characters (strict)
- Hook in the first line that stops the scroll
- One specific insight or angle, then a closing line that lands it`,
    },
    {
      id: 'thread',
      label: 'Thread',
      description: 'A 4–6 tweet breakdown (threads out-engage single posts)',
      intro: 'a Twitter/X thread',
      singleTweet: false,
      brief: `- 4 to 6 tweets, each on its own line, numbered "1/", "2/", and so on
- Tweet 1 is a scroll-stopping hook that promises the payoff — no preamble
- Each following tweet makes one concrete point and stays under 280 characters
- The final tweet lands the takeaway as a statement`,
    },
    {
      id: 'hot_take',
      label: 'Hot take',
      description: 'One sharp, contrarian opinion',
      intro: 'a Twitter/X hot take',
      singleTweet: true,
      brief: `- Under 280 characters (strict)
- One sharp, contrarian opinion on the story that a reader could disagree with
- State it flat — no "in my opinion", no hedging
- Leave room for people to argue in the replies`,
    },
  ],
  linkedin: [
    {
      id: 'story',
      label: 'Narrative post',
      description: 'A short first-person take with a takeaway',
      intro: 'a LinkedIn post',
      brief: `- Open with a first-line hook
- 2-3 short paragraphs (2-3 sentences each), one clear takeaway each
- End on the sharpest concrete point you have
- Between 800 and 1200 characters`,
    },
    {
      id: 'listicle',
      label: 'Listicle',
      description: 'A numbered list of points (LinkedIn’s top text format)',
      intro: 'a LinkedIn listicle post',
      brief: `- Open with a one-line hook that names the number of points (e.g. "5 things this tells us")
- A numbered list of 4-6 items; each item is one bold idea plus a sentence of real substance
- Every point should stand on its own and earn a nod from an insider
- Close on the strongest item's implication, stated flat
- Between 900 and 1400 characters`,
    },
    {
      id: 'how_to',
      label: 'How-to / framework',
      description: 'Actionable steps drawn from the story',
      intro: 'a LinkedIn how-to post',
      brief: `- Open with the problem or outcome in the first line
- A short framework: 3-5 numbered steps, each a concrete action rather than theory
- Ground every step in the story — what this news teaches about actually doing it
- Close on the payoff, stated as a claim
- Between 900 and 1400 characters`,
    },
    {
      id: 'hot_take',
      label: 'Contrarian take',
      description: 'A point-of-view post that goes against the grain',
      intro: 'a LinkedIn contrarian take',
      brief: `- Open with a first-line claim that goes against the consensus on this story
- 2-3 short paragraphs backing it up with insider reasoning
- Take a side a reader could genuinely disagree with — no hedging
- End on the sharpest concrete point you have
- Between 800 and 1200 characters`,
    },
  ],
  newsletter: [
    {
      id: 'commentary',
      label: 'Commentary',
      description: 'A short "why this matters" snippet',
      intro: 'a newsletter snippet',
      brief: `- Opening hook connecting the news to the reader's world
- 2-3 short paragraphs on why it matters
- One clear takeaway or action
- A personal sign-off
Total 150-250 words.`,
    },
    {
      id: 'deep_dive',
      label: 'Deep dive',
      description: 'A longer, scannable analysis',
      intro: 'a newsletter deep-dive',
      brief: `- Opening hook connecting the news to the reader's world
- 3-4 short sections, each a scannable sub-point on what happened and why it matters
- Concrete detail pulled from the story — no padding
- One clear takeaway or action, then a personal sign-off
Total 300-450 words.`,
    },
  ],
}

/** The default (first) format for a platform. */
export function defaultFormat(platform: Platform): PostFormat {
  return FORMATS[platform][0]
}

/**
 * Resolves a client-supplied format id to a real format for the platform,
 * falling back to the platform default for an unknown/absent id. Never throws,
 * so a stale or malformed id degrades to sensible behaviour rather than a 400.
 */
export function resolveFormat(platform: Platform, formatId?: string | null): PostFormat {
  const list = FORMATS[platform]
  return list.find((f) => f.id === formatId) ?? list[0]
}

/** What Twitter itself allows in one post. */
export const SINGLE_TWEET_CHARS = 280

/**
 * The ceiling past which a stored post stops being workable. A refine refuses
 * to feed a body this long back to the model (lib/refine-post.ts) and a hand
 * edit refuses to save one (lib/edit-post.ts), which is why it lives here
 * rather than in either of them.
 *
 * Keyed by string, not Platform: `instagram` is in the generated_content check
 * constraint and has no format list here, so it falls through to the default
 * along with anything else unrecognised.
 */
const PUBLISHABLE_MAX_CHARS: Record<string, number> = {
  twitter: 3000,
  linkedin: 3000,
  newsletter: 8000,
}

const DEFAULT_MAX_CHARS = 3000

/** The hard ceiling for a platform, or the house default for an unknown one. */
export function maxCharsFor(platform: string): number {
  return PUBLISHABLE_MAX_CHARS[platform] ?? DEFAULT_MAX_CHARS
}

/**
 * The limit worth putting in front of someone as they type, which is not always
 * the ceiling above: a single tweet is capped at 280 by Twitter long before
 * storage matters, while a thread of the same platform is not.
 */
export function displayCharLimit(platform: string, formatId?: string | null): number {
  const list = FORMATS[platform as Platform]
  if (!list) return maxCharsFor(platform)
  return resolveFormat(platform as Platform, formatId).singleTweet
    ? SINGLE_TWEET_CHARS
    : maxCharsFor(platform)
}
