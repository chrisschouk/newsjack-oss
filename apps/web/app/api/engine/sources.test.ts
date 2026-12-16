import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { SOURCES } from '@/lib/engine/sources'

const INDUSTRY_SLUGS = [
  'music',
  'tech',
  'marketing',
  'live-touring',
  'sync-licensing',
  'radio-podcast',
]

describe('SOURCES', () => {
  it('covers every industry slug users can subscribe to', () => {
    expect(Object.keys(SOURCES).sort()).toEqual([...INDUSTRY_SLUGS].sort())
  })

  it('gives every industry at least one source', () => {
    for (const [industry, sources] of Object.entries(SOURCES)) {
      expect(sources.length, `${industry} has no sources`).toBeGreaterThan(0)
    }
  })

  it('uses https for every feed', () => {
    for (const [industry, sources] of Object.entries(SOURCES)) {
      for (const source of sources) {
        expect(source.url.startsWith('https://'), `${industry}/${source.name}`).toBe(true)
      }
    }
  })

  it('names every feed', () => {
    for (const sources of Object.values(SOURCES)) {
      for (const source of sources) {
        expect(source.name.trim()).not.toBe('')
      }
    }
  })

  it('has no duplicate feed URLs within an industry', () => {
    for (const [industry, sources] of Object.entries(SOURCES)) {
      const urls = sources.map((s) => s.url)
      expect(new Set(urls).size, `${industry} has a duplicate feed`).toBe(urls.length)
    }
  })

  it('has no duplicate feed names within an industry', () => {
    for (const [industry, sources] of Object.entries(SOURCES)) {
      const names = sources.map((s) => s.name)
      expect(new Set(names).size, `${industry} has a duplicate name`).toBe(names.length)
    }
  })
})

// The scanner used to declare its own inline copy of this list, so feeds added
// here were never actually fetched. Nothing in the type system catches that, so
// assert the wiring directly.
describe('scan engine wiring', () => {
  // The list of feeds to fetch is built in lib/engine/scan-feeds.ts, which the
  // scan calls for every tick.
  const engineDir = path.join(__dirname, '..', '..', '..', 'lib', 'engine')
  const feedsSource = fs.readFileSync(path.join(engineDir, 'scan-feeds.ts'), 'utf8')
  const scanSource = fs.readFileSync(path.join(engineDir, 'scan.ts'), 'utf8')

  it('fetches every feed in SOURCES for a subscriber of that industry', async () => {
    const { buildFeedJobs } = await import('@/lib/engine/scan-feeds')
    const jobs = buildFeedJobs({ music: ['user-1'] }, [], [])
    expect(jobs.map((job) => job.source.url)).toEqual(SOURCES.music.map((s) => s.url))
  })

  it('does not declare its own SOURCES', () => {
    expect(feedsSource).not.toMatch(/(?:const|let|var)\s+SOURCES\s*[:=]/)
    expect(scanSource).not.toMatch(/(?:const|let|var)\s+SOURCES\s*[:=]/)
  })

  // The dedupe-before-scoring rule is asserted by running the scan, in
  // lib/engine/scan.dedupe.test.ts. It used to be checked here by searching this
  // file for `.select('user_id')`, which failed the day the query was made
  // faster even though the rule was untouched. See docs/system/DESIGN.md,
  // "Guard discipline".
})
