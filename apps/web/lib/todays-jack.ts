/**
 * Today's Jack — the dashboard's hero card, from one shape.
 *
 * The card can be fed from two different places and they are not alike. A user's
 * own `stories` row is scored 0-1 and carries no angle; the editorial briefing's
 * story is scored 0-100 and does. Rendering both directly is how the card ended
 * up ignoring every setting the user filled in: it only ever read the briefing,
 * which takes a date and no user, so every account saw the same story while
 * Recent Stories directly beneath it was correctly scoped.
 *
 * So both are normalised here, each by a mapper that knows its own scale, and the
 * card renders one shape and says which source it got.
 */

import type { BriefingStory, Urgency } from './briefings-data'

/** Where the hero story came from. The card labels itself with this. */
export type JackOrigin = 'yours' | 'editorial'

export interface TodaysJack {
  origin: JackOrigin
  title: string
  summary: string
  source: string
  sourceUrl: string
  /** Always 0-100, whichever scale it arrived on. Null when unscored. */
  relevancePercent: number | null
  urgency: Urgency | null
  /** Only the editorial briefing carries a suggested angle. */
  angle: string | null
  /** Set only for the user's own rows, so the card can deep-link by story id. */
  storyId: string | null
}

/** The columns of `stories` this card needs. */
export interface UserStoryRow {
  id: string
  title: string
  summary: string | null
  source_name: string | null
  url: string | null
  /** 0-1, per `relevance_score numeric(4,2)`. */
  relevance_score: number | null
  urgency: string | null
}

const URGENCIES: readonly string[] = ['critical', 'high', 'medium', 'low']

function asUrgency(value: string | null): Urgency | null {
  return value !== null && URGENCIES.includes(value) ? (value as Urgency) : null
}

/** `stories.relevance_score` is a 0-1 fraction. */
function percentFromFraction(score: number | null): number | null {
  if (score === null || Number.isNaN(score)) return null
  return Math.round(Math.max(0, Math.min(1, score)) * 100)
}

function fromUserStory(row: UserStoryRow): TodaysJack {
  return {
    origin: 'yours',
    title: row.title,
    summary: row.summary ?? '',
    source: row.source_name ?? '',
    sourceUrl: row.url ?? '',
    relevancePercent: percentFromFraction(row.relevance_score),
    urgency: asUrgency(row.urgency),
    angle: null,
    storyId: row.id,
  }
}

function fromBriefingStory(story: BriefingStory): TodaysJack {
  return {
    origin: 'editorial',
    title: story.title,
    summary: story.summary,
    source: story.source,
    sourceUrl: story.sourceUrl,
    // Already a 0-100 figure on this shape, unlike the user's own rows.
    relevancePercent: Math.round(Math.max(0, Math.min(100, story.relevanceScore))),
    urgency: story.urgency,
    angle: story.angles[0]?.text ?? null,
    storyId: null,
  }
}

/**
 * The user's own top story wins. The editorial briefing is the fallback, which
 * matters most for a brand new account: it has picked no industries yet, so it
 * has no stories, and a strictly personal card would render nothing at all on
 * the one screen a new user lands on.
 */
export function selectTodaysJack(
  userStory: UserStoryRow | null | undefined,
  briefingStory: BriefingStory | null | undefined
): TodaysJack | null {
  if (userStory) return fromUserStory(userStory)
  if (briefingStory) return fromBriefingStory(briefingStory)
  return null
}

/** "Music Business Worldwide · 82% relevant · high", skipping whatever is absent. */
export function jackMetaLine(jack: TodaysJack): string {
  const parts = [jack.source]
  if (jack.relevancePercent !== null) parts.push(`${jack.relevancePercent}% relevant`)
  if (jack.urgency !== null) parts.push(jack.urgency)
  return parts.filter((p) => p.length > 0).join(' · ')
}

/**
 * Where "Draft this post" goes. One of the user's own stories has a row to point
 * at; an editorial pick does not, so it carries the article inline the way the
 * briefing email's deep links already do.
 */
export function jackDraftHref(jack: TodaysJack): string {
  if (jack.storyId) return `/dashboard/content/generate?story=${jack.storyId}`
  const params = new URLSearchParams({
    title: jack.title,
    summary: jack.summary.slice(0, 300),
    src: jack.source,
    url: jack.sourceUrl,
  })
  return `/dashboard/content/generate?${params.toString()}`
}

/** Names which of the two content models the card is showing. */
export function jackOriginLabel(jack: TodaysJack): string {
  return jack.origin === 'yours' ? 'from your industries' : "editor's pick"
}

/**
 * Where "Full briefing" goes. Falls back to the index rather than disappearing:
 * the card can now be fed by the user's own story on a day with no briefing
 * row, and a button that vanishes depending on which content model won reads as
 * a bug rather than as a choice.
 */
export function jackBriefingHref(briefing?: { date: string } | null): string {
  return briefing ? `/briefings/${briefing.date}` : '/briefings'
}
