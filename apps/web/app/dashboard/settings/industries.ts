/**
 * The industry catalogue the settings screens render.
 *
 * It used to sit inline at the top of the one settings page. Settings is now
 * three pages, and the catalogue is read by the sources page and the voice
 * sample, so it lives in its own module rather than being exported out of a
 * route file.
 *
 * The slugs come from lib/domain/industries.ts, which is where the set now
 * lives. This module adds what only the settings screens need: the long name,
 * the description, the icon and the focus placeholder.
 */

import { Music, Laptop, TrendingUp, Ticket, Clapperboard, Radio, type LucideIcon } from 'lucide-react'
import { INDUSTRY_SLUGS, type IndustrySlug } from '@/lib/domain/industries'

export interface Industry {
  id: IndustrySlug
  name: string
  description: string
  icon: LucideIcon
  /** Tailwind background class for the tile badge. */
  color: string
  /** Placeholder text for the focus box, so the field is not a blank stare. */
  focusExample: string
}

/**
 * Keyed rather than a bare array so every slug must appear. As a list, dropping
 * one would type-check and simply stop offering that industry on the screen.
 */
const CATALOGUE: Record<IndustrySlug, Omit<Industry, 'id'>> = {
  music: {
    name: 'Music & Entertainment',
    description: 'Streaming, labels, artists, releases, charts',
    icon: Music,
    color: 'bg-purple-500',
    focusExample:
      'UK indie, alternative and electronic. Independent artists and small labels. Not mainstream pop, hip-hop or celebrity news.',
  },
  tech: {
    name: 'Tech & SaaS',
    description: 'Startups, funding, launches, AI, software',
    icon: Laptop,
    color: 'bg-blue-500',
    focusExample:
      'Developer tools and B2B SaaS at seed to Series A. Not consumer apps, crypto or big-tech earnings.',
  },
  marketing: {
    name: 'Marketing & Growth',
    description: 'Growth hacking, campaigns, conversion, brand',
    icon: TrendingUp,
    color: 'bg-green-500',
    focusExample:
      'Organic search and content for small teams. Not paid media, adtech or enterprise martech.',
  },
  'live-touring': {
    name: 'Live & Touring',
    description: 'Tours, festivals, venues, ticketing, live business',
    icon: Ticket,
    color: 'bg-orange-500',
    focusExample:
      'Grassroots UK venues, small festivals and touring economics for independent acts. Not stadium tours or arena residencies.',
  },
  'sync-licensing': {
    name: 'Sync & Licensing',
    description: 'Film/TV sync, ad placements, publishing, royalties',
    icon: Clapperboard,
    color: 'bg-amber-500',
    focusExample:
      'Indie film and TV placements, publishing splits and royalty rulings. Not major-label catalogue sales.',
  },
  'radio-podcast': {
    name: 'Radio & Podcasting',
    description: 'Radio airplay, podcasting, audio platforms, plugging',
    icon: Radio,
    color: 'bg-teal-500',
    focusExample:
      'BBC Introducing, community and specialist radio, plugging and airplay. Not commercial breakfast shows or podcast celebrity signings.',
  },
}

/**
 * The catalogue as the screens read it, in the order the slugs are declared.
 * Built from CATALOGUE rather than written out again, so the two cannot differ.
 */
export const INDUSTRIES: readonly Industry[] = INDUSTRY_SLUGS.map((id) => ({
  id,
  ...CATALOGUE[id],
}))

/** The catalogue entry for a slug, or undefined for one we no longer offer. */
export function industryBySlug(slug: string): Industry | undefined {
  return INDUSTRIES.find((i) => i.id === slug)
}

/** The display name for a slug, falling back to the slug itself. */
export function industryName(slug: string): string {
  return industryBySlug(slug)?.name ?? slug
}
