import { FileText, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PageHeader, Card, EmptyState, Button } from '@totalaudiopromo/ui/app'
import { ContentFilters as ContentFilterBar } from './ContentFilters'
import { ContentCard, type LibraryPost } from './ContentCard'
import {
  STATUS_FILTER_COLUMN,
  escapeLikeTerm,
  filtersToQuery,
  groupByDay,
  isDefaultFilters,
  parseContentFilters,
  sinceIso,
  timeline,
  type ContentFilters,
} from './filters'

const PAGE_SIZE = 50
type Supabase = Awaited<ReturnType<typeof createClient>>

async function loadPosts(supabase: Supabase, userId: string, filters: ContentFilters) {
  let query = supabase
    .from('generated_content')
    .select('*, story:stories(title, source_name)', { count: 'exact' })
    .eq('user_id', userId)

  if (filters.platform !== 'all') query = query.eq('platform', filters.platform)
  const since = sinceIso(filters.when)
  if (since) query = query.gte('created_at', since)
  if (filters.status !== 'all') query = query.eq('status', STATUS_FILTER_COLUMN[filters.status])
  const term = escapeLikeTerm(filters.q)
  if (term) query = query.ilike('content', `%${term}%`)

  const order = timeline(filters.status)
  const from = (filters.page - 1) * PAGE_SIZE
  const result = (await query
    .order(order.column, { ascending: order.ascending, nullsFirst: false })
    .range(from, from + PAGE_SIZE - 1)) as {
    data: LibraryPost[] | null
    count: number | null
    error: unknown
  }
  if (result.error) throw new Error('Failed to load the Post Library')
  return { posts: result.data ?? [], count: result.count, order }
}

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const filters = parseContentFilters(await searchParams)
  const result = await loadPosts(supabase, user.id, filters)
  return <ContentPageView {...result} filters={filters} />
}

function ContentPageView({
  posts,
  count,
  order,
  filters,
}: Awaited<ReturnType<typeof loadPosts>> & { filters: ContentFilters }) {
  const groups = groupByDay(posts, new Date(), (post) =>
    order.column === 'scheduled_for' ? post.scheduled_for : post.created_at
  )
  const filtered = !isDefaultFilters(filters)

  return (
    <div>
      <PageHeader title="Post Library" description="Your saved Jacks and Posts in one place." />
      <ContentFilterBar filters={filters} />
      <PostCount count={count} filtered={filtered} />
      <ContentResults posts={posts} groups={groups} filters={filters} filtered={filtered} />
    </div>
  )
}

function PostCount({ count, filtered }: { count: number | null; filtered: boolean }) {
  if (typeof count !== 'number') return null
  return (
    <p className="text-sm text-slate-400 mb-4" aria-live="polite">
      {count} {count === 1 ? 'post' : 'posts'}
      {filtered && ' match these filters'}
    </p>
  )
}

function ContentResults({
  posts,
  groups,
  filters,
  filtered,
}: {
  posts: LibraryPost[]
  groups: ReturnType<typeof groupByDay<LibraryPost>>
  filters: ContentFilters
  filtered: boolean
}) {
  if (posts.length > 0) return <PostGroups groups={groups} filters={filters} />
  if (filtered) return <NoMatches />
  return <NoPosts />
}

function PostGroups({
  groups,
  filters,
}: {
  groups: ReturnType<typeof groupByDay<LibraryPost>>
  filters: ContentFilters
}) {
  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section key={group.key}>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            {group.label}
          </h2>
          <div className="space-y-4">
            {group.items.map((post) => (
              <ContentCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      ))}
      <Pagination
        filters={filters}
        hasNext={groups.flatMap((group) => group.items).length === PAGE_SIZE}
      />
    </div>
  )
}

function Pagination({ filters, hasNext }: { filters: ContentFilters; hasNext: boolean }) {
  if (filters.page === 1 && !hasNext) return null
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-2">
      {filters.page > 1 && (
        <Button
          variant="secondary"
          href={`/dashboard/content${filtersToQuery({ ...filters, page: filters.page - 1 })}`}
        >
          Newer
        </Button>
      )}
      <span className="text-sm text-slate-500">Page {filters.page}</span>
      {hasNext && (
        <Button
          variant="secondary"
          href={`/dashboard/content${filtersToQuery({ ...filters, page: filters.page + 1 })}`}
        >
          Older
        </Button>
      )}
    </nav>
  )
}

function NoMatches() {
  return (
    <Card padding="none">
      <EmptyState
        icon={Search}
        title="No posts match these filters"
        description="Your posts are still here. Widen the timeframe, pick a different platform, or clear the search."
        action={
          <Button href="/dashboard/content" variant="secondary">
            Clear filters
          </Button>
        }
      />
    </Card>
  )
}

function NoPosts() {
  return (
    <Card padding="none">
      <EmptyState
        icon={FileText}
        title="No Posts yet"
        description="When you create a Jack from a Story, its Post will be saved here for easy access and reuse."
        action={<Button href="/dashboard/stories">Browse Stories</Button>}
      />
    </Card>
  )
}
