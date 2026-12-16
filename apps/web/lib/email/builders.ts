/**
 * Email builders — pure logic extracted from the briefing-email module.
 *
 * Action labels, unsubscribe tokens, trending chart calculation, and upsell
 * logic, all without HTML template strings. Makes the logic testable
 * independently of the rendered output.
 */

import { createHmac, timingSafeEqual } from 'crypto'
import type { Briefing, BriefingStory } from '../briefings-data'
import { siteUrl } from '../site'

// ── Unsubscribe tokens ──

function secret(): string {
  return process.env.EMAIL_UNSUBSCRIBE_SECRET ?? process.env.CRON_SECRET ?? 'newsjack-digest'
}

export function unsubscribeToken(userId: string): string {
  return createHmac('sha256', secret()).update(userId).digest('hex').slice(0, 32)
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const expected = unsubscribeToken(userId)
  if (token.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(expected))
}

export function unsubscribeUrl(userId: string): string {
  return `${siteUrl()}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`
}

export function draftUrl(story: BriefingStory): string {
  const params = new URLSearchParams({
    title: story.title,
    summary: (story.summary ?? '').slice(0, 300),
    src: story.source,
    url: story.sourceUrl,
  })
  return `${siteUrl()}/dashboard/content/generate?${params.toString().replace(/&/g, '&amp;')}`
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// ── Action labels ──

export function actionLabel(story: BriefingStory): string {
  if (story.urgency === 'critical' || story.relevanceScore >= 85) return 'Post now'
  if (story.urgency === 'high' || story.relevanceScore >= 70) return 'Post today'
  if (story.urgency === 'medium' || story.relevanceScore >= 50) return 'Watch'
  return 'Skip'
}

export interface BadgeColours {
  bg: string
  fg: string
  /** Solid, not the foreground at 20% alpha: 8-digit hex colours do not render in Outlook. */
  border: string
}

export function actionBadgeColour(label: string): BadgeColours {
  switch (label) {
    case 'Post now':
      return { bg: '#fef2f2', fg: '#ef4444', border: '#fecaca' }
    case 'Post today':
      return { bg: '#fffbeb', fg: '#d97706', border: '#fde68a' }
    case 'Watch':
      return { bg: '#eff6ff', fg: '#2563eb', border: '#bfdbfe' }
    default:
      return { bg: '#f1f5f9', fg: '#64748b', border: '#e2e8f0' }
  }
}

// ── Trending calculation ──

export interface TrendingRow {
  label: string
  story: BriefingStory
  pct: number
}

/**
 * Aggregate stories by topic, pick the highest-scoring story per topic, sort by
 * score descending, cap at 6 rows. Returns the percentage for bar rendering.
 */
export function computeTrending(stories: BriefingStory[]): TrendingRow[] {
  const byTopic = new Map<string, { label: string; story: BriefingStory }>()
  for (const s of stories) {
    const key = s.topicSlug || s.topicLabel
    const current = byTopic.get(key)
    if (!current || s.relevanceScore > current.story.relevanceScore) {
      byTopic.set(key, { label: s.topicLabel || s.topicSlug, story: s })
    }
  }
  const rows = [...byTopic.values()]
    .sort((a, b) => b.story.relevanceScore - a.story.relevanceScore)
    .slice(0, 6)

  const max = Math.max(...rows.map((r) => r.story.relevanceScore)) || 100
  return rows.map((r) => {
    const raw = Math.round((r.story.relevanceScore / max) * 100)
    return { label: r.label, story: r.story, pct: Math.max(6, Math.min(80, raw)) }
  })
}

// ── Subject lines ──

export function buildSubject(briefing: Briefing, teaser: boolean): string {
  const best = briefing.stories[0]
  const n = briefing.stories.length

  if (teaser) {
    return `Today's jack: ${best.title.slice(0, 70)}`
  }

  const fullSubjects = [
    `${n} ${n === 1 ? 'story' : 'stories'} worth posting about today`,
    `Today's jack: ${best.title.slice(0, 70)}`,
    `${best.title.slice(0, 55)}, and ${n - 1} more to post about`,
    `Your ${n} newsjacking ${n === 1 ? 'angle' : 'angles'} for today`,
  ]
  const day = Number(briefing.date.slice(-2)) || 1
  return fullSubjects[day % fullSubjects.length]
}

// ── Upsell text ──

export function upsellTeaserText(): { title: string; body: string; cta: string } {
  return {
    title: 'Want the full briefing?',
    body: 'Get all 5 stories with ready-to-post drafts, the trending chart and custom voice training, from £9/mo.',
    cta: 'See plans',
  }
}

export function upsellProText(): { title: string; body: string; cta: string } {
  return {
    title: 'Running a busy roster?',
    body: 'Pro gives you unlimited stories, 10 industries, full API access and custom brand voice.',
    cta: 'Upgrade',
  }
}
