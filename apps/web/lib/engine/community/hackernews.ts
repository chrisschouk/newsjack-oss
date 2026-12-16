// Hacker News adapter: Algolia search API, free and keyless.
//
// hn.algolia.com/api/v1/search needs no API key and returns `points` and
// `num_comments` directly. Tech is the only industry that gets this source
// (see category-source.ts); the query stays fixed rather than per-story so a
// single cached pass covers the whole lane.
import type { CommunityItem } from './category-source'

const ALGOLIA_SEARCH_URL = 'https://hn.algolia.com/api/v1/search'

interface AlgoliaHit {
  title?: string
  objectID: string
  points?: number
  num_comments?: number
  created_at: string
  url?: string
}

/** Fetch the top recent Hacker News stories and normalise them. */
export async function fetchHackerNewsItems(query = 'tech', limit = 30): Promise<CommunityItem[]> {
  const params = new URLSearchParams({
    query,
    tags: 'story',
    hitsPerPage: String(limit),
  })
  let res: Response
  try {
    res = await fetch(`${ALGOLIA_SEARCH_URL}?${params}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    return []
  }
  if (!res.ok) return []

  let body: { hits?: AlgoliaHit[] }
  try {
    body = (await res.json()) as { hits?: AlgoliaHit[] }
  } catch {
    return []
  }

  return (body.hits ?? [])
    .filter((h) => h.title && h.objectID)
    .map((h) => ({
      title: h.title as string,
      url: h.url ?? `https://news.ycombinator.com/item?id=${h.objectID}`,
      sourceLabel: 'Hacker News',
      upvotes: h.points ?? 0,
      comments: h.num_comments ?? 0,
      publishedAt: h.created_at,
    }))
}