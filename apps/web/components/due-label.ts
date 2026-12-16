/**
 * A post's send time, as a person would say it.
 *
 * Split from PostStatusBadge so it can be tested as the pure date maths it is,
 * the same way filters.ts sits beside ContentFilters.tsx. Everything here is
 * resolved in Europe/London rather than the server's zone: these strings are
 * rendered on the server too, in whichever region Vercel picks, so without a
 * fixed zone "today" would drift depending on where the request landed.
 */

import { hasPendingSend } from '@/lib/domain/post-lifecycle'

const LONDON = 'Europe/London'

const LONDON_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: LONDON,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** London's wall clock at an instant, as {year, month, day, hour, minute}. */
function londonWallClock(at: Date): Record<string, number> {
  const parts: Record<string, number> = {}
  for (const part of LONDON_PARTS.formatToParts(at)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  // en-GB renders midnight as 24, which Date.UTC would roll into the next day.
  if (parts.hour === 24) parts.hour = 0
  return parts
}

/** How far ahead of UTC London is at a given instant: +1h in BST, 0 in GMT. */
function londonOffsetMs(at: Date): number {
  const w = londonWallClock(at)
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) - startOfMinute(at)
}

function startOfMinute(at: Date): number {
  return Math.floor(at.getTime() / 60000) * 60000
}

/**
 * An instant as `datetime-local` wants it: a wall clock with no offset, in
 * London.
 *
 * London rather than the browser's own zone because every other time the app
 * prints is London, including the due label right beside this input and the day
 * headings in the library. A field that took one zone and a card that printed
 * another would mean the time you set is not the time you read back.
 *
 * Built from the formatted parts rather than by slicing `toISOString()`, which
 * would show a UK reader the UTC hour for half the year.
 */
export function toLondonInputValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const w = londonWallClock(date)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`
}

/**
 * The reverse: a London wall clock back to the instant it names, as ISO.
 *
 * Two passes because the offset depends on the answer. The first guess uses the
 * offset in force at the naive timestamp, which is right except within an hour
 * of a clock change; the second uses the offset at the guess, which settles it.
 * Returns null for anything unparseable so a caller cannot save an Invalid Date.
 */
export function fromLondonInputValue(value: string): string | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!match) return null

  const [, y, mo, d, h, mi] = match.map(Number)
  const naive = Date.UTC(y, mo - 1, d, h, mi)
  if (Number.isNaN(naive)) return null

  let guess = naive - londonOffsetMs(new Date(naive))
  guess = naive - londonOffsetMs(new Date(guess))
  return new Date(guess).toISOString()
}

/** yyyy-mm-dd for an instant, as seen in London. */
function londonDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: LONDON }).format(date)
}

/**
 * Returns null when there is no live promise to state: no time set, or a status
 * where `scheduled_for` is leftover data. A cancelled post keeps its old
 * timestamp in some paths, and a card claiming a send that will not happen is
 * worse than a card saying nothing.
 */
export function dueLabel(
  status: unknown,
  scheduledFor: string | null,
  now: Date = new Date()
): string | null {
  if (!scheduledFor || !hasPendingSend(status)) return null

  const due = new Date(scheduledFor)
  if (Number.isNaN(due.getTime())) return null

  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON,
    hour: '2-digit',
    minute: '2-digit',
  }).format(due)

  const day = londonDay(due)
  if (day === londonDay(now)) return `Due ${time} today`
  if (day === londonDay(new Date(now.getTime() + 24 * 60 * 60 * 1000))) {
    return `Due ${time} tomorrow`
  }

  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON,
    day: 'numeric',
    month: 'short',
  }).format(due)
  return `Due ${time}, ${date}`
}
