// Curated community source lists, one per newsjack industry.
//
// These mirror the RSS source curation in `apps/web/lib/engine/sources.ts`:
// fixed per industry, no per-user selection yet. The last30days playbook proved
// subreddit curation beats generic "Reddit news" - a curated sub list gives you
// "what the people in these channels are actively debating", not r/all noise.
//
// Reddit's `.rss` endpoint is free but rate-limits hard on concurrent hits (six
// simultaneous requests from one IP returned 429 in earlier probes). The
// adapters that consume these lists must fetch serially and cache. HN and
// GitHub only light up for tech, where they are strongest.

import { isIndustrySlug, type IndustrySlug } from '@/lib/domain/industries'

export type CommunitySourceKind = 'reddit' | 'hackernews' | 'github'

export interface CommunityItem {
  title: string
  url: string
  /** Where the item came from: "Reddit", "Hacker News", "GitHub". */
  sourceLabel: string
  upvotes: number
  comments: number
  publishedAt: string
  /**
   * Fixed heat for sources that expose presence but not engagement (Reddit's
   * free .rss carries no votes/comments). When set it overrides the
   * engagement-derived heatScore; see community-merge.ts.
   */
  presenceHeat?: number
}

export type CommunitySourceConfig = Record<IndustrySlug, string[]>

// Subreddits per industry, curated by hand. The lists are deliberately small
// and code-reviewed; adding a sub is a config change here.
export const COMMUNITY_SUBREDDITS: CommunitySourceConfig = {
  music: ['music', 'indieheads', 'EDM', 'popheads', 'WeAreTheMusicMakers'],
  tech: ['technology', 'programming', 'webdev'],
  marketing: ['marketing', 'socialmedia'],
  'live-touring': ['musicindustry', 'livesound'],
  'sync-licensing': ['musicindustry'],
  'radio-podcast': ['podcasting', 'radio'],
}

// HN and GitHub are tech-only: they are free keyless signals where they are
// strong, and near-silence for the other five industries.
export const TECH_SOURCES: Partial<Record<IndustrySlug, CommunitySourceKind[]>> = {
  tech: ['hackernews', 'github'],
}

export interface CommunitySources {
  reddit: string[]
  hackernews: boolean
  github: boolean
}

/**
 * `industry` arrives as plain text from `user_industries`, which has no check
 * constraint, so a row can name an industry this build no longer offers. That
 * used to be an untyped index returning undefined; it is now narrowed once,
 * here, and the answer for an unknown slug is the same as it always was: no
 * community sources.
 */
export function communitySourcesFor(industry: string): CommunitySources {
  if (!isIndustrySlug(industry)) return { reddit: [], hackernews: false, github: false }

  const reddit = COMMUNITY_SUBREDDITS[industry] ?? []
  const extra = TECH_SOURCES[industry] ?? []
  return {
    reddit,
    hackernews: extra.includes('hackernews'),
    github: extra.includes('github'),
  }
}