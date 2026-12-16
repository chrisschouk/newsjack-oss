/**
 * The repair pass — what happens when a draft breaks the anti-slop rules.
 *
 * `ANTI_SLOP_RULES` states the rules and `scoreSlop` measures whether the model
 * obeyed them. Until now nothing acted on the answer: a draft that tripped six
 * detectors was saved and shown exactly like one that tripped none.
 *
 * This closes that loop. A draft that breaks a rule goes back to the model once,
 * with its own text and the specific violations attached, and the cleaner of the
 * two results is what the user sees. The model doing the rewriting is the one
 * that wrote the tell in the first place, so this is a second opinion rather
 * than a guarantee, which is why the score decides the winner instead of an
 * assumption that a rewrite is always better.
 *
 * Pure and model-free. The generation module owns the call; everything here is
 * a function of its inputs.
 */

import {
  describeSlop,
  isEngagementBaitClosing,
  splitSentences,
  type SlopCategory,
  type SlopResult,
} from './slop-score'

/**
 * The score at which a draft is worth a rewrite.
 *
 * Three is the weight of one lexical tell (a banned word, a faux-insight
 * opener, a weasel attribution) and below the weight of one structural tell
 * (a negation-assertion, a tricolon, engagement bait). So any single tell the
 * house rules name triggers a repair, and a lone leftover connector dash, which
 * `enforceStyleRules` has usually already rewritten by this point, does not.
 *
 * Calibrated against `slop-fixtures.ts`: every CLEAN_POSTS case scores 0 and
 * every SLOPPY_POSTS case scores 3 or more, so this threshold separates the
 * corpus exactly. A test asserts that separation, so the constant cannot drift
 * into nonsense as detectors are added.
 *
 * Score rather than density: a 25-word tweet with one banned word deserves the
 * same rewrite as a 300-word newsletter with one, and dividing by length would
 * let the long one through.
 */
export const SLOP_SCORE_LIMIT = 3

/** True when a draft breaks enough rules to be worth one rewrite. */
export function needsRepair(result: SlopResult): boolean {
  return result.score >= SLOP_SCORE_LIMIT
}

/**
 * What to actually do about each kind of tell.
 *
 * Naming the category is not enough: "negation-assertion" means nothing to a
 * model mid-generation, and a rewrite prompt that only lists category names
 * produces a draft that avoids the words rather than the construction.
 */
const REPAIR_GUIDANCE: Record<SlopCategory, string> = {
  'banned-word': 'Replace it with a plain word that says what you actually mean.',
  'banned-phrase': 'Delete the phrase and state the point directly.',
  'negation-assertion':
    'Delete the negative half entirely and keep only the positive claim. Never define the thing by what it is not.',
  'negation-correction':
    'Drop the "not X, but Y" correction. State Y on its own; the reader never proposed X.',
  'negation-comma-contrast':
    'Drop the "X, not Y" contrast. State the positive half on its own; defining the thing by what it is not is the tell.',
  'anaphoric-triple':
    'Three phrases opening with the same word is a rhythm, not an argument. Keep the one that carries a real point and cut the other two.',
  'question-fragment':
    'Asking a question and answering it in one word is a tic. Make the answer a sentence, or cut the question and state the answer.',
  'false-dichotomy':
    'Delete the "no in-between" framing. Say which of the two you actually think is happening.',
  'faux-insight': 'Cut the wind-up and open on the claim itself.',
  'rhetorical-opener': 'Cut the question and open on the answer.',
  'weasel-attribution': 'Name the source from the story or cut the claim.',
  'importance-puffery': 'State the fact and let the reader decide whether it matters.',
  'connector-dash': 'Use a comma or a full stop instead.',
  'empty-sentence':
    'This sentence sounds weighty but tells the reader nothing. Replace it with a concrete fact from the story, or cut it.',
  tricolon:
    'Break the three-part rhythm. Two of those fragments should be full sentences of different lengths.',
  'closing-recap': 'Delete the recap. End on the strongest concrete point already made.',
  'engagement-bait': 'Delete the closing question. End on a statement.',
  'uniform-rhythm':
    'Every sentence is nearly the same length. Put a sentence of five words or fewer next to one of twenty-five or more.',
}

/**
 * The rewrite request.
 *
 * Sent as a user prompt so the original system prompt, house standards and the
 * user's brand voice included, still frames it. A repair that discarded the
 * voice would trade one complaint for another.
 */
export function buildRepairPrompt(draft: string, result: SlopResult): string {
  const seen = new Set<SlopCategory>()
  const problems: string[] = []

  for (const hit of result.hits) {
    const guidance = REPAIR_GUIDANCE[hit.category]
    problems.push(`- "${hit.evidence}" (${hit.category}). ${guidance}`)
    seen.add(hit.category)
  }

  return `The draft below breaks house rules you were given. Rewrite it.

Problems found:
${problems.join('\n')}

Rules for the rewrite:
- Keep every fact, the same angle, the same voice and the same format and length as the draft.
- Fix the problems listed, and anything else in the draft that breaks the rules you were given.
- Do not add facts, names, numbers, quotes or links that are not already in the draft.
- Return only the rewritten post. No preamble, no explanation, no list of what you changed.

Draft:
"""
${draft}
"""`
}

/**
 * A one-line log summary of what a repair achieved, for the generation log.
 */
export function describeRepair(before: SlopResult, after: SlopResult): string {
  return `slop ${before.score} (${describeSlop(before)}) -> ${after.score} (${describeSlop(after)})`
}

/**
 * Removes a bolted-on closing question.
 *
 * Deliberately narrower than the scorer's own engagement-bait detector, which
 * flags any closing question so that the eval can measure them. This only
 * removes the comment-farming family ("What do you think?", "Who'd you bet
 * on?"), because deleting a sentence is destructive and a genuine closing
 * question is allowed by the rules.
 */
export function stripTrailingEngagementBait(text: string): string {
  const body = text.trimEnd()
  if (!isEngagementBaitClosing(body)) return body

  const sentences = splitSentences(body)
  const last = sentences[sentences.length - 1]
  const cut = body.lastIndexOf(last)
  if (cut <= 0) return body

  const trimmed = body.slice(0, cut).trimEnd()
  // Never return an empty post: if the bait was somehow the whole thing, the
  // original is still better than nothing.
  return trimmed || body
}
