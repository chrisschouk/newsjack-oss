import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { isDue, loadJobs, parseSchedule } from './cron-schedule.mjs'

const at = (iso: string) => new Date(iso)

describe('parseSchedule', () => {
  it('reads steps, lists and ranges', () => {
    const [minutes, hours, , , weekdays] = parseSchedule('*/15 2,8,14-15 * * 1-5')
    expect([...minutes]).toEqual([0, 15, 30, 45])
    expect([...hours]).toEqual([2, 8, 14, 15])
    expect([...weekdays]).toEqual([1, 2, 3, 4, 5])
  })

  it('refuses a schedule it cannot read', () => {
    expect(() => parseSchedule('* * *')).toThrow(/5 fields/)
    expect(() => parseSchedule('61 * * * *')).toThrow(/61/)
    expect(() => parseSchedule('*/0 * * * *')).toThrow()
  })
})

describe('isDue', () => {
  it('matches in UTC', () => {
    const briefing = parseSchedule('20 7 * * *')
    expect(isDue(briefing, at('2026-12-14T07:20:00Z'))).toBe(true)
    expect(isDue(briefing, at('2026-12-14T07:21:00Z'))).toBe(false)
    expect(isDue(briefing, at('2026-12-14T08:20:00+01:00'))).toBe(true)
  })
})

describe('loadJobs', () => {
  it('reads every cron in apps/web/vercel.json', () => {
    const config = JSON.parse(readFileSync('apps/web/vercel.json', 'utf8'))
    const jobs = loadJobs(config)
    expect(jobs.length).toBe(config.crons.length)
    expect(jobs.map((job) => job.path)).toContain('/api/cron/briefings/send')
  })

  it('drops skipped path prefixes', () => {
    const config = {
      crons: [
        { path: '/api/health/ai?probe=1', schedule: '*/30 * * * *' },
        { path: '/api/engine/scan', schedule: '*/5 * * * *' },
      ],
    }
    expect(loadJobs(config, ' /api/health/ai , ').map((job) => job.path)).toEqual([
      '/api/engine/scan',
    ])
  })
})
