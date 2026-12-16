// Reddit community adapter: public `.rss` feed per subreddit.
//
// The `.json` endpoints are a login wall on shared/free IPs (they return the
// HTML shell, not JSON) and `.rss` is the only viable free door. Reddit
// rate-limits hard on concurrent requests: six sequential hits from one IP
// returned 429. The fetch loop here must only ever be called serially by a
// caller (the cron) and the results cached, never issued in parallel.
import type { CommunityItem } from './category-source'

const REDDIT_RSS = 'https://www.reddit.com/r/{sub}/.rss'

// Reddit's free .rss feed exposes presence (title, url) but not engagement:
// the media:statistics/media:commentCount fields the old API used are absent
// on today's feeds and the .json endpoints are a login wall. So every Reddit
// item is scored as
// a modest fixed presence heat rather than engagement, and heatScore is not
// used on it (see community-merge.ts).
export const REDDIT_PRESENCE_HEAT = 0.32

type RedditEntry = {
  title: string[]
  link: { href: string }[]
  id: string[]
  published: string[]
  updated?: string[]
}

function stripHtml(s: string): string {
  return s
    .replace(/<\s*\/?\s*[a-zA-Z][^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function entryDate(entry: RedditEntry): string {
  return entry.published?.[0] ?? entry.updated?.[0] ?? new Date().toISOString()
}

async function fetchRedditFeed(url: string): Promise<Response | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'NewsJack/1.0' },
      signal: AbortSignal.timeout(15_000),
    })
    return response.ok ? response : null
  } catch {
    return null
  }
}

function toCommunityItem(entry: RedditEntry): CommunityItem | null {
  const title = stripHtml(String(entry.title?.[0] ?? ''))
  const url = entry.link?.[0]?.href
  if (!title || !url) return null

  return {
    title,
    url,
    sourceLabel: 'Reddit',
    upvotes: 0,
    comments: 0,
    publishedAt: entryDate(entry),
    presenceHeat: REDDIT_PRESENCE_HEAT,
  }
}

/** Fetch one subreddit's feed and return normalised community items. */
export async function fetchRedditItems(subreddit: string): Promise<CommunityItem[]> {
  const url = REDDIT_RSS.replace('{sub}', encodeURIComponent(subreddit))
  const response = await fetchRedditFeed(url)
  if (!response) return []
  return parseAtom(await response.text())
    .map(toCommunityItem)
    .filter((item): item is CommunityItem => item !== null)
}

// Minimal Atom parser for `.rss`-shaped feeds. Kept local (not shared with the
// RSS scan parser) because the namespaces and fields differ: Reddit wraps
// engagement in media:statistics and media:commentCount.
function parseAtom(text: string): RedditEntry[] {
  const entries: RedditEntry[] = []
  const entryRegex = /<entry[^>]*>([\s\S]*?)<\/entry>/gi
  let match: RegExpExecArray | null

  while ((match = entryRegex.exec(text)) !== null) {
    const body = match[1]

    const grab = (tag: string): string[] => {
      const escaped = tag.replace(/:/g, String.raw`\:`)
      const re = new RegExp(
        '<' +
          escaped +
          '[^>]*>(?:\\s*<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</' +
          escaped +
          '>',
        'i'
      )
      const m = re.exec(body)
      return m ? [m[1]] : []
    }
    const linkM = /<link[^>]*href=["']([^"']+)["'][^>]*>/i.exec(body)

    entries.push({
      title: grab('title'),
      link: linkM ? [{ href: linkM[1] }] : [],
      id: grab('id'),
      published: grab('published'),
      updated: grab('updated'),
    })
  }
  return entries
}
