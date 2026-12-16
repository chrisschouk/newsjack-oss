// Community heat scoring and the single-score blend.
//
// This is the one place both numbers live so rebalancing the weight is a
// one-line change, testable in isolation. `heatScore` normalises raw
// engagement (upvotes, comments) into a 0..1 community heat value on a
// log scale - a comment thread with hundreds of upvotes should read as
// "hot" without a single huge post saturating the curve. `blendRelevance`
// combines editorial RSS relevance with heat into the single stored score
// the whole product already reads.

export interface Engagement {
  upvotes: number
  comments: number
}

// editorial weight assumes the RSS scan produced a relevance already; a
// community-only story arrives with editorial = 0.
const EDITORIAL_WEIGHT = 0.6
const HEAT_WEIGHT = 0.4
const MIN_SCORE = 0.05

/** Normalise raw engagement into a 0..1 community heat value. */
export function heatScore(e: Engagement): number {
  const upvotes = Math.max(0, e.upvotes || 0)
  const comments = Math.max(0, e.comments || 0)
  if (upvotes === 0 && comments === 0) return 0

  // Log-scaled so a 5k-upvote post lands near 1 without a single megapost
  // pegging the scale. Comments are weighted harder than upvotes (a debate is
  // more newsjackable than a thumbs-up), so give them a higher share.
  const upvoteTerm = Math.log(1 + upvotes) / Math.log(1 + 5000)
  const commentTerm = Math.log(1 + comments) / Math.log(1 + 500)
  const combined = 0.55 * upvoteTerm + 0.45 * commentTerm

  return clamp01(combined)
}

/** Blend editorial relevance with community heat into one 0..1 score. */
export function blendRelevance(editorial: number, heat: number): number {
  const blended = EDITORIAL_WEIGHT * clamp01(editorial) + HEAT_WEIGHT * clamp01(heat)
  // A community-only story (editorial 0) still needs to clear the store floor
  // to surface, so floor the output rather than letting 0 editorial zero it.
  return clamp01(Math.max(blended, MIN_SCORE))
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}