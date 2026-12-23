import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { calculateUrgency, normalisePublicationDate } from '@/lib/engine/policy'
import { HttpRssParser, type RssParser, type FeedItem } from '@/lib/engine/rss-parser'
import { scoreStoryDetailed, MIN_RELEVANCE_TO_STORE } from '@/lib/engine/score'
import { insertStories, type StoryInsertRow } from '@/lib/engine/story-insert'
import {
  createShadowBudget,
  jevShadowScore,
  type JevShadowRow,
  type ShadowBudget,
} from '@/lib/engine/jev-shadow'
import {
  buildFeedJobs,
  jobIndustries,
  type CustomSourceRow,
  type DisabledSourceRow,
  type FeedJob,
} from '@/lib/engine/scan-feeds'
import {
  loadRejections,
  recordRejections,
  rejectionRow,
  type Rejection,
  type RejectionSet,
} from '@/lib/engine/scan-rejections'
import type { Database } from '@/lib/database.types'

/**
 * Which of these users already hold each article, in one query per source.
 *
 * This used to be a query per article. A source carrying twenty items meant
 * twenty sequential round trips, and the scan is the only route in the product
 * that has ever timed out in production.
 */
async function alreadyStoredBy(
  supabase: SupabaseClient,
  articles: FeedItem[],
  userIds: string[]
): Promise<Map<string, Set<string>>> {
  const holders = new Map<string, Set<string>>()
  const links = Array.from(new Set(articles.map((a) => a.link).filter(Boolean)))
  if (links.length === 0) return holders

  const { data, error } = await supabase
    .from('stories')
    .select('url, user_id')
    .in('url', links)
    .in('user_id', userIds)

  // Guessing here means re-storing every article in the feed, so the caller
  // skips the source instead.
  if (error) throw new Error(`Dedupe check failed: ${error.message}`)

  for (const row of data ?? []) {
    const users = holders.get(row.url) ?? new Set<string>()
    users.add(row.user_id)
    holders.set(row.url, users)
  }
  return holders
}

type StoryInsert = StoryInsertRow

export type ScanResult = {
  stories: number
  industries: string[]
  message: string
  /** Model scoring calls made this tick. */
  scored: number
  /** Scores skipped because the article was already turned down. */
  rejectionsReused: number
}

export type ScanOptions = {
  // Restrict the scan to a single user. The cron scans everyone; the Refresh
  // button on the stories page scans only the person who pressed it, so one
  // impatient user cannot make everybody else's LLM calls run early.
  onlyUserId?: string
  /** Feed parser override — inject a FakeRssParser in tests. */
  parser?: RssParser
  /**
   * Stop scoring once this much time has passed. The route's maxDuration is
   * 300s and a hard kill loses the response, so the default leaves a minute
   * of headroom. Unscored articles are picked up next tick: the dedupe in
   * alreadyStoredBy only skips what was actually stored, and scan_rejections
   * only what was actually scored.
   */
  budgetMs?: number
}

const DEFAULT_BUDGET_MS = 240_000

type IndustryRow = { industry_slug: string; user_id: string; focus?: string | null }
type IndustryUsers = Record<string, string[]>
/** Focus text by `${industry}\0${userId}`; absent means no focus. */
type FocusByUser = Map<string, string>
type UserKeywords = Map<string, string[]>

/** Everything one tick shares, so the per-article functions take one argument. */
type ScanContext = {
  supabase: SupabaseClient
  focusByUser: FocusByUser
  userKeywords: UserKeywords
  shadowBudget: ShadowBudget
  deadline: number
  counts: { scored: number; rejectionsReused: number }
}

async function loadIndustryRows(
  supabase: SupabaseClient,
  onlyUserId?: string
): Promise<IndustryRow[]> {
  let withFocusQuery = supabase
    .from('user_industries')
    .select('industry_slug, user_id, focus')
    .eq('is_active', true)
  if (onlyUserId) withFocusQuery = withFocusQuery.eq('user_id', onlyUserId)
  const withFocus = await withFocusQuery
  if (!withFocus.error) return (withFocus.data as IndustryRow[] | null) ?? []

  console.error('Focus column unavailable, scanning without it:', withFocus.error)
  let withoutFocusQuery = supabase
    .from('user_industries')
    .select('industry_slug, user_id')
    .eq('is_active', true)
  if (onlyUserId) withoutFocusQuery = withoutFocusQuery.eq('user_id', onlyUserId)
  const withoutFocus = await withoutFocusQuery
  if (withoutFocus.error) {
    console.error('Failed to load user industries:', withoutFocus.error)
    throw new Error('Failed to load user industries')
  }
  return (withoutFocus.data as IndustryRow[] | null) ?? []
}

/**
 * Active custom feeds. A failure scans the built-in feeds alone rather than
 * failing the tick: custom feeds were never scanned before 13 Dec 2026, so
 * losing them for one pass is no worse than the old behaviour.
 */
async function loadCustomSources(
  supabase: SupabaseClient,
  onlyUserId?: string
): Promise<CustomSourceRow[]> {
  let query = supabase
    .from('user_sources')
    .select('user_id, name, url, industry_slug')
    .eq('is_active', true)
  if (onlyUserId) query = query.eq('user_id', onlyUserId)
  const { data, error } = await query
  if (error) {
    console.error('Failed to load custom sources (scanning built-in feeds only):', error)
    return []
  }
  return (data as CustomSourceRow[] | null) ?? []
}

/** Built-in feeds people switched off. A failure scans them as before. */
async function loadDisabledSources(
  supabase: SupabaseClient,
  onlyUserId?: string
): Promise<DisabledSourceRow[]> {
  let query = supabase.from('disabled_global_sources').select('user_id, source_name')
  if (onlyUserId) query = query.eq('user_id', onlyUserId)
  const { data, error } = await query
  if (error) {
    console.error('Failed to load disabled sources (scanning every built-in feed):', error)
    return []
  }
  return (data as DisabledSourceRow[] | null) ?? []
}

function groupIndustryUsers(rows: IndustryRow[]): IndustryUsers {
  const grouped: IndustryUsers = {}
  for (const row of rows) {
    const users = (grouped[row.industry_slug] ??= [])
    users.push(row.user_id)
  }
  return grouped
}

function focusId(industry: string, userId: string): string {
  return `${industry}\u0000${userId}`
}

function focusLookup(rows: IndustryRow[]): FocusByUser {
  const lookup: FocusByUser = new Map()
  for (const row of rows) {
    lookup.set(focusId(row.industry_slug, row.user_id), (row.focus ?? '').trim())
  }
  return lookup
}

async function loadUserKeywords(
  supabase: SupabaseClient,
  userIds: string[]
): Promise<UserKeywords> {
  const keywords: UserKeywords = new Map()
  if (userIds.length === 0) return keywords

  const { data, error } = await supabase
    .from('user_keywords')
    .select('user_id, keyword')
    .in('user_id', userIds)
  if (error) {
    console.error('Failed to load user keywords (continuing without boost):', error)
    return keywords
  }

  for (const row of data ?? []) {
    if (!row.keyword) continue
    const values = keywords.get(row.user_id) ?? []
    values.push(String(row.keyword).toLowerCase())
    keywords.set(row.user_id, values)
  }
  return keywords
}

function uniqueArticles(items: FeedItem[]): FeedItem[] {
  const byLink = new Map<string, FeedItem>()
  for (const article of items) {
    if (article.link && !byLink.has(article.link)) byLink.set(article.link, article)
  }
  return Array.from(byLink.values())
}

function boostedRelevance(
  relevance: number,
  userId: string,
  haystack: string,
  keywords: UserKeywords
): number {
  const userKeywords = keywords.get(userId)
  if (!userKeywords) return relevance
  return userKeywords.some((keyword) => haystack.includes(keyword))
    ? Math.min(relevance + 0.15, 1)
    : relevance
}

/**
 * The people still waiting for an article, grouped by focus text. A score
 * depends on industry and focus, so each group costs one model call.
 */
function groupByFocus(
  userIds: string[],
  industry: string,
  focusByUser: FocusByUser
): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  for (const userId of userIds) {
    const focus = focusByUser.get(focusId(industry, userId)) ?? ''
    const members = groups.get(focus) ?? []
    members.push(userId)
    groups.set(focus, members)
  }
  return groups
}

function storyRows(
  article: FeedItem,
  job: FeedJob,
  recipients: string[],
  focused: boolean,
  relevance: number,
  keywords: UserKeywords,
  jevShadow: JevShadowRow | null
): StoryInsert[] {
  const detectedAt = normalisePublicationDate(article.pubDate)
  const haystack = `${article.title} ${article.summary}`.toLowerCase()
  return recipients.map((userId) => {
    const boosted = boostedRelevance(relevance, userId, haystack, keywords)
    return {
      user_id: userId,
      title: article.title,
      summary: article.summary,
      url: article.link,
      source_name: job.source.name,
      relevance_score: boosted,
      urgency: calculateUrgency(detectedAt),
      status: 'new',
      detected_at: detectedAt,
      // A boost or a focus makes the score one reader's preference. Both are
      // marked so the public briefing can rank by news value instead
      // (lib/briefings/select.ts). The focus text itself is not copied here.
      metadata: {
        industry: job.industry,
        ...(article.publisher ? { publisher: article.publisher } : {}),
        ...(boosted === relevance ? {} : { base_relevance: relevance }),
        ...(focused ? { focused: true } : {}),
      },
      ...(jevShadow ?? {}),
    }
  })
}

async function rowsForArticle(
  ctx: ScanContext,
  article: FeedItem,
  job: FeedJob,
  pendingUserIds: string[],
  rejections: RejectionSet,
  rejected: Rejection[]
): Promise<StoryInsert[]> {
  const rows: StoryInsert[] = []
  const groups = groupByFocus(pendingUserIds, job.industry, ctx.focusByUser)

  for (const [focus, recipients] of groups) {
    if (rejections.has(article.link, focus)) {
      ctx.counts.rejectionsReused += 1
      continue
    }
    const scored = await scoreStoryDetailed(
      article.title,
      article.summary,
      job.industry,
      focus || null
    )
    ctx.counts.scored += 1
    if (scored.score < MIN_RELEVANCE_TO_STORE) {
      // Only a model's judgement is remembered. A keyword fallback after a
      // failed call is a guess, and caching it would hide the story for a week.
      if (scored.source === 'ai') {
        rejected.push(rejectionRow(article.link, job.industry, focus, scored.score))
      }
      continue
    }

    // Shadow-only: scored once per group, same inputs as the stored score,
    // and attached to every recipient row below without touching
    // relevance_score or the storage decision above. See jev-shadow.ts.
    const jevShadow = await jevShadowScore(
      article.title,
      article.summary,
      job.industry,
      focus || null,
      ctx.shadowBudget
    )
    rows.push(
      ...storyRows(
        article,
        job,
        recipients,
        focus !== '',
        scored.score,
        ctx.userKeywords,
        jevShadow
      )
    )
  }
  return rows
}

async function scanJob(ctx: ScanContext, job: FeedJob, articles: FeedItem[]): Promise<number> {
  let holders: Map<string, Set<string>>
  try {
    holders = await alreadyStoredBy(ctx.supabase, articles, job.userIds)
  } catch (error) {
    console.error(`Dedupe check failed for ${job.source.name}:`, error)
    return 0
  }
  const rejections = await loadRejections(
    ctx.supabase,
    job.industry,
    articles.map((article) => article.link)
  )
  const rejected: Rejection[] = []

  let inserted = 0
  try {
    for (const article of articles) {
      if (Date.now() >= ctx.deadline) break
      const storedBy = holders.get(article.link) ?? new Set<string>()
      const pending = job.userIds.filter((id) => !storedBy.has(id))
      if (pending.length === 0) continue
      const rows = await rowsForArticle(ctx, article, job, pending, rejections, rejected)
      if (rows.length > 0) inserted += await insertStories(ctx.supabase, rows, article.link)
    }
  } finally {
    // Written even when a later article throws, so scores already paid for
    // are not paid for again next tick.
    await recordRejections(ctx.supabase, rejected)
  }
  return inserted
}

async function scanIndustry(ctx: ScanContext, parser: RssParser, jobs: FeedJob[]): Promise<number> {
  if (Date.now() >= ctx.deadline) return 0
  const fetched = await Promise.all(
    jobs.map(async (job) => ({ job, articles: uniqueArticles(await parser.parse(job.source.url)) }))
  )

  let inserted = 0
  for (const { job, articles } of fetched) {
    inserted += await scanJob(ctx, job, articles)
  }
  return inserted
}

export async function runScan(options: ScanOptions = {}): Promise<ScanResult> {
  const deadline = Date.now() + (options.budgetMs ?? DEFAULT_BUDGET_MS)
  const parser: RssParser = options.parser ?? new HttpRssParser()
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const [industryRows, customSources, disabledSources] = await Promise.all([
    loadIndustryRows(supabase, options.onlyUserId),
    loadCustomSources(supabase, options.onlyUserId),
    loadDisabledSources(supabase, options.onlyUserId),
  ])
  const jobs = buildFeedJobs(groupIndustryUsers(industryRows), customSources, disabledSources)
  const counts = { scored: 0, rejectionsReused: 0 }
  if (jobs.length === 0) {
    return { message: 'No active industries to scan', stories: 0, industries: [], ...counts }
  }

  const userIds = Array.from(new Set(jobs.flatMap((job) => job.userIds)))
  const ctx: ScanContext = {
    supabase,
    focusByUser: focusLookup(industryRows),
    userKeywords: await loadUserKeywords(supabase, userIds),
    // One budget for the whole tick, shared across every industry, so the Jev
    // shadow score cannot add unbounded time to the cron regardless of how many
    // industries or sources are being scanned. See jev-shadow.ts.
    shadowBudget: createShadowBudget(),
    deadline,
    counts,
  }

  const industries = jobIndustries(jobs)
  let totalStories = 0
  for (const industry of industries) {
    const industryJobs = jobs.filter((job) => job.industry === industry)
    totalStories += await scanIndustry(ctx, parser, industryJobs)
  }
  return {
    message:
      Date.now() >= deadline
        ? 'Scan stopped at its time budget; remaining articles are scored next tick'
        : 'Scan complete',
    stories: totalStories,
    industries,
    ...counts,
  }
}
