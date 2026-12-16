/**
 * Roast My Post — shared types, prompt building and response parsing.
 *
 * A roast scores a draft social post against editorial craft AND the live
 * news cycle (the user's story feed, falling back to the public briefings),
 * which is what a static prompt pack can't do.
 */

import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import {
  AllModelsFailedError,
  completePrompt,
  ProviderError,
  type CompleteOptions,
  type CompleteResult,
} from '@/lib/ai'
import { HOUSE_STYLE, enforceStyleRules } from '@/lib/voice'

export const ROAST_MODEL = 'deepseek/deepseek-v4.1-flash'
export const ROAST_MAX_TOKENS = 2048

export type RoastPlatform = 'twitter' | 'linkedin'

export const ROAST_POST_MAX_LENGTH = 3000

export interface TrendStory {
  title: string
  summary: string | null
  source: string | null
  url: string | null
  detectedAt: string | null
  relevance: number | null
}

export interface RoastDimension {
  score: number
  comment: string
}

export interface RoastResult {
  overall_score: number
  scores: {
    hook: RoastDimension
    brevity: RoastDimension
    platform_fit: RoastDimension
    voice: RoastDimension
    trend_timeliness: RoastDimension
  }
  timeliness: {
    status: 'fresh' | 'late' | 'off-cycle'
    matched_story: string | null
    peaking_story: string | null
    comment: string
  }
  verdict: string
  rewrite: string
}

export const DIMENSION_KEYS = [
  'hook',
  'brevity',
  'platform_fit',
  'voice',
  'trend_timeliness',
] as const

export type DimensionKey = (typeof DIMENSION_KEYS)[number]

/**
 * How much each craft dimension pulls on the headline 0-100 score. For
 * newsjacking, the hook and how live the angle is matter most; brevity is a
 * hygiene factor. Weights sum to 1 so `computeOverallScore` maps a set of
 * 0-10 dimension scores onto a 0-100 scale directly.
 */
export const DIMENSION_WEIGHTS: Record<DimensionKey, number> = {
  hook: 0.3,
  trend_timeliness: 0.25,
  voice: 0.2,
  platform_fit: 0.15,
  brevity: 0.1,
}

/** Clamp a single craft dimension into the valid 0-10 integer range. */
export function clampDimensionScore(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.max(0, Math.min(10, Math.round(n)))
}

/** Clamp the aggregate into the valid 0-100 integer range. */
export function clampOverallScore(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.max(0, Math.min(100, Math.round(n)))
}

/**
 * Deterministic aggregate: the weighted mean of the five clamped dimension
 * scores, projected from 0-10 onto 0-100. Deriving the headline number here
 * (rather than trusting the model's own arithmetic) keeps it reproducible and
 * always consistent with the dimensions the user can see. Missing or garbage
 * dimensions count as 0 rather than throwing, so a partial object still scores.
 */
export function computeOverallScore(
  scores: Partial<Record<DimensionKey, { score: unknown }>>
): number {
  let weighted = 0
  for (const key of DIMENSION_KEYS) {
    weighted += clampDimensionScore(scores?.[key]?.score) * DIMENSION_WEIGHTS[key]
  }
  return clampOverallScore(weighted * 10)
}

/**
 * Recent high-relevance stories for trend context. Reads the caller's own
 * story feed when a user-scoped Supabase client is given; callers without
 * one (the public endpoint) should pass null and rely on the briefing
 * fallback, which is anonymously readable.
 */
export async function fetchTrendContext(
  userClient: SupabaseClient | null,
  userId?: string
): Promise<TrendStory[]> {
  if (userClient && userId) {
    const since = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString()
    const { data } = await userClient
      .from('stories')
      .select('title, summary, source_name, url, detected_at, relevance_score')
      .eq('user_id', userId)
      .gte('detected_at', since)
      .gte('relevance_score', 0.6)
      .order('relevance_score', { ascending: false })
      .limit(15)

    if (data && data.length > 0) {
      return dedupeByTitle(
        data.map((s: Record<string, unknown>) => ({
          title: String(s.title),
          summary: (s.summary as string) ?? null,
          source: (s.source_name as string) ?? null,
          url: (s.url as string) ?? null,
          detectedAt: (s.detected_at as string) ?? null,
          relevance: s.relevance_score == null ? null : Number(s.relevance_score),
        }))
      )
    }
  }

  return fetchBriefingTrendContext()
}

/** Latest public briefing's stories — works without auth (anon RLS read). */
export async function fetchBriefingTrendContext(): Promise<TrendStory[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url) return []

  const key = serviceKey || anon
  if (!key) return []

  const supabase = createSupabaseClient<Database>(url, key, {
    auth: { persistSession: false },
  })
  const { data } = await supabase
    .from('briefings')
    .select('date, stories')
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!data?.stories || !Array.isArray(data.stories)) return []

  return dedupeByTitle(
    (data.stories as Array<Record<string, unknown>>).slice(0, 15).map((s) => ({
      title: String(s.title ?? ''),
      summary: (s.summary as string) ?? null,
      source: (s.source as string) ?? null,
      url: (s.sourceUrl as string) ?? null,
      detectedAt: (data.date as string) ?? null,
      relevance: s.relevanceScore == null ? null : Number(s.relevanceScore) / 100,
    }))
  ).filter((s) => s.title)
}

function dedupeByTitle(stories: TrendStory[]): TrendStory[] {
  const seen = new Set<string>()
  return stories.filter((s) => {
    const key = s.title.toLowerCase().trim()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function formatTrendContext(stories: TrendStory[]): string {
  if (stories.length === 0) {
    return 'No story feed available right now — score trend_timeliness on internal evidence in the post only, and say so in the comment.'
  }
  return stories
    .map((s, i) => {
      const age = s.detectedAt
        ? `${Math.max(0, Math.round((Date.now() - new Date(s.detectedAt).getTime()) / 3600000))}h ago`
        : 'age unknown'
      return `${i + 1}. ${s.title} (${s.source ?? 'unknown source'}, ${age})${s.summary ? ` — ${s.summary}` : ''}`
    })
    .join('\n')
}

export function buildRoastPrompt(
  post: string,
  platform: RoastPlatform,
  trendStories: TrendStory[]
): { system: string; user: string } {
  const platformRules =
    platform === 'twitter'
      ? 'Twitter/X: 280-character ceiling, the first line must work as a standalone hook, hashtags two at most.'
      : 'LinkedIn: 800–1200 characters works best, first line shows before the fold so it carries the post, short paragraphs, end on something that invites replies.'

  const system = `You are the social editor at a music-industry publication, reviewing a draft post seconds before it goes live. You are blunt, funny and useful in equal measure — you roast the post, never the person, and every criticism comes with a concrete fix. You write British English. You never invent facts, coverage, statistics or names: the rewrite may only reorganise and sharpen what the draft already claims, or anchor it to one of the supplied trending stories.

The strongest newsjacking posts share these qualities — judge the draft against them:
- The hook earns the next line; nothing generic, nothing throat-clearing.
- It says something specific only an insider would say, not a take anyone could have.
- It rides a story while the story is still moving — the first 6 to 12 hours is the window.
- It has a point of view a reader could disagree with.`

  const user = `PLATFORM RULES
${platformRules}

WHAT IS TRENDING RIGHT NOW (live story feed, freshest data available)
${formatTrendContext(trendStories)}

DRAFT POST TO REVIEW
<<<
${post}
>>>

Score the draft and return ONLY a JSON object, no markdown fences, no commentary, matching exactly this shape:
{
  "overall_score": <integer 0-100>,
  "scores": {
    "hook": {"score": <0-10>, "comment": "<one or two sentences>"},
    "brevity": {"score": <0-10>, "comment": "..."},
    "platform_fit": {"score": <0-10>, "comment": "..."},
    "voice": {"score": <0-10>, "comment": "<does it sound like a person with a point of view, or a press release?>"},
    "trend_timeliness": {"score": <0-10>, "comment": "<judged against the live story feed above>"}
  },
  "timeliness": {
    "status": "<fresh | late | off-cycle>",
    "matched_story": "<title of the feed story this post relates to, or null>",
    "peaking_story": "<title of the feed story with the most life left that this author could jump on instead, or null>",
    "comment": "<one sentence: how much runway this angle has, or what to jump on instead>"
  },
  "verdict": "<a single blunt, witty paragraph summing up the roast>",
  "rewrite": "<a stronger version of the post for ${platform}, anchored to the peaking story when that is the better move, preserving only facts from the draft or the feed>"
}`

  return { system, user }
}

function extractJsonObject(text: string): string {
  let candidate = text.trim()
  const fenced = candidate.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) candidate = fenced[1].trim()
  if (candidate.startsWith('{')) return candidate

  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('No JSON object in model response')
  }
  return candidate.slice(start, end + 1)
}

function requireRoastShape(value: unknown): RoastResult {
  if (!value || typeof value !== 'object') {
    throw new Error('Model response missing required roast fields')
  }

  const parsed = value as RoastResult
  if (typeof parsed.overall_score !== 'number' || !parsed.scores || !parsed.verdict) {
    throw new Error('Model response missing required roast fields')
  }
  return parsed
}

function normaliseDimensionScores(parsed: RoastResult): void {
  for (const key of DIMENSION_KEYS) {
    const dim = parsed.scores[key]
    if (!dim || typeof dim.score !== 'number') {
      throw new Error(`Model response missing scores.${key}`)
    }
    dim.score = clampDimensionScore(dim.score)
  }
  parsed.overall_score = computeOverallScore(parsed.scores)
}

function normaliseTimeliness(parsed: RoastResult): void {
  if (!parsed.timeliness || !['fresh', 'late', 'off-cycle'].includes(parsed.timeliness.status)) {
    parsed.timeliness = {
      status: 'off-cycle',
      matched_story: null,
      peaking_story: null,
      comment: parsed.timeliness?.comment ?? 'No timeliness read available.',
    }
  }
  parsed.timeliness.matched_story ??= null
  parsed.timeliness.peaking_story ??= null
}

function normaliseRewrite(parsed: RoastResult): void {
  // The rewrite is a post the reader is meant to publish, so it obeys the same
  // house style as anything else we generate. The commentary fields are ours,
  // not theirs, so they are left as written.
  parsed.rewrite =
    typeof parsed.rewrite === 'string' ? enforceStyleRules(parsed.rewrite, HOUSE_STYLE) : ''
}

/** Tolerant JSON extraction: strips code fences and leading/trailing prose. */
export function parseRoastResponse(text: string): RoastResult {
  const parsed = requireRoastShape(JSON.parse(extractJsonObject(text)))
  normaliseDimensionScores(parsed)
  normaliseTimeliness(parsed)
  normaliseRewrite(parsed)

  return parsed
}

/**
 * The completion boundary the roast scorer calls through. Defaults to the
 * shared provider helper; tests pass a stub to replay a recorded response
 * without touching the network.
 */
export type RoastCompletion = (options: CompleteOptions) => Promise<CompleteResult>

/**
 * Calls the roast model and parses the result. Retries ONCE on a parse/format
 * error (models occasionally wrap the JSON in prose) but never on a provider
 * API error such as auth or rate-limit, where a retry is pointless and just
 * burns another call. `complete` has already walked the whole model chain by
 * the time it throws, so a second pass would only repeat it.
 */
export async function runRoast(
  system: string,
  userPrompt: string,
  complete: RoastCompletion = completePrompt
): Promise<RoastResult> {
  const call = async (): Promise<RoastResult> => {
    const completion = await complete({
      system,
      prompt: userPrompt,
      maxTokens: ROAST_MAX_TOKENS,
    })
    if (!completion.text) {
      throw new Error(`Model returned empty response`)
    }
    return parseRoastResponse(completion.text)
  }

  try {
    return await call()
  } catch (err) {
    if (err instanceof ProviderError || err instanceof AllModelsFailedError) throw err
    return await call()
  }
}

export interface RoastErrorInfo {
  status: number
  clientMessage: string
  logDetail: string
}

const ROAST_BUSY = 'Roasting is busy right now. Please try again in a minute.'
const ROAST_UNAVAILABLE = 'Roasting is temporarily unavailable. Please try again shortly.'
const ROAST_FAILED = 'Failed to roast post'

/** The chain gave up. Waiting helps for a busy model, not for a dead key. */
function describeChainFailure(error: AllModelsFailedError): RoastErrorInfo {
  const busy = error.reason === 'rate_limit' || error.reason === 'unavailable'
  return {
    status: error.reason === 'unavailable' ? 502 : 503,
    clientMessage: busy ? ROAST_BUSY : ROAST_UNAVAILABLE,
    logDetail:
      `roast: all models failed reason=${error.reason} ` +
      error.attempts.map((a) => `${a.model}:${a.status ?? 'network'}`).join(','),
  }
}

/** A single call failed outright. Auth and rate limits are ours, not the user's. */
function describeProviderFailure(error: ProviderError): RoastErrorInfo {
  const oursToFix = error.status === 401 || error.status === 403 || error.status === 429
  return {
    status: oursToFix ? 503 : 502,
    clientMessage: oursToFix ? ROAST_UNAVAILABLE : ROAST_FAILED,
    logDetail: `${error.provider} ProviderError status=${error.status} message=${error.message}`,
  }
}

/**
 * Maps a thrown roast error to an HTTP response. Provider auth and rate-limit
 * failures are server-side problems, not the user's fault, so they surface as
 * 503 with a clear log line rather than a generic 500 that hides the cause.
 *
 * A whole-chain failure used to fall through to that bare 500, which told the
 * user nothing and told the logs less.
 */
export function describeRoastError(error: unknown): RoastErrorInfo {
  if (error instanceof AllModelsFailedError) return describeChainFailure(error)
  if (error instanceof ProviderError) return describeProviderFailure(error)

  return {
    status: 500,
    clientMessage: ROAST_FAILED,
    logDetail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
  }
}
