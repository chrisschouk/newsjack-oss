import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BRIEFING_SEND_UTC,
  FEED_COUNT,
  MUSIC_FEED_COUNT,
  PRICES_GBP,
  SCAN_INTERVAL_MINUTES,
} from './public-facts'
import { PRICING_TIERS } from './landing-copy'

const vercel = JSON.parse(readFileSync(join(__dirname, '..', 'vercel.json'), 'utf8')) as {
  crons: { path: string; schedule: string }[]
}

function schedule(path: string): string | undefined {
  return vercel.crons.find((cron) => cron.path === path)?.schedule
}

describe('public facts', () => {
  it('states the scan cadence the cron actually runs', () => {
    expect(schedule('/api/engine/scan')).toBe(`*/${SCAN_INTERVAL_MINUTES} * * * *`)
  })

  it('states the briefing send time the cron actually runs', () => {
    const [hour, minute] = BRIEFING_SEND_UTC.split(':').map(Number)
    expect(schedule('/api/cron/briefings/send')).toBe(`${minute} ${hour} * * *`)
  })

  it('counts feeds from the feed table', () => {
    expect(FEED_COUNT).toBeGreaterThan(MUSIC_FEED_COUNT)
    expect(MUSIC_FEED_COUNT).toBeGreaterThan(0)
  })

  it('prints the same prices as the pricing tiers', () => {
    const printed = Object.fromEntries(
      PRICING_TIERS.map((tier) => [tier.name.toLowerCase(), Number(tier.price)])
    )
    expect(printed).toEqual(PRICES_GBP)
  })
})
