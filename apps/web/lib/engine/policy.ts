export const MIN_RELEVANCE_TO_STORE = 0.4

export type StoryUrgency = 'critical' | 'high' | 'medium' | 'low'

/**
 * Feed dates are untrusted. Invalid dates and dates more than five minutes in
 * the future are stamped at ingestion time so they cannot remain critical
 * indefinitely through a negative age.
 */
export function normalisePublicationDate(pubDate: string, now = Date.now()): string {
  const published = new Date(pubDate).getTime()
  if (!Number.isFinite(published) || published > now + 5 * 60_000) {
    return new Date(now).toISOString()
  }
  return new Date(published).toISOString()
}

export function calculateUrgency(pubDate: string, now = Date.now()): StoryUrgency {
  const published = new Date(normalisePublicationDate(pubDate, now)).getTime()
  const hoursAgo = Math.max(0, (now - published) / 3_600_000)

  if (hoursAgo < 2) return 'critical'
  if (hoursAgo < 6) return 'high'
  if (hoursAgo < 24) return 'medium'
  return 'low'
}
