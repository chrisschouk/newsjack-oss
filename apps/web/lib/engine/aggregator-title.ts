/**
 * Titles from news aggregators that name the original publisher.
 *
 * Google News search feeds put the publisher in a <source> element and also
 * append it to every title ("Gotye sues Doechii ... - NME"). That suffix
 * reached the Stories page, the public briefing and the briefing email.
 * Google News also indexes social posts that quote an article, so a whole
 * Facebook caption with a tracking link arrived as a "headline" and led the
 * 13 December 2026 briefing.
 *
 * With a publisher named, the suffix comes off, and an item published by a
 * social network is dropped: the article it quotes arrives from a real
 * publisher anyway.
 */

const SOCIAL_PUBLISHERS = new Set([
  'bluesky',
  'facebook',
  'instagram',
  'linkedin',
  'reddit',
  'threads',
  'tiktok',
  'twitter',
  'x',
  'youtube',
])

export function isSocialPublisher(publisher: string): boolean {
  return SOCIAL_PUBLISHERS.has(publisher.trim().toLowerCase())
}

/** The headline without its publisher suffix, or null for a social post. */
export function publisherTitle(title: string, publisher: string | null): string | null {
  if (!publisher) return title
  if (isSocialPublisher(publisher)) return null
  const suffix = ` - ${publisher}`
  if (!title.endsWith(suffix) || title.length === suffix.length) return title
  return title.slice(0, -suffix.length).trim()
}
