/**
 * Whether a headline is about a death, a tragedy or abuse.
 *
 * The briefing hands every story an angle and tells people to post about it
 * quickly. On 22 December 2026 that put a "contrarian angle" on Mike Love's
 * death at the top of newsjack.cc. A model scores such a story highly because
 * everybody covers it, so the score cannot be the thing that stops it.
 *
 * Only the headline is read. Summaries mention deaths in passing, in tour
 * news and reviews, and music is full of names like The Killers, RIP Magic and
 * "Dead Company" that a single-word list would throw out. Each pattern
 * therefore needs the wording of a news report around the word.
 *
 * Stories caught here stay in the Stories feed. They are only kept out of the
 * briefing, which the homepage and the morning email are built from.
 */

import { headlineText } from '@/lib/briefings/same-story'

const DEATH_OR_TRAGEDY: readonly RegExp[] = [
  // Deaths reported directly.
  /\b(has|have) died\b|\bdies\b(?! down)/i,
  /\b(died|dead),? (at|aged?) (the age of )?\d/i,
  /\b(found|shot|feared|pronounced) dead\b/i,
  /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|dozens) (people )?(dead|killed)\b/i,
  /\bpass(ed|es) away\b|\bobituary\b|\bin memoriam\b/i,
  // Reaction to one, which is how most of the follow-up stories read.
  /\bmourn(s|ed|ing)?\b|\btributes? (paid|pours?|flood)|\b(pay|pays|paid|paying) tribute\b/i,
  /['’]s? (tragic |sudden |untimely )?(death|passing|suicide|murder|killing|funeral)\b/i,
  /\b(cause of|sudden|tragic|untimely) death\b/i,
  // Violence and disasters. "Killed" and "shooting" need context: videos are
  // shot, and budgets are killed.
  /\b(killed|injured|hurt) (in|by|after|at)\b.*\b(crash|shooting|attack|fire|blast|collapse|crush|stabbing)\b/i,
  /\b(mass|fatal|deadly|school|festival|nightclub|concert) (shooting|stabbing|crash|crush|fire|attack)\b/i,
  /\b(terror(ist)? attack|crowd crush|by suicide|fatal overdose|manslaughter|murdered)\b/i,
  /\bshooting (suspect|victim|spree)\b/i,
  // Abuse, told by or about the person it happened to.
  /\b(child|sexual|domestic) abuse\b|\babused as a child\b|\bsexual(ly)? assault(s|ed)?\b|\braped?\b/i,
  /\bmurder (trial|charges?|case|conviction|suspect|investigation)\b/i,
]

export function isDeathOrTragedy(title: string): boolean {
  const headline = headlineText(title)
  return DEATH_OR_TRAGEDY.some((pattern) => pattern.test(headline))
}
