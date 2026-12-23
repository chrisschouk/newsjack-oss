/**
 * Build and persist the daily public briefing from recent high-scoring Stories.
 *
 * It runs twice each morning. The second run, with ?catchup=1, does nothing
 * when the first one worked. If the first failed, or the writing model was down
 * and the stories came out with no angles, it builds the briefing again before
 * the email goes out at 07:20.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/lib/database.types'
import { generateAngles, generateLeadDraft, type StoryAngle } from '@/lib/briefings/drafting'
import { fetchArticleText } from '@/lib/briefings/article-text'
import { withArticleBlurbs } from '@/lib/briefings/blurbs'
import { requireCronAuth } from '@/lib/cron-auth'
import { reportCronFailure } from '@/lib/cron-report'
import { toJson } from '@/lib/database'
import {
  briefingMinStories,
  industryFor,
  publiclyScored,
  selectBriefingStories,
  sourceFor,
} from '@/lib/briefings/select'

// A slow model can take a minute a call, and a story may need a second one.
export const maxDuration = 300

const QUALITY_FLOOR = 0.6
const TOP_N = 5
/** How far back a story counts as already covered. */
const REPEAT_DAYS = 3
/**
 * Stories are stored once per reader, so each article fills several rows.
 * A low limit would cut off by each reader's own score before
 * selectBriefingStories can set personal scores aside.
 */
const CANDIDATE_ROWS = 1000

type AdminSupabase = SupabaseClient<Database>
type RawStory = {
  url: string | null
  title: string | null
  summary: string | null
  source_name: string | null
  relevance_score: number | null
  urgency: string | null
  metadata: Json | null
  detected_at: string
}
type EligibleStory = RawStory & { url: string; title: string }
type BriefingStoryOut = {
  id: string
  title: string
  summary: string
  source: string
  sourceUrl: string
  relevanceScore: number
  viralPotential: number
  urgency: string
  topicSlug: string
  topicLabel: string
  postingWindow: string
  angles: StoryAngle[]
  readyToPost?: string
}

function serviceClient(): AdminSupabase | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, { auth: { persistSession: false } })
}

async function loadRecentStories(supabase: AdminSupabase): Promise<RawStory[]> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('stories')
    .select('url,title,summary,source_name,relevance_score,urgency,metadata,detected_at')
    .gte('detected_at', since)
    .gte('relevance_score', QUALITY_FLOOR)
    .order('relevance_score', { ascending: false })
    .limit(CANDIDATE_ROWS)
  if (error) throw error
  return publiclyScored((data ?? []) as RawStory[], QUALITY_FLOOR)
}

type SavedStory = { title?: string; angles?: unknown[] }

async function savedStories(
  supabase: AdminSupabase,
  from: string,
  to: string
): Promise<SavedStory[]> {
  const { data, error } = await supabase
    .from('briefings')
    .select('stories')
    .gte('date', from)
    .lte('date', to)
  if (error) throw error
  return (data ?? []).flatMap(
    (row) => (Array.isArray(row.stories) ? row.stories : []) as SavedStory[]
  )
}

/** Headlines from the last few briefings. Without them the worst case is a repeat. */
async function recentTitles(supabase: AdminSupabase): Promise<string[]> {
  try {
    const stories = await savedStories(supabase, daysAgo(REPEAT_DAYS), daysAgo(1))
    return stories.flatMap((story) => (story.title ? [story.title] : []))
  } catch (error) {
    console.warn('[briefings/refresh] could not read recent briefings, repeats are possible', error)
    return []
  }
}

/** Whether today's briefing is there with something written for it. */
async function alreadyBuilt(supabase: AdminSupabase): Promise<boolean> {
  const stories = await savedStories(supabase, daysAgo(0), daysAgo(0))
  return stories.some((story) => (story.angles ?? []).length > 0)
}

function toBriefingStory(
  story: EligibleStory,
  index: number,
  today: string,
  angles: StoryAngle[][],
  leadDraft: string | null | undefined
): BriefingStoryOut {
  const score = (story.relevance_score ?? 0) * 100
  const industry = industryFor(story.metadata)
  const timing = urgencyBucket(story.relevance_score ?? 0)
  const result: BriefingStoryOut = {
    id: `${today.replace(/-/g, '')}-${index + 1}`,
    title: story.title,
    summary: story.summary ?? '',
    source: sourceFor(story.metadata, story.source_name),
    sourceUrl: story.url,
    relevanceScore: Math.round(score),
    viralPotential: Math.min(100, Math.round(score * 0.95)),
    urgency: timing.urgency,
    topicSlug: slugify(industry),
    topicLabel: industry.charAt(0).toUpperCase() + industry.slice(1),
    postingWindow: timing.postingWindow,
    angles: angles[index] ?? [],
  }
  if (index === 0 && leadDraft) result.readyToPost = leadDraft
  return result
}

/**
 * The lead draft, written from the source article where the publisher will
 * serve it. Only the lead story is fetched: it is the one story that gets a
 * finished draft, and one request is a cost the cron can afford. A fetch that
 * fails costs the draft its grounding and nothing else, so the briefing still
 * publishes.
 */
async function groundedLeadDraft(story: EligibleStory): Promise<string | undefined> {
  const article = await fetchArticleText(story.url)
  if (article.status !== 'fetched') {
    console.warn(`[briefings] lead article ${article.status}, drafting ungrounded: ${story.url}`)
  }
  return generateLeadDraft({
    title: story.title,
    summary: story.summary ?? '',
    sourceUrl: story.url,
    articleText: article.status === 'fetched' ? article.text : undefined,
  })
}

async function draftBriefingStories(
  top: EligibleStory[],
  today: string
): Promise<BriefingStoryOut[]> {
  const [angles, leadDraft] = await Promise.all([
    generateAngles(top.map((story) => ({ title: story.title, summary: story.summary ?? '' }))),
    groundedLeadDraft(top[0]),
  ])
  return top.map((story, index) => toBriefingStory(story, index, today, angles, leadDraft))
}

function briefingCopy(today: string, storyCount: number) {
  return {
    headline: `Music industry news, ${formatDate(today)}: ${storyCount} stories worth posting about today`,
    intro: `Today, ${storyCount} stories crossed the monitor with a NewsJack score above ${QUALITY_FLOOR * 100}. Each Story includes its source, urgency window, and framework signals. Creator and higher plans receive angle drafts by email each morning.`,
  }
}

async function saveBriefing(
  supabase: AdminSupabase,
  today: string,
  top: EligibleStory[],
  stories: BriefingStoryOut[]
) {
  const copy = briefingCopy(today, stories.length)
  const { error } = await supabase.from('briefings').upsert(
    {
      date: today,
      ...copy,
      stories: toJson(stories),
      story_count: stories.length,
      min_relevance_score: Math.min(...top.map((story) => story.relevance_score ?? 0)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'date' }
  )
  if (error) throw error
  return copy
}

export async function GET(req: NextRequest) {
  const authError = requireCronAuth(req)
  if (authError) return authError
  const supabase = serviceClient()
  if (!supabase) return NextResponse.json({ error: 'missing supabase env' }, { status: 500 })

  try {
    if (req.nextUrl.searchParams.get('catchup') === '1' && (await alreadyBuilt(supabase))) {
      return NextResponse.json({ skipped: true, reason: 'already built today' })
    }
    const [rows, covered] = await Promise.all([loadRecentStories(supabase), recentTitles(supabase)])
    const picked = selectBriefingStories(rows, TOP_N, covered)
    if (picked.length < briefingMinStories(TOP_N)) {
      return NextResponse.json({
        skipped: true,
        reason: `quality floor not met: ${picked.length} stories above ${QUALITY_FLOOR}`,
        stories_considered: rows.length,
      })
    }

    const top = await withArticleBlurbs(picked)
    const today = daysAgo(0)
    const stories = await draftBriefingStories(top, today)
    const { headline } = await saveBriefing(supabase, today, top, stories)
    return NextResponse.json({ ok: true, date: today, story_count: stories.length, headline })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Briefing refresh failed'
    await reportCronFailure('briefings/refresh', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/** A UTC date as YYYY-MM-DD, `days` before today. */
function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
}

function urgencyBucket(score: number): { urgency: string; postingWindow: string } {
  if (score >= 0.85) {
    return { urgency: 'critical', postingWindow: 'Next 2 hours peak. Decay sharp after.' }
  }
  if (score >= 0.7) return { urgency: 'high', postingWindow: 'Next 24 hours peak.' }
  if (score >= 0.5) return { urgency: 'medium', postingWindow: 'Posting window 5-7 days.' }
  return { urgency: 'low', postingWindow: 'Evergreen take possible.' }
}
