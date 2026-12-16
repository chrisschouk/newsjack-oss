import type { Briefing, BriefingStory } from '@/lib/briefings-data'
import { siteUrl } from '@/lib/site'

/**
 * A briefing as `/api/briefings` serves it: everything the public page prints,
 * nothing it withholds. `readyToPost` is the copy-ready lead draft that goes
 * out in the email and is not on the page, so it is not in the JSON either.
 */
export type PublicBriefingStory = Omit<BriefingStory, 'readyToPost'>

export type PublicBriefing = Omit<Briefing, 'stories'> & {
  stories: PublicBriefingStory[]
}

export function toPublicBriefing(briefing: Briefing): PublicBriefing {
  return {
    ...briefing,
    stories: briefing.stories.map(({ readyToPost: _withheld, ...story }) => story),
  }
}

/** One line of the `/briefings` index: where it is and what it is called. */
export interface BriefingIndexEntry {
  date: string
  headline: string
  url: string
  storyCount: number
}

export function toBriefingIndexEntry(briefing: Briefing): BriefingIndexEntry {
  return {
    date: briefing.date,
    headline: briefing.headline,
    url: `${siteUrl()}/briefings/${briefing.date}`,
    storyCount: briefing.stories.length,
  }
}
