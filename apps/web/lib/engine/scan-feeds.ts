import { SOURCES, type Source } from '@/lib/engine/sources'
import { isIndustrySlug, type IndustrySlug } from '@/lib/domain/industries'

/**
 * Which feeds the scan fetches, and for whom.
 *
 * Until 13 Dec 2026 the scan read only the built-in SOURCES list and sent
 * every feed in an industry to every subscriber. The settings page and the MCP
 * tools let people add their own feeds (`user_sources`) and switch built-in
 * ones off (`disabled_global_sources`), and the scan read neither table. Both
 * settings saved and did nothing.
 *
 * A feed job is one feed in one industry with the people it is fetched for:
 *   - a built-in feed goes to the industry's subscribers, less anyone who
 *     switched it off;
 *   - a custom feed goes only to the person who added it, and only while it
 *     is active.
 * Two jobs for the same feed in the same industry merge, so a custom feed that
 * duplicates a built-in one is fetched once.
 */

export interface FeedJob {
  source: Source
  industry: IndustrySlug
  userIds: string[]
}

export interface CustomSourceRow {
  user_id: string
  name: string
  url: string
  industry_slug: string
}

export interface DisabledSourceRow {
  user_id: string
  source_name: string
}

function jobKey(industry: string, url: string): string {
  return `${industry}\u0000${url}`
}

function disabledSet(rows: DisabledSourceRow[]): Set<string> {
  return new Set(rows.map((row) => `${row.user_id}\u0000${row.source_name}`))
}

function addAudience(job: FeedJob, userId: string): void {
  if (!job.userIds.includes(userId)) job.userIds.push(userId)
}

function builtInJobs(
  industryUsers: Record<string, string[]>,
  disabled: Set<string>,
  sources: Partial<Record<IndustrySlug, Source[]>>
): FeedJob[] {
  const jobs: FeedJob[] = []
  for (const [industry, userIds] of Object.entries(industryUsers)) {
    if (!isIndustrySlug(industry)) continue
    for (const source of sources[industry] ?? []) {
      const audience = userIds.filter((id) => !disabled.has(`${id}\u0000${source.name}`))
      if (audience.length > 0) jobs.push({ source, industry, userIds: audience })
    }
  }
  return jobs
}

export function buildFeedJobs(
  industryUsers: Record<string, string[]>,
  customSources: CustomSourceRow[],
  disabledSources: DisabledSourceRow[],
  sources: Partial<Record<IndustrySlug, Source[]>> = SOURCES
): FeedJob[] {
  const byKey = new Map<string, FeedJob>()
  for (const job of builtInJobs(industryUsers, disabledSet(disabledSources), sources)) {
    byKey.set(jobKey(job.industry, job.source.url), job)
  }

  for (const row of customSources) {
    if (!isIndustrySlug(row.industry_slug)) continue
    const key = jobKey(row.industry_slug, row.url)
    const existing = byKey.get(key)
    if (existing) {
      addAudience(existing, row.user_id)
      continue
    }
    byKey.set(key, {
      source: { name: row.name, url: row.url },
      industry: row.industry_slug,
      userIds: [row.user_id],
    })
  }
  return Array.from(byKey.values())
}

/** Every industry a set of jobs touches, in first-seen order. */
export function jobIndustries(jobs: FeedJob[]): IndustrySlug[] {
  return Array.from(new Set(jobs.map((job) => job.industry)))
}
