/**
 * The industries NewsJack monitors, in one place.
 *
 * The slug set was written out independently in six files: the settings
 * catalogue, the stories filter, the RSS feed table, the subreddit table, the
 * keyword scorer, and as a prose sentence inside an MCP tool description. All
 * six agreed, and nothing made them agree. Adding a seventh industry meant
 * remembering six edits, and missing one failed quietly: a slug with no feeds
 * scans nothing, a slug with no keywords scores every story the same, and a
 * slug missing from the filter is invisible to the person who chose it.
 *
 * They agree now because the type system makes them. Each of those tables is
 * declared `Record<IndustrySlug, …>`, so a missing or misspelled key is a
 * typecheck failure rather than a quiet nothing.
 *
 * The database is deliberately not constrained to this list.
 * `user_industries.industry_slug` is plain text with no check constraint, and
 * that is the right way round: a row naming an industry the code has dropped
 * should be ignorable, not un-writable. `isIndustrySlug` is how a value coming
 * back from the database re-enters the type.
 */

/** Order is the order they are offered in. */
export const INDUSTRY_SLUGS = [
  'music',
  'tech',
  'marketing',
  'live-touring',
  'sync-licensing',
  'radio-podcast',
] as const

export type IndustrySlug = (typeof INDUSTRY_SLUGS)[number]

/**
 * Short names, for filter pills and anywhere space is tight. The settings
 * catalogue carries the long name, the description and the icon; those are
 * presentation for one screen, and this is the label everything else uses.
 */
export const INDUSTRY_LABELS: Record<IndustrySlug, string> = {
  music: 'Music',
  tech: 'Tech',
  marketing: 'Marketing',
  'live-touring': 'Live & Touring',
  'sync-licensing': 'Sync & Licensing',
  'radio-podcast': 'Radio & Podcast',
}

export function isIndustrySlug(value: unknown): value is IndustrySlug {
  return typeof value === 'string' && (INDUSTRY_SLUGS as readonly string[]).includes(value)
}

/**
 * The slugs as a sentence, for the MCP tool description that has to name them
 * inline. Generated rather than typed out, so a new industry is offered to an
 * agent the moment it exists.
 */
export const INDUSTRY_SLUG_SENTENCE = INDUSTRY_SLUGS.join(', ')

/** Slug and short label together, for a filter list. */
export const INDUSTRY_OPTIONS: { slug: IndustrySlug; label: string }[] = INDUSTRY_SLUGS.map(
  (slug) => ({ slug, label: INDUSTRY_LABELS[slug] })
)
