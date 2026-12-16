// The C-merge rule: a community item either amplifies an existing RSS story
// or becomes a standalone new story row, never both.
//
// Matching is by exact title, then entity/token overlap, then URL. An
// unmatched item with meaningful heat inserts a new row; an unmatched item
// with negligible heat is dropped (below the store floor). This keeps
// near-identical stories out of the user's feed while still surfacing
// genuinely new community conversations.
import type { CommunityItem } from './community/category-source'
import { heatScore, blendRelevance } from './community-scoring'

export interface ExistingStory {
  id: string
  title: string
  relevance_score: number
  /** Existing metadata (jsonb) so amplify merges rather than replaces it. */
  metadata?: Record<string, unknown> | null
  url?: string
}

export interface CommunityMatch {
  storyId: string
  /** The matched existing story, retained so amplify merges its metadata. */
  story: ExistingStory
  item: CommunityItem
  heat: number
  blendedScore: number
}

export interface CommunityInsert {
  title: string
  url: string
  sourceLabel: string
  heat: number
  blendedScore: number
  publishedAt: string
}

export interface MergePlan {
  matches: CommunityMatch[]
  inserts: CommunityInsert[]
  dropped: number
}

// A community-only item must clear the same floor the RSS scanner applies, so
// a dead thread with two upvotes does not create a row.
const MIN_INSERT_SCORE = 0.4

function normalizeTitle(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 3)
  )
}

function overlaps(aTitle: string, bTitle: string): boolean {
  const a = normalizeTitle(aTitle)
  const b = normalizeTitle(bTitle)
  if (a.size === 0 || b.size === 0) return false
  let hits = 0
  for (const t of a) if (b.has(t)) hits++
  return hits >= 2
}

function findMatch(item: CommunityItem, stories: ExistingStory[]): ExistingStory | undefined {
  // Exact title match wins.
  const exact = stories.find((s) => s.title.toLowerCase() === item.title.toLowerCase())
  if (exact) return exact
  // Same thread URL is the next-strongest signal.
  const sameUrl = stories.find((s) => s.url && s.url.toLowerCase() === item.url.toLowerCase())
  if (sameUrl) return sameUrl
  // Entity/token overlap.
  return stories.find((s) => overlaps(s.title, item.title))
}

/** Decide, for every community item, whether it amplifies, inserts, or drops. */
export function planCommunityMerge(items: CommunityItem[], stories: ExistingStory[]): MergePlan {
  const matches: CommunityMatch[] = []
  const inserts: CommunityInsert[] = []
  let dropped = 0

  for (const item of items) {
    // Presence-only sources (Reddit) carry a fixed heat; engagement sources
    // (HN, GitHub) are scored from their real votes/comments.
    const heat = item.presenceHeat ?? heatScore(item)
    const existing = findMatch(item, stories)

    if (existing) {
      const blendedScore = blendRelevance(existing.relevance_score, heat)
      matches.push({ storyId: existing.id, story: existing, item, heat, blendedScore })
      continue
    }

    const blendedScore = blendRelevance(0, heat)
    // For a community-only insert, the KTD says the stored score equals the
    // heat itself (blendRelevance with editorial 0 would halve it). Floored to
    // the store floor so a dead thread never creates a row.
    const insertScore = Math.max(heat, MIN_INSERT_SCORE)
    if (blendedScore < MIN_INSERT_SCORE && heat < MIN_INSERT_SCORE) {
      dropped += 1
    } else {
      inserts.push({
        title: item.title,
        url: item.url,
        sourceLabel: item.sourceLabel,
        heat,
        blendedScore: insertScore,
        publishedAt: item.publishedAt,
      })
    }
  }

  return { matches, inserts, dropped }
}
/**
 * The inserts that can actually land for one owner.
 *
 * The planner only sees the stories it was handed, a recent window of the
 * owner's industry. A URL the owner already holds outside that window would
 * plan as an insert and hit `stories_user_url_unique`, which is how the
 * community cron came to fail three runs in four by 6 Sep 2026. The caller asks
 * the database which of the planned URLs the owner holds and passes them here;
 * a URL listed twice in one run is kept once for the same reason.
 */
export function unheldInserts(inserts: CommunityInsert[], held: Set<string>): CommunityInsert[] {
  const seen = new Set(held)
  const kept: CommunityInsert[] = []
  for (const insert of inserts) {
    if (seen.has(insert.url)) continue
    seen.add(insert.url)
    kept.push(insert)
  }
  return kept
}
