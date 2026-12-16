/**
 * Output validation for model replies.
 *
 * One guard decides whether a model's reply is a real, publishable post or a
 * refusal / meta-comment that must never reach a reader. Model *selection* is
 * not here: every call goes through `completePrompt` in lib/ai.ts, which owns
 * the OpenRouter model chain. The daily email regression that motivated this:
 * when a story is thin, unverifiable or fabricated, the model correctly refuses
 * ("I can't write this post because the story appears to contain fabricated
 * details…") — but that refusal was being dropped verbatim into the
 * "Ready to post — copy & paste" block. Refusals are useful signal for us; they
 * are never something a reader should see.
 */

/**
 * Sentinel a prompt can ask the model to return when it has nothing publishable
 * (story too thin, unverifiable, or fabricated). Cleaner than letting the model
 * improvise a chatty refusal we then have to detect.
 */
export const NO_OUTPUT_SENTINEL = 'NONE'

// First-person refusals and "I'm an AI" / meta framing. These are the shapes a
// model produces when it declines or talks *about* the task instead of doing it.
const REFUSAL_PATTERNS: RegExp[] = [
  /\bi (?:can'?t|cannot|could not|couldn'?t)\b/i,
  /\bi (?:won'?t|will not)\b/i,
  /\bi'?m (?:not able|unable|afraid)\b/i,
  /\bi am (?:not able|unable)\b/i,
  /\bi'?m sorry\b/i,
  /\bas an ai\b/i,
  /\b(?:a|the|large )?language model\b/i,
  /\bi only work (?:from|with) real\b/i,
  /\bi'?d be happy to\b/i,
  /\bdo you have a (?:genuine|real) story\b/i,
  /\bwould you like me to\b/i,
  /\blet me know if\b/i,
]

// Claims that the underlying story is not real. A finished post about a genuine
// story would not describe the story itself this way.
const FABRICATION_PATTERNS: RegExp[] = [
  /\bfabricat/i,
  /\b(?:does|doesn'?t|do not|don'?t) (?:not )?(?:appear to )?exist\b/i,
  /\b(?:can'?t|cannot|unable to) (?:verify|confirm|find)\b/i,
  /\bno (?:public|official|credible) (?:disclosure|record|source|evidence|report)\b/i,
  /\b(?:isn'?t|is not|not) (?:a )?real\b/i,
  /\b(?:appears|seems) to be (?:made up|fake|satir)/i,
]

/**
 * True when a model reply is a refusal or talks about the task rather than being
 * the finished post. Case-insensitive; safe on empty input.
 */
export function looksLikeRefusal(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (t.toUpperCase() === NO_OUTPUT_SENTINEL) return true
  return [...REFUSAL_PATTERNS, ...FABRICATION_PATTERNS].some((re) => re.test(t))
}

/**
 * The shortest thing that can be called a post.
 *
 * There was no floor here at all, only a ceiling, and the slop gate picks
 * whichever version of a draft scores lower. A very short string has nothing in
 * it to trip a rule, so it scores zero and wins every time. The dial eval caught
 * exactly that on 1 Sep 2026: a repair pass returned six characters, they beat a
 * good draft on score, passed this check, and shipped.
 *
 * 40 is the number the eval already asserts a real generation clears. Seven
 * words or so: below that nobody has written a post, whatever it scores.
 */
export const MIN_PUBLISHABLE_CHARS = 40

/**
 * Gate a candidate post before it is shown to a reader. Returns true only for a
 * non-empty, reasonably-sized, non-refusal string.
 *
 * @param text     the model's reply
 * @param maxChars reject anything longer — a "ready to post" draft is short;
 *                 an overlong reply is usually the model narrating, not posting.
 */
export function isPublishablePost(text: string | null | undefined, maxChars = 2000): boolean {
  if (!text) return false
  const t = text.trim()
  if (t.length < MIN_PUBLISHABLE_CHARS || t.length > maxChars) return false
  return !looksLikeRefusal(t)
}

/**
 * Hardened framing to append on a retry when the first attempt refused. The
 * usual cause is a real story that post-dates the model's training, so it
 * assumes the event is fake. This tells it plainly that the story is confirmed
 * and current, and to write it.
 */
export const REFUSAL_RETRY_INSTRUCTION = `IMPORTANT: The story above is confirmed, real, current news from a live news feed. It is more recent than your training data, which is why it may be unfamiliar — that is expected and does not make it false. Do not refuse, hedge, or add any disclaimer about verification. Write the finished post now, using only the facts given.`
