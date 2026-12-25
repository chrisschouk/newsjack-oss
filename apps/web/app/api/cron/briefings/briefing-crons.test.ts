/**
 * The two crons behind the morning email, run end to end with the database,
 * the writing model and the email provider stubbed.
 */

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Reply = { data: unknown; error: { message: string } | null }

const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  errors: {} as Record<string, string>,
  saved: [] as unknown[],
}))
const sendEmail = vi.hoisted(() => vi.fn())
const completePrompt = vi.hoisted(() => vi.fn())
const reportCronFailure = vi.hoisted(() => vi.fn())

/** Enough of the Supabase query builder: filters on date apply, others pass through. */
function query(table: string) {
  let rows = (db.tables[table] ?? []) as Row[]
  const reply = (data: unknown): Reply =>
    db.errors[table] ? { data: null, error: { message: db.errors[table] } } : { data, error: null }
  const byDate = (keep: (date: string) => boolean) => (column: string, value: unknown) => {
    if (column === 'date') rows = rows.filter((row) => keep(`${row.date}|${value}`))
    return builder
  }
  const builder = {
    select: () => builder,
    order: () => builder,
    limit: () => builder,
    eq: byDate((pair) => pair.split('|')[0] === pair.split('|')[1]),
    gte: byDate((pair) => pair.split('|')[0] >= pair.split('|')[1]),
    lte: byDate((pair) => pair.split('|')[0] <= pair.split('|')[1]),
    maybeSingle: async () => reply(rows[0] ?? null),
    upsert: async (row: unknown) => {
      db.saved.push(row)
      return reply(null)
    },
    then: (resolve: (value: Reply) => unknown) => resolve(reply(rows)),
  }
  return builder
}

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: query }) }))
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendEmail }
  },
}))
vi.mock('@/lib/ai', () => ({ completePrompt }))
vi.mock('@/lib/cron-report', () => ({ reportCronFailure }))
vi.mock('@/lib/briefings/article-text', () => ({
  fetchArticleText: async () => ({
    status: 'fetched',
    text: 'The band said yes.',
    description: 'A real blurb.',
  }),
}))

import { GET as refresh } from './refresh/route'
import { GET as send } from './send/route'

const HEADLINES = [
  'Gallows reunite with Frank Carter for Brixton comeback',
  'Bad Bunny tops the Spotify list',
  'Vevo to shut down after Sony takeover',
  'Tidal bans machine-made tracks',
  'Coachella sues Walmart over merchandise',
  'Madonna picks an album for a sequel',
]
const today = new Date().toISOString().slice(0, 10)
const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)

const story = (title: string, i: number) => ({
  url: `https://example.com/${i}`,
  title,
  summary: title,
  source_name: 'Feed',
  relevance_score: 0.9 - i / 100,
  urgency: 'high',
  metadata: { industry: 'music' },
  detected_at: new Date().toISOString(),
})

const angle = { platform: 'twitter', text: 'Ask who paid for it.' }
const briefingRow = (date: string, titles: string[], angles: unknown[] = [angle]) => ({
  date,
  headline: 'Music industry news',
  intro: 'Intro',
  story_count: titles.length,
  min_relevance_score: 0.8,
  stories: titles.map((title, i) => ({
    id: `${i}`,
    title,
    summary: '',
    source: 'Feed',
    sourceUrl: 'https://example.com',
    relevanceScore: 90,
    viralPotential: 80,
    urgency: 'high',
    topicSlug: 'music',
    topicLabel: 'Music',
    postingWindow: 'Today',
    angles,
  })),
})

const call = (handler: typeof refresh, path = '') =>
  handler(
    new NextRequest(`https://example.com/api${path}`, {
      headers: { authorization: 'Bearer secret' },
    })
  )
const savedStories = () => (db.saved[0] as { stories: Array<Row> }).stories

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('CRON_SECRET', 'secret')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.com')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'key')
  vi.stubEnv('RESEND_API_KEY', 'key')
  vi.stubEnv('OPENROUTER_API_KEY', 'key')
  db.errors = {}
  db.saved = []
  db.tables = {
    stories: HEADLINES.map(story),
    briefings: [],
    tier_limits: [{ tier: 'pro', has_email_alerts: true, has_custom_voice: false }],
    subscriptions: [{ user_id: 'u1', tier: 'pro', profiles: { email: 'reader@example.com' } }],
  }
  sendEmail.mockResolvedValue({ data: { id: 'email-1' }, error: null })
  completePrompt.mockImplementation(async ({ prompt }: { prompt: string }) => ({
    text: prompt.includes('JSON array')
      ? JSON.stringify(HEADLINES.slice(0, 5).map(() => [angle]))
      : 'Gallows are back with Frank Carter, and Brixton is the right room for it.',
  }))
})

describe('building the briefing', () => {
  it('saves five stories with angles, a lead draft and no repeated headlines', async () => {
    const response = await call(refresh)
    expect(await response.json()).toMatchObject({ ok: true, story_count: 5 })
    const stories = savedStories()
    expect(stories.map((s) => s.title)).toEqual(HEADLINES.slice(0, 5))
    expect(stories.every((s) => s.summary === 'A real blurb.')).toBe(true)
    expect(stories.every((s) => (s.angles as unknown[]).length === 1)).toBe(true)
    expect(stories[0].readyToPost).toMatch(/^Gallows are back/)
  })

  it('swaps out a story yesterday already covered', async () => {
    db.tables.briefings = [briefingRow(yesterday, [HEADLINES[0]])]
    await call(refresh)
    expect(savedStories().map((s) => s.title)).toEqual(HEADLINES.slice(1))
  })

  it('publishes without a lead draft that keeps inventing a figure', async () => {
    completePrompt.mockImplementation(async ({ prompt }: { prompt: string }) => ({
      text: prompt.includes('JSON array')
        ? '[]'
        : 'Gallows were paid £750,000 to reform with Frank Carter at Brixton.',
    }))
    await call(refresh)
    expect(savedStories()).toHaveLength(5)
    expect(savedStories()[0].readyToPost).toBeUndefined()
  })

  it('still publishes when the writing model is down', async () => {
    completePrompt.mockRejectedValue(new Error('provider down'))
    expect((await call(refresh)).status).toBe(200)
    expect(savedStories()).toHaveLength(5)
  })

  it('reports a database failure', async () => {
    db.errors.stories = 'connection refused'
    expect((await call(refresh)).status).toBe(500)
    expect(reportCronFailure).toHaveBeenCalledWith('briefings/refresh', expect.anything())
  })
})

describe('the catch-up run', () => {
  const catchup = () => call(refresh, '?catchup=1')

  it('leaves a finished briefing alone', async () => {
    db.tables.briefings = [briefingRow(today, HEADLINES)]
    expect(await (await catchup()).json()).toMatchObject({ skipped: true })
    expect(db.saved).toEqual([])
  })

  it('builds one that is missing', async () => {
    await catchup()
    expect(savedStories()).toHaveLength(5)
  })

  it('rebuilds one the writing model never reached', async () => {
    db.tables.briefings = [briefingRow(today, HEADLINES, [])]
    await catchup()
    expect(savedStories()).toHaveLength(5)
  })
})

describe('sending the email', () => {
  beforeEach(() => {
    db.tables.briefings = [briefingRow(today, HEADLINES.slice(0, 5))]
  })

  it('emails the reader once, under a key that blocks a duplicate', async () => {
    const response = await call(send)
    expect(await response.json()).toMatchObject({ ok: true, sent: 1, failed: 0 })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    const [message, options] = sendEmail.mock.calls[0]
    expect(message.to).toBe('reader@example.com')
    expect(message.html).toContain(HEADLINES[0])
    expect(options).toEqual({ idempotencyKey: `briefing/${today}/u1` })
    expect(reportCronFailure).not.toHaveBeenCalled()
  })

  it('reports a morning with no briefing to send', async () => {
    db.tables.briefings = []
    expect(await (await call(send)).json()).toMatchObject({ skipped: true })
    expect(reportCronFailure).toHaveBeenCalledTimes(1)
  })

  it('does not mistake an unreachable database for a day off', async () => {
    db.errors.briefings = 'timeout'
    expect((await call(send)).status).toBe(500)
    expect(reportCronFailure).toHaveBeenCalledTimes(1)
  })

  it('answers 500 and reports it when an email is refused', async () => {
    sendEmail.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'no' } })
    const response = await call(send)
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ ok: false, failed: 1 })
    expect(reportCronFailure).toHaveBeenCalledTimes(1)
  })
})
