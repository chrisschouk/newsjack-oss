// Unified community source dispatch.
//
// The cron calls fetchCommunityItems(industry) once and gets every source's
// normalised items merged, in source order. Sources are fetched serially -
// Reddit in particular 429s on concurrent hits - and a single source failure
// degrades to the others, never aborting the run.
import type { CommunityItem } from './category-source'
import { communitySourcesFor } from './category-source'
import { fetchRedditItems } from './reddit'
import { fetchHackerNewsItems } from './hackernews'
import { fetchGitHubItems } from './github'

export async function fetchCommunityItems(industry: string): Promise<CommunityItem[]> {
  const sources = communitySourcesFor(industry)
  const items: CommunityItem[] = []

  // Reddit: serial, one sub at a time, so we never trip the 429-on-concurrent
  // rejection the RSS scan hit with Reddit before.
  for (const sub of sources.reddit) {
    const subItems = await fetchRedditItems(sub)
    items.push(...subItems)
  }

  if (sources.hackernews) {
    items.push(...(await fetchHackerNewsItems()))
  }

  if (sources.github) {
    items.push(...(await fetchGitHubItems()))
  }

  return items
}