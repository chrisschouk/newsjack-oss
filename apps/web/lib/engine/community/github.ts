// GitHub adapter: public Search API for issues and PRs, free at low volume.
//
// api.github.com/search/issues needs no token for public, low-volume calls and
// is best-effort: a 403 (rate limit) or 5xx degrades to an empty result, never
// a hard failure. Like HN, this source lights up only for tech.
import type { CommunityItem } from './category-source'

const GITHUB_SEARCH_URL = 'https://api.github.com/search/issues'

interface GitHubItem {
  title: string
  html_url: string
  comments: number
  created_at: string
}

/** Fetch recent high-comment GitHub issues/PRs and normalise them. */
export async function fetchGitHubItems(query = 'music industry', limit = 30): Promise<CommunityItem[]> {
  const params = new URLSearchParams({
    q: `${query} is:public`,
    sort: 'comments',
    order: 'desc',
    per_page: String(limit),
  })
  let res: Response
  try {
    res = await fetch(`${GITHUB_SEARCH_URL}?${params}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    return []
  }
  if (!res.ok) return []

  let body: { items?: GitHubItem[] }
  try {
    body = (await res.json()) as { items?: GitHubItem[] }
  } catch {
    return []
  }

  return (body.items ?? [])
    .filter((i) => i.title && i.html_url)
    .map((i) => ({
      title: i.title,
      url: i.html_url,
      sourceLabel: 'GitHub',
      upvotes: 0, // GitHub has no upvote analogue; comments carry the signal
      comments: i.comments,
      publishedAt: i.created_at,
    }))
}