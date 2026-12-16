/**
 * Story relevance scoring — extracted from the scan engine so it can be
 * unit-tested and reused outside the scan loop.
 *
 * Uses AI scoring first (via completePrompt), falling back to keyword matching
 * when the AI is unavailable or the story is clearly inside/outside the user's
 * industry and focus.
 */

import { completePrompt } from '@/lib/ai'
import { isIndustrySlug, type IndustrySlug } from '@/lib/domain/industries'
import { MIN_RELEVANCE_TO_STORE } from '@/lib/engine/policy'

export { MIN_RELEVANCE_TO_STORE }

/**
 * Industry-specific signal and penalty words. A story matching signal words
 * scores higher in that industry and lower in others (via penalty words).
 */
export interface IndustryKeywords {
  signal: string[]
  penalty: string[]
}

export const INDUSTRY_KEYWORDS: Record<IndustrySlug, IndustryKeywords> = {
  music: {
    signal: [
      'song',
      'album',
      'single',
      'artist',
      'band',
      'tour',
      'track',
      'record label',
      'festival',
      'gig',
      'streaming',
      'playlist',
      'singer',
      'musician',
      'concert',
      'viral',
      'merch',
      'release',
    ],
    penalty: ['ai model', 'llm', 'startup funding', 'saas', 'series a', 'app launch'],
  },
  tech: {
    signal: [
      'ai',
      'artificial intelligence',
      'llm',
      'startup',
      'funding',
      'saas',
      'software',
      'app',
      'platform',
      'cyber',
      'security',
      'cloud',
      'data',
      'algorithm',
      'open source',
      'developer',
      'api',
      'github',
    ],
    penalty: ['song', 'album', 'single', 'tour', 'festival', 'gig', 'concert'],
  },
  marketing: {
    signal: [
      'marketing',
      'advertising',
      'brand',
      'social media',
      'campaign',
      'influencer',
      'content',
      'seo',
      'crm',
      'email marketing',
      'roi',
      'conversion',
      'audience',
      'engagement',
    ],
    penalty: ['song', 'album', 'tour', 'ai model', 'llm training'],
  },
  'live-touring': {
    signal: [
      'tour',
      'festival',
      'concert',
      'live show',
      'gig',
      'venue',
      'box office',
      'ticket',
      'promoter',
      'headline',
      'support act',
      'stage',
      'capacity',
    ],
    penalty: ['song', 'album', 'record label', 'streaming', 'playlist'],
  },
  'sync-licensing': {
    signal: [
      'sync',
      'licensing',
      'supervisor',
      'placement',
      'soundtrack',
      'tv',
      'film',
      'advert',
      'commercial',
      'cue sheet',
      'master use',
      'publishing',
    ],
    penalty: ['tour', 'festival', 'gig', 'live show'],
  },
  'radio-podcast': {
    signal: [
      'podcast',
      'radio',
      'host',
      'episode',
      'show',
      'broadcast',
      'listen',
      'spotify podcast',
      'apple podcast',
      'downloads',
      'subscriber',
      'advert',
    ],
    penalty: ['album', 'tour', 'festival'],
  },
}

/**
 * Seam for AI scoring — production uses completePrompt, tests can swap in a
 * stub that returns a known score without touching the network.
 */
export interface ScorerDeps {
  completePrompt?: typeof completePrompt
}

function buildScoringPrompt(
  title: string,
  summary: string,
  industry: string,
  focus?: string | null
): string {
  const beat = focus?.trim()
  const focusBlock = beat
    ? `\n\nThey cover this specific beat: "${beat}"\nA story outside that beat scores low even if it is big news in the wider industry. A story squarely inside it scores high even if it is small.`
    : ''
  return `Rate this news story's newsjacking potential for someone in the ${industry} industry. Consider: timeliness, controversy/debate potential, broad relevance, and content creation opportunity.${focusBlock} Reply with ONLY a number from 0 to 100.\n\nTitle: ${title}\nSummary: ${summary.slice(0, 300)}`
}

const FIRST_NUMBER = /-?\d+(?:\.\d+)?/

/**
 * Asked for 0 to 100, the model sometimes answers with a fraction ("0.85") or
 * wraps the number in words ("Score: 72"). parseInt read "0.85" as 0, which
 * scored a relevant story zero and dropped it. A decimal no greater than 1 is
 * read as a fraction; anything else is out of 100. No number at all is null,
 * so the keyword fallback runs rather than a silent zero.
 */
export function parseAiScore(text: string): number | null {
  const match = FIRST_NUMBER.exec(text)
  if (!match) return null
  const value = Number(match[0])
  const score = match[0].includes('.') && value <= 1 ? value : value / 100
  return score >= 0 && score <= 1 ? score : null
}

/**
 * Why a story ended up with the score it did.
 *
 * Until this existed there was no way to answer that after the fact. A parse
 * failure returned null and fell through to keywords without a log line, so a
 * stored relevance of 0.55 could have come from the model or from counting the
 * word "new", and nothing recorded which. `scan.ts` stores the number alone.
 */
export type ScoreSource = 'ai' | 'keyword_no_key' | 'keyword_parse_failed' | 'keyword_call_failed'

export interface DetailedScore {
  score: number
  source: ScoreSource
  /** Exactly what the model said, when it said anything. For diagnosis only. */
  rawText: string | null
}

async function tryAiScore(
  title: string,
  summary: string,
  industry: string,
  focus: string | null | undefined,
  callComplete: typeof completePrompt
): Promise<{ score: number | null; source: ScoreSource; rawText: string | null }> {
  try {
    const response = await callComplete({
      model: process.env.OPENROUTER_SCORING_MODEL?.trim() || undefined,
      maxTokens: 50,
      prompt: buildScoringPrompt(title, summary, industry, focus),
    })
    const score = parseAiScore(response.text)
    if (score === null) {
      // Previously silent. A wrapped reply such as "Score: 85" lands here.
      console.warn('AI relevance score did not parse, using keyword fallback')
      return { score: null, source: 'keyword_parse_failed', rawText: response.text }
    }
    return { score, source: 'ai', rawText: response.text }
  } catch (error) {
    console.error('AI relevance scoring failed, using keyword fallback:', error)
    return { score: null, source: 'keyword_call_failed', rawText: null }
  }
}

/**
 * Score a story's newsjacking relevance for a user in a given industry.
 * Uses AI scoring first, then falls back to keyword matching.
 *
 * @returns A score between 0 and 1. Stories below MIN_RELEVANCE_TO_STORE
 *          should not be stored in the database.
 */
export async function scoreStory(
  title: string,
  summary: string,
  industry: string,
  focus?: string | null,
  deps: ScorerDeps = {}
): Promise<number> {
  const detailed = await scoreStoryDetailed(title, summary, industry, focus, deps)
  return detailed.score
}

/**
 * The same scoring decision as `scoreStory`, with the provenance attached.
 *
 * Identical arithmetic: `scoreStory` is a thin wrapper over this, so callers
 * that only want the number are unaffected. Use this when you need to know
 * whether a score is a model judgement or a keyword guess. Measuring the
 * fallback rate is the whole reason it exists.
 */
export async function scoreStoryDetailed(
  title: string,
  summary: string,
  industry: string,
  focus?: string | null,
  deps: ScorerDeps = {}
): Promise<DetailedScore> {
  const callComplete = deps.completePrompt ?? completePrompt
  const canUseAi = Boolean(deps.completePrompt || process.env.OPENROUTER_API_KEY)
  if (!canUseAi) {
    return {
      score: keywordScore(title, summary, industry),
      source: 'keyword_no_key',
      rawText: null,
    }
  }
  const attempt = await tryAiScore(title, summary, industry, focus, callComplete)
  if (attempt.score !== null) {
    return { score: attempt.score, source: 'ai', rawText: attempt.rawText }
  }
  return {
    score: keywordScore(title, summary, industry),
    source: attempt.source,
    rawText: attempt.rawText,
  }
}

/**
 * The keyword set for an industry, or undefined for one we do not recognise.
 *
 * `industry` is text from `user_industries`, which carries no check constraint,
 * so a row can name an industry this build no longer offers. An unknown slug
 * scores on the base words alone, which is exactly what the untyped lookup did
 * when it returned undefined.
 */
function keywordsFor(industry: string): IndustryKeywords | undefined {
  return isIndustrySlug(industry) ? INDUSTRY_KEYWORDS[industry] : undefined
}

/**
 * Keyword-based fallback scoring. Pure deterministic function, no I/O —
 * safe to call without an API key.
 */
export function keywordScore(title: string, summary: string, industry: string): number {
  const text = `${title} ${summary}`.toLowerCase()
  const highValue = ['breaking', 'announces', 'launches', 'reveals', 'exclusive', 'first', 'new']
  const medValue = ['report', 'study', 'trend', 'growth', 'industry', 'market']

  let baseScore = 0.5
  for (const word of highValue) {
    if (text.includes(word)) baseScore += 0.1
  }
  for (const word of medValue) {
    if (text.includes(word)) baseScore += 0.05
  }

  // Adjust for industry relevance.
  const keywords = keywordsFor(industry)
  if (keywords) {
    let signalHits = 0
    for (const word of keywords.signal) {
      if (text.includes(word)) signalHits++
    }
    const signalBonus = Math.min(signalHits * 0.08, 0.4)

    let penaltyHits = 0
    for (const word of keywords.penalty) {
      if (text.includes(word)) penaltyHits++
    }
    const penaltyDeduction = penaltyHits * 0.15

    baseScore += signalBonus - penaltyDeduction
  }

  return Math.max(0.05, Math.min(baseScore, 1))
}
