import { ExternalLink, Newspaper, RefreshCw, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { Button, Card, EmptyState, PageHeader } from '@totalaudiopromo/ui/app'
import { IntelSoftMention } from '@/components/IntelEscalation'
import { InlineAlert } from '@/components/InlineAlert'
import { FilterPills } from '@/components/FilterPills'
import { FilterAccordion, filterGroup } from '@/components/FilterAccordion'
import { RelevanceBadge, UrgencyBadge } from '@/components/StoryBadges'
import { INDUSTRY_OPTIONS } from '@/lib/domain/industries'
import { cleanSummary } from '@/lib/summary'
import { RELEVANCE_OPTIONS, SORT_OPTIONS, TIMEFRAME_OPTIONS, type StoryFilters } from './filters'
import type { Story, StoryFeed } from './useStoryFeed'

export function StoriesView({ feed, filters }: { feed: StoryFeed; filters: StoryFilters }) {
  if (feed.loading) return <StoriesSkeleton />
  if (!feed.user) return null

  return (
    <div>
      <StoriesHeader feed={feed} />
      <StoryFiltersBar feed={feed} filters={filters} />
      <FeedAlerts feed={feed} />
      <FeedResults feed={feed} />
    </div>
  )
}

function StoriesSkeleton() {
  return (
    <div>
      <div className="mb-8">
        <div className="h-8 w-32 bg-white/10 rounded animate-pulse" />
        <div className="h-5 w-64 bg-white/5 rounded animate-pulse mt-2" />
      </div>
      <div className="space-y-4">
        {[1, 2, 3, 4, 5].map((index) => (
          <StorySkeleton key={index} />
        ))}
      </div>
    </div>
  )
}

function StorySkeleton() {
  return (
    <div className="glass-card p-6">
      <div className="flex items-start gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex gap-2">
            <div className="h-6 w-14 bg-white/10 rounded-full animate-pulse" />
            <div className="h-6 w-16 bg-white/10 rounded-full animate-pulse" />
          </div>
          <div className="h-6 w-3/4 bg-white/10 rounded animate-pulse" />
          <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
          <div className="h-4 w-2/3 bg-white/5 rounded animate-pulse" />
          <div className="flex gap-4 mt-2">
            <div className="h-4 w-24 bg-white/5 rounded animate-pulse" />
            <div className="h-4 w-20 bg-white/5 rounded animate-pulse" />
          </div>
        </div>
        <div className="shrink-0 space-y-2">
          <div className="h-9 w-28 bg-white/10 rounded-lg animate-pulse" />
          <div className="h-9 w-28 bg-white/10 rounded-lg animate-pulse" />
        </div>
      </div>
    </div>
  )
}

function StoriesHeader({ feed }: { feed: StoryFeed }) {
  return (
    <PageHeader
      title="Stories"
      description="Trending stories in your industries, scored by relevance."
      actions={
        <div className="flex flex-col items-start sm:items-end gap-1">
          <Button variant="secondary" onClick={feed.refresh} disabled={feed.refreshing}>
            <RefreshCw
              className={`w-4 h-4 ${feed.refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {feed.refreshing ? 'Checking sources…' : 'Refresh'}
          </Button>
          <RefreshStatus notice={feed.refreshNotice} updated={feed.lastRefreshed} />
        </div>
      }
    />
  )
}

function RefreshStatus({ notice, updated }: { notice: string | null; updated: Date | null }) {
  if (notice)
    return (
      <span className="text-xs text-slate-400" role="status">
        {notice}
      </span>
    )
  if (!updated) return null
  return (
    <span className="text-xs text-slate-500">
      Updated {updated.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
    </span>
  )
}

function StoryFiltersBar({ feed, filters }: { feed: StoryFeed; filters: StoryFilters }) {
  const industryOptions = INDUSTRY_OPTIONS.filter((industry) =>
    feed.activeIndustries?.includes(industry.slug)
  ).map((industry) => ({ value: industry.slug, label: industry.label }))

  // Sort leads on a phone: it is the control people reach for most, and the
  // wide layout gives it the same prominence on the right.
  const groups = [
    filterGroup({
      key: 'sort',
      label: 'Sort by',
      options: SORT_OPTIONS,
      value: filters.sort,
      onChange: (value) => feed.applyFilters({ sort: value }),
    }),
    filterGroup({
      key: 'timeframe',
      label: 'Timeframe',
      options: TIMEFRAME_OPTIONS,
      value: filters.timeframe,
      onChange: (value) => feed.applyFilters({ timeframe: value }),
    }),
    filterGroup({
      key: 'relevance',
      label: 'Min relevance',
      options: RELEVANCE_OPTIONS,
      value: filters.minRelevance,
      onChange: (value) => feed.applyFilters({ minRelevance: value }),
    }),
    ...(industryOptions.length > 0
      ? [
          filterGroup({
            key: 'category',
            label: 'Category',
            options: industryOptions,
            value: feed.selectedIndustries,
            onChange: feed.toggleIndustry,
          }),
        ]
      : []),
  ]

  return (
    <div className="mb-6">
      <FilterAccordion groups={groups} />
      <div className="hidden glass-card p-4 md:flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-end">
        <div className="flex flex-wrap items-start gap-6 w-full lg:w-auto">
          <FilterPills
            label="Timeframe"
            options={TIMEFRAME_OPTIONS}
            value={filters.timeframe}
            onChange={(value) => feed.applyFilters({ timeframe: value })}
          />
          <FilterPills
            label="Min relevance"
            options={RELEVANCE_OPTIONS}
            value={filters.minRelevance}
            onChange={(value) => feed.applyFilters({ minRelevance: value })}
          />
          {industryOptions.length > 0 && (
            <FilterPills
              label="Category"
              options={industryOptions}
              value={feed.selectedIndustries}
              onChange={feed.toggleIndustry}
            />
          )}
        </div>
        <FilterPills
          label="Sort by"
          options={SORT_OPTIONS}
          value={filters.sort}
          onChange={(value) => feed.applyFilters({ sort: value })}
          fill
          className="w-full lg:w-auto"
        />
      </div>
    </div>
  )
}

function FeedAlerts({ feed }: { feed: StoryFeed }) {
  return (
    <>
      {feed.fetchError && (
        <InlineAlert tone="error" className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{feed.fetchError}</span>
            <Button variant="secondary" size="sm" onClick={feed.retry}>
              Retry
            </Button>
          </div>
        </InlineAlert>
      )}
      {feed.focusStory && (
        <InlineAlert tone="info" className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Showing the story you followed first. Your filters still apply below it.</span>
            <Button variant="secondary" size="sm" onClick={feed.clearFocus}>
              Show all
            </Button>
          </div>
        </InlineAlert>
      )}
    </>
  )
}

function FeedResults({ feed }: { feed: StoryFeed }) {
  if (feed.visibleStories.length > 0) return <StoryList feed={feed} />
  if (feed.fetchError) return null
  return <EmptyStories industryCount={feed.industryCount} awaiting={feed.awaitingFirstStories} />
}

function StoryList({ feed }: { feed: StoryFeed }) {
  return (
    <div className="space-y-4">
      {feed.visibleStories.map((story) => (
        <StoryCard key={story.id} story={story} />
      ))}
      {feed.hasMore && (
        <div className="text-center pt-2">
          <Button variant="secondary" size="lg" onClick={feed.loadMore} disabled={feed.loadingMore}>
            {feed.loadingMore ? 'Loading…' : 'Load more stories'}
          </Button>
        </div>
      )}
      <div className="pt-2">
        <IntelSoftMention />
      </div>
    </div>
  )
}

function StoryCard({ story }: { story: Story }) {
  const summary = cleanSummary(story.summary ?? '')
  return (
    <Card>
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="flex-1 min-w-0">
          <StoryBadges story={story} />
          <StoryTitle story={story} />
          {summary && <p className="text-slate-300 mb-3 line-clamp-3">{summary}</p>}
          <StoryMetadata story={story} />
        </div>
        <StoryActions story={story} />
      </div>
    </Card>
  )
}

function StoryBadges({ story }: { story: Story }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-2">
      <RelevanceBadge score={story.relevance_score} />
      <UrgencyBadge urgency={story.urgency} />
      {story.status === 'new' && (
        <span className="text-xs font-mono uppercase tracking-wide px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-red-400">
          New
        </span>
      )}
    </div>
  )
}

function StoryTitle({ story }: { story: Story }) {
  const title = (
    <h2 className="text-lg font-semibold text-slate-100 mb-2 group-hover:text-white transition-colors">
      {story.title}
    </h2>
  )
  if (!story.url) return title
  return (
    <a href={story.url} target="_blank" rel="noopener noreferrer" className="group inline-block">
      {title}
    </a>
  )
}

function StoryMetadata({ story }: { story: Story }) {
  const detected = new Date(story.detected_at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
  return (
    <div className="flex items-center gap-4 text-sm text-slate-400">
      {story.source_name && <span>{story.source_name}</span>}
      <span>{detected}</span>
    </div>
  )
}

function StoryActions({ story }: { story: Story }) {
  return (
    <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0 w-full md:w-auto mt-4 md:mt-0">
      <Link
        href={`/dashboard/content/generate?story=${story.id}`}
        className="btn-gradient inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium w-full md:w-auto"
      >
        <Sparkles className="w-4 h-4" />
        Create Jack
      </Link>
      {story.url && (
        <a
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 text-slate-400 hover:text-white transition-colors text-xs py-1 w-full md:w-auto text-center mt-1"
        >
          <ExternalLink className="w-3 h-3" />
          Source
        </a>
      )}
    </div>
  )
}

function EmptyStories({
  industryCount,
  awaiting,
}: {
  industryCount: number | null
  awaiting: boolean
}) {
  const configured = !!industryCount && industryCount > 0
  return (
    <Card padding="none">
      {configured ? (
        <EmptyState
          icon={Newspaper}
          title="Scanning for stories…"
          description={
            awaiting
              ? 'Your industries are set. Your first stories usually arrive within a minute or two, and this page checks for them on its own.'
              : 'Your industries are set. NewsJack scans the news every 5 minutes. Fresh stories will appear here after the next scan, sorted by relevance score.'
          }
          action={
            <Button href="/dashboard/settings" variant="secondary">
              Adjust industries
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Newspaper}
          title="No industries configured yet"
          description="Choose the industries you want to monitor and NewsJack will start surfacing relevant stories here."
          action={<Button href="/dashboard/settings">Configure industries</Button>}
        />
      )}
    </Card>
  )
}
