'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import {
  industriesToQuery,
  sinceIso,
  storyFiltersToQuery,
  type StoryFilters,
  type StoryTimeframe,
} from './filters'
import { pollForFirstStories } from './first-stories-poll'

export interface Story {
  id: string
  title: string
  summary: string | null
  url: string | null
  source_name: string | null
  relevance_score: number | null
  urgency: 'critical' | 'high' | 'medium' | 'low' | null
  status: 'new' | 'viewed' | 'used' | 'dismissed'
  detected_at: string
  metadata: { industry?: string }
}

const PAGE_SIZE = 50

/** A linked story leads the list without appearing twice in its filtered page. */
function withFocusFirst(stories: Story[], focus: Story | null): Story[] {
  if (!focus) return stories
  return [focus, ...stories.filter((story) => story.id !== focus.id)]
}

function useSelectedIndustries(selected: string[], active: string[] | null): string[] {
  const selectedKey = selected.join(',')
  const activeKey = (active ?? []).join(',')
  return useMemo(
    () =>
      industriesToQuery(
        selectedKey.split(',').filter(Boolean),
        activeKey.split(',').filter(Boolean)
      ),
    [selectedKey, activeKey]
  )
}

async function fetchStories(
  userId: string,
  offset: number,
  filters: StoryFilters,
  industries: string[]
): Promise<Story[]> {
  const supabase = createClient()
  let query = supabase.from('stories').select('*').eq('user_id', userId)

  if (industries.length > 0) query = query.in('metadata->>industry', industries)
  const since = sinceIso(filters.timeframe)
  if (since) query = query.gte('detected_at', since)
  if (filters.minRelevance > 0) query = query.gte('relevance_score', filters.minRelevance)

  query =
    filters.sort === 'recent'
      ? query
          .order('detected_at', { ascending: false })
          .order('relevance_score', { ascending: false, nullsFirst: false })
      : query
          .order('relevance_score', { ascending: false, nullsFirst: false })
          .order('detected_at', { ascending: false })

  const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1)
  if (error) throw error
  return (data as Story[]) || []
}

interface ViewerState {
  user: User | null
  ready: boolean
  industryCount: number | null
  activeIndustries: string[] | null
}

function useViewer(): ViewerState {
  const [state, setState] = useState<ViewerState>({
    user: null,
    ready: false,
    industryCount: null,
    activeIndustries: null,
  })

  useEffect(() => {
    async function loadViewer() {
      const supabase = createClient()
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError || !auth.user) {
        setState({ user: null, ready: true, industryCount: null, activeIndustries: [] })
        return
      }

      const { data, error } = await supabase
        .from('user_industries')
        .select('industry_slug')
        .eq('user_id', auth.user.id)
        .eq('is_active', true)
      const slugs = error ? [] : (data ?? []).map((row) => row.industry_slug as string)
      if (error) console.error('Failed to load user industries', error)
      setState({
        user: auth.user,
        ready: true,
        industryCount: slugs.length,
        activeIndustries: slugs,
      })
    }

    void loadViewer()
  }, [])

  return state
}

function useFocusedStory(user: User | null, focusId: string | null): Story | null {
  const [story, setStory] = useState<Story | null>(null)

  useEffect(() => {
    let active = true
    if (!user || !focusId) {
      setStory(null)
      return
    }
    const storyId = focusId
    const userId = user.id

    async function loadFocus() {
      const { data, error } = await createClient()
        .from('stories')
        .select('*')
        .eq('id', storyId)
        .eq('user_id', userId)
        .maybeSingle()
      if (error) console.error('Failed to load linked story', error)
      if (active) setStory(error ? null : (data as Story))
    }

    void loadFocus()
    return () => {
      active = false
    }
  }, [user, focusId])

  return story
}

interface FeedState {
  stories: Story[]
  loading: boolean
  loadingMore: boolean
  fetchError: string | null
  hasMore: boolean
  lastRefreshed: Date | null
  loadFirstPage: (showSpinner: boolean) => Promise<void>
  loadMore: () => Promise<void>
}

/**
 * The filters with an identity that only changes when their contents do.
 *
 * `loadFirstPage` depends on the filters, and the effect that calls it
 * depends on `loadFirstPage`, so a caller passing a fresh object each render
 * refetches on every render, and each refetch's setState is the next render.
 * That loop shipped in #122 and one open Stories tab was measured at 7,104
 * stories requests in 15 seconds against production on 5 Sep 2026. Keying
 * on the serialised value here means no caller can reintroduce it.
 */
function useStableFilters(filters: StoryFilters): StoryFilters {
  const key = JSON.stringify(filters)
  return useMemo(() => JSON.parse(key) as StoryFilters, [key])
}

function usePagedStories(
  viewer: ViewerState,
  unstableFilters: StoryFilters,
  selectedIndustries: string[]
): FeedState {
  const filters = useStableFilters(unstableFilters)
  const [stories, setStories] = useState<Story[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null)

  const loadFirstPage = useCallback(
    async (showSpinner: boolean) => {
      if (!viewer.user) return setLoading(false)
      if (showSpinner) setLoading(true)
      setFetchError(null)
      try {
        const page = await fetchStories(viewer.user.id, 0, filters, selectedIndustries)
        setStories(page)
        setHasMore(page.length === PAGE_SIZE)
        setLastRefreshed(new Date())
      } catch {
        setFetchError("Couldn't load your stories. Check your connection and try again.")
      } finally {
        if (showSpinner) setLoading(false)
      }
    },
    [viewer.user, filters, selectedIndustries]
  )

  useEffect(() => {
    if (!viewer.ready || viewer.activeIndustries === null) return
    void loadFirstPage(true)
  }, [viewer.ready, viewer.activeIndustries, loadFirstPage])

  const loadMore = useCallback(async () => {
    if (!viewer.user) return
    setLoadingMore(true)
    try {
      const page = await fetchStories(viewer.user.id, stories.length, filters, selectedIndustries)
      setStories((current) => [...current, ...page])
      setHasMore(page.length === PAGE_SIZE)
    } catch {
      setFetchError("Couldn't load more stories. Try again.")
    } finally {
      setLoadingMore(false)
    }
  }, [viewer.user, stories.length, filters, selectedIndustries])

  return {
    stories,
    loading,
    loadingMore,
    fetchError,
    hasMore,
    lastRefreshed,
    loadFirstPage,
    loadMore,
  }
}

function useRefresh(user: User | null, reload: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false)
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user || refreshing) return
    setRefreshing(true)
    setRefreshNotice(null)
    try {
      const response = await fetch('/api/engine/scan', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (response.status === 429) {
        setRefreshNotice(`Already refreshed. Try again in ${data.retryInSeconds ?? 60}s.`)
        return
      }
      if (!response.ok)
        return setRefreshNotice("Couldn't check for new stories. Try again shortly.")
      await reload()
      const count = typeof data.stories === 'number' ? data.stories : 0
      setRefreshNotice(
        count > 0
          ? `Found ${count} new ${count === 1 ? 'story' : 'stories'}.`
          : 'No new stories since the last scan.'
      )
    } catch {
      setRefreshNotice("Couldn't check for new stories. Try again shortly.")
    } finally {
      setRefreshing(false)
    }
  }, [user, refreshing, reload])

  return { refreshing, refreshNotice, refresh }
}

/** True while an empty, configured feed is being re-read on a timer. */
function useFirstStoriesPoll(viewer: ViewerState, feed: FeedState): boolean {
  const [windowOver, setWindowOver] = useState(false)
  const reload = useRef(feed.loadFirstPage)
  reload.current = feed.loadFirstPage
  const waiting =
    !!viewer.industryCount && !feed.loading && !feed.fetchError && feed.stories.length === 0
  const polling = waiting && !windowOver

  useEffect(() => {
    if (!polling) return
    return pollForFirstStories(
      () => reload.current(false),
      () => setWindowOver(true)
    )
  }, [polling])

  return polling
}

export function useStoryFeed({
  filters,
  focusId,
  navigate,
}: {
  filters: StoryFilters
  focusId: string | null
  navigate: (path: string) => void
}) {
  const viewer = useViewer()
  const selectedIndustries = useSelectedIndustries(filters.industries, viewer.activeIndustries)
  const feed = usePagedStories(viewer, filters, selectedIndustries)
  const focusStory = useFocusedStory(viewer.user, focusId)
  const refresh = useRefresh(viewer.user, () => feed.loadFirstPage(false))
  const awaitingFirstStories = useFirstStoriesPoll(viewer, feed)

  function applyFilters(next: Partial<StoryFilters>) {
    navigate(`/dashboard/stories${storyFiltersToQuery({ ...filters, ...next })}`)
  }

  function toggleIndustry(slug: string) {
    const selected = selectedIndustries.includes(slug)
    const next = selected
      ? selectedIndustries.filter((industry) => industry !== slug)
      : [...selectedIndustries, slug]
    if (next.length === 0) return
    const allSelected = next.length === (viewer.activeIndustries?.length ?? 0)
    applyFilters({ industries: allSelected ? [] : next })
  }

  return {
    ...viewer,
    ...feed,
    ...refresh,
    focusStory,
    awaitingFirstStories,
    selectedIndustries,
    visibleStories: withFocusFirst(feed.stories, focusStory),
    applyFilters,
    toggleIndustry,
    clearFocus: () => navigate('/dashboard/stories'),
    retry: () => window.location.reload(),
  }
}

export type StoryFeed = ReturnType<typeof useStoryFeed>
