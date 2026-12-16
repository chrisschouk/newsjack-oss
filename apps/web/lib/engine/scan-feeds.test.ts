import { describe, it, expect } from 'vitest'
import { buildFeedJobs, jobIndustries } from './scan-feeds'

const SOURCES = {
  music: [
    { name: 'Trade A', url: 'https://a.test/feed' },
    { name: 'Trade B', url: 'https://b.test/feed' },
  ],
  'radio-podcast': [{ name: 'Pod C', url: 'https://c.test/feed' }],
}

function audience(jobs: ReturnType<typeof buildFeedJobs>, url: string) {
  return jobs.find((job) => job.source.url === url)?.userIds
}

describe('buildFeedJobs', () => {
  it('sends every built-in feed to every subscriber of its industry', () => {
    const jobs = buildFeedJobs({ music: ['u1', 'u2'] }, [], [], SOURCES)

    expect(jobs).toHaveLength(2)
    expect(audience(jobs, 'https://a.test/feed')).toEqual(['u1', 'u2'])
    expect(audience(jobs, 'https://c.test/feed')).toBeUndefined()
  })

  it('leaves out a built-in feed for the person who switched it off, and only them', () => {
    const jobs = buildFeedJobs(
      { music: ['u1', 'u2'] },
      [],
      [{ user_id: 'u1', source_name: 'Trade A' }],
      SOURCES
    )

    expect(audience(jobs, 'https://a.test/feed')).toEqual(['u2'])
    expect(audience(jobs, 'https://b.test/feed')).toEqual(['u1', 'u2'])
  })

  it('drops a built-in feed nobody wants any more', () => {
    const jobs = buildFeedJobs(
      { music: ['u1'] },
      [],
      [{ user_id: 'u1', source_name: 'Trade A' }],
      SOURCES
    )

    expect(audience(jobs, 'https://a.test/feed')).toBeUndefined()
  })

  it('fetches a custom feed for the person who added it and nobody else', () => {
    const jobs = buildFeedJobs(
      { music: ['u1', 'u2'] },
      [{ user_id: 'u2', name: 'My blog', url: 'https://mine.test/rss', industry_slug: 'music' }],
      [],
      SOURCES
    )

    expect(audience(jobs, 'https://mine.test/rss')).toEqual(['u2'])
    expect(jobs.find((job) => job.source.url === 'https://mine.test/rss')?.source.name).toBe(
      'My blog'
    )
  })

  it('fetches a custom feed even in an industry its owner does not follow', () => {
    const jobs = buildFeedJobs(
      { music: ['u1'] },
      [{ user_id: 'u1', name: 'Pod', url: 'https://pod.test/rss', industry_slug: 'radio-podcast' }],
      [],
      SOURCES
    )

    expect(audience(jobs, 'https://pod.test/rss')).toEqual(['u1'])
    expect(jobIndustries(jobs)).toEqual(['music', 'radio-podcast'])
  })

  it('fetches a feed once when a custom feed duplicates a built-in one', () => {
    const jobs = buildFeedJobs(
      { music: ['u1'] },
      [{ user_id: 'u2', name: 'Copy', url: 'https://a.test/feed', industry_slug: 'music' }],
      [],
      SOURCES
    )

    expect(jobs.filter((job) => job.source.url === 'https://a.test/feed')).toHaveLength(1)
    expect(audience(jobs, 'https://a.test/feed')).toEqual(['u1', 'u2'])
  })

  it('ignores a custom feed filed under an industry this build does not know', () => {
    const jobs = buildFeedJobs(
      {},
      [{ user_id: 'u1', name: 'Old', url: 'https://old.test/rss', industry_slug: 'retired' }],
      [],
      SOURCES
    )

    expect(jobs).toEqual([])
  })
})
