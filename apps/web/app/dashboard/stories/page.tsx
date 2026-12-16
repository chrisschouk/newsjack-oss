'use client'

import { useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLiveRef, useWebMCPTools } from '@/lib/webmcp/useWebMCPTools'
import { parseStoryFilters, type StoryFilters } from './filters'
import { StoriesView } from './StoriesView'
import { useStoryFeed, type StoryFeed } from './useStoryFeed'
import { storiesPageTools } from './webmcp-tools'

export const dynamic = 'force-dynamic'

/**
 * Registers the page's WebMCP tools once and lets them read the feed as it is
 * at call time. Registering once matters: re-registering on every feed update
 * would unregister mid-call, and until Chrome 153 that cancels the call.
 */
function useStoriesWebMCPTools(
  feed: StoryFeed,
  filters: StoryFilters,
  navigate: (path: string) => void
) {
  const page = useLiveRef({
    filters,
    stories: feed.visibleStories,
    loading: feed.loading,
    activeIndustries: feed.activeIndustries,
    applyFilters: feed.applyFilters,
    navigate,
  })
  useWebMCPTools(() => storiesPageTools(page))
}

export default function StoriesPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  // Keyed on the query string, not on the searchParams object: the feed
  // hook fetches whenever `filters` changes identity, so a fresh object on
  // every render is a refetch on every render. See usePagedStories.
  const query = searchParams.toString()
  const filters = useMemo(() => parseStoryFilters(new URLSearchParams(query)), [query])
  const feed = useStoryFeed({
    filters,
    focusId: searchParams.get('id'),
    navigate: (path) => router.replace(path, { scroll: false }),
  })
  useStoriesWebMCPTools(feed, filters, (path) => router.push(path))

  return <StoriesView feed={feed} filters={filters} />
}
