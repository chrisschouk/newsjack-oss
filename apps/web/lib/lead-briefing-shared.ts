/**
 * The parts of lib/lead-briefing.ts the browser needs. Kept apart because the
 * main module signs unsubscribe links with Node's crypto, which must not be
 * bundled into a page.
 */

export const LEAD_BRIEFING_SOURCE = 'newsjack-morning-briefing'

export const LEAD_SURFACES = ['roast', 'briefings', 'answer_engine', 'homepage'] as const
export type LeadSurface = (typeof LEAD_SURFACES)[number]
