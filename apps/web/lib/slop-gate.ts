/**
 * The shared anti-slop gate.
 *
 * Every generation surface runs drafts through the same loop:
 *
 *   1. Score the draft (after the caller's deterministic polish/scrub).
 *   2. If dirty, run the deterministic scrub again and re-score.
 *   3. If the caller supplied a substance judge, ask it for empty sentences and
 *      add them to the score (`substance-check.ts`). Off by default.
 *   4. Only then, if still dirty, spend one LLM repair pass.
 *   5. Keep whichever copy wins on score, never shipping a worse repair.
 *   6. Fail soft on provider death. Surface stillDirty when nothing cleaned it.
 *
 * Deterministic scrubbing is the primary enforcement. The model repair is a
 * rare last resort for tells that cannot be rewritten without inventing prose.
 */

import { scoreSlop, describeSlop, type ScoreSlopOptions, type SlopResult } from '@/lib/slop-score'
import { needsRepair, buildRepairPrompt, describeRepair } from '@/lib/slop-repair'
import { scrubSlop, type ScrubOptions } from '@/lib/slop-scrub'
import { isPublishablePost } from '@/lib/llm'
import { buildSubstancePrompt, parseSubstanceVerdict } from '@/lib/substance-check'

/** One repair call. Receives the repair prompt, returns the model's text. */
export interface SlopGateCall {
  (prompt: string): Promise<{ text: string }>
}

export interface SlopGateInput {
  /** The draft to enforce. Never mutated by the gate. */
  draft: string
  /**
   * How a model-returned string becomes copy: style rules, engagement bait,
   * and the deterministic scrub. Applied to the repair candidate exactly as it
   * was to the draft, so both sides of the comparison are polished.
   */
  polish: (text: string) => string
  /** Publishability ceiling; a repair that outgrows it is discarded. */
  maxChars: number
  /** Runs the one allowed repair call. Closes over the caller's provider,
   *  voice and sampling so the rewrite matches the draft's register. */
  call: SlopGateCall
  /** Where the repair shows up in the logs (user id, "briefings-lead", ...). */
  logLabel: string
  /**
   * Options for the in-gate scrub pass. Callers that already scrubbed inside
   * `polish` can omit this; the second scrub is idempotent.
   */
  scrub?: ScrubOptions
  /** Forwarded to scoreSlop so profile avoid_words participate. */
  scoreOptions?: ScoreSlopOptions
  /**
   * Runs the substance judge. Omit to skip the check. The repair candidate is
   * not judged again, so the check costs at most one call per draft.
   */
  substance?: SlopGateCall
}

export interface SlopGateResult {
  text: string
  result: SlopResult
  /** Score before any scrub or repair, for persistence. */
  scoreBefore: SlopResult
  repaired: boolean
  repairAttempted: boolean
  /** True when the deterministic scrub improved the draft without an LLM call. */
  scrubbed: boolean
  /** True when the final text still scores at or above the repair threshold. */
  stillDirty: boolean
}

interface GateState {
  text: string
  result: SlopResult
  repaired: boolean
  repairAttempted: boolean
  scrubbed: boolean
}

function tryDeterministicScrub(
  input: SlopGateInput,
  state: GateState,
  scoreOptions: ScoreSlopOptions,
  scoreBefore: SlopResult
): void {
  if (!needsRepair(state.result)) return
  const candidate = input.polish(scrubSlop(state.text, input.scrub ?? {}))
  if (candidate === state.text) return

  const candidateScore = scoreSlop(candidate, scoreOptions)
  if (candidateScore.score >= state.result.score || !isPublishablePost(candidate, input.maxChars)) {
    return
  }
  state.text = candidate
  state.result = candidateScore
  state.scrubbed = true
  console.info(
    `[slop-gate] scrub for ${input.logLabel}: ${describeRepair(scoreBefore, candidateScore)}`
  )
}

async function trySubstanceCheck(input: SlopGateInput, state: GateState): Promise<void> {
  if (!input.substance) return
  try {
    const verdict = await input.substance(buildSubstancePrompt(state.text))
    const hits = parseSubstanceVerdict(verdict.text, state.text)
    if (hits.length === 0) return
    const score = state.result.score + hits.reduce((sum, hit) => sum + hit.weight, 0)
    state.result = {
      ...state.result,
      score,
      density: state.result.wordCount ? (score / state.result.wordCount) * 100 : 0,
      hits: [...state.result.hits, ...hits],
    }
    console.info(`[slop-gate] substance for ${input.logLabel}: ${hits.length} empty sentence(s)`)
  } catch (error) {
    console.error(`[slop-gate] substance check failed for ${input.logLabel}, skipping:`, error)
  }
}

async function tryModelRepair(
  input: SlopGateInput,
  state: GateState,
  scoreOptions: ScoreSlopOptions,
  scoreBefore: SlopResult
): Promise<void> {
  if (!needsRepair(state.result)) return
  state.repairAttempted = true

  try {
    const repair = await input.call(buildRepairPrompt(state.text, state.result))
    const candidate = input.polish(repair.text)
    const candidateScore = scoreSlop(candidate, scoreOptions)
    if (candidateScore.score < state.result.score && isPublishablePost(candidate, input.maxChars)) {
      state.text = candidate
      state.result = candidateScore
      state.repaired = true
    }
    const outcome = state.repaired ? '' : ' (kept the scrubbed draft)'
    console.info(
      `[slop-gate] repair for ${input.logLabel}: ${describeRepair(scoreBefore, candidateScore)}${outcome}`
    )
  } catch (error) {
    console.error(`[slop-gate] repair pass failed for ${input.logLabel}, keeping the draft:`, error)
  }
}

/**
 * Enforce the anti-slop rules on one draft. Prefer deterministic scrubbing;
 * spend an LLM repair only when scrubbing is not enough.
 */
export async function enforceSlopGate(input: SlopGateInput): Promise<SlopGateResult> {
  const scoreOpts = input.scoreOptions ?? {}
  const scoreBefore = scoreSlop(input.draft, scoreOpts)
  const state: GateState = {
    text: input.draft,
    result: scoreBefore,
    repaired: false,
    repairAttempted: false,
    scrubbed: false,
  }
  tryDeterministicScrub(input, state, scoreOpts, scoreBefore)
  await trySubstanceCheck(input, state)
  await tryModelRepair(input, state, scoreOpts, scoreBefore)

  return {
    text: state.text,
    result: state.result,
    scoreBefore,
    repaired: state.repaired,
    repairAttempted: state.repairAttempted,
    scrubbed: state.scrubbed,
    stillDirty: needsRepair(state.result),
  }
}

/** Human-readable summary of the gate's outcome, for callers that log it. */
export function describeGateResult(result: SlopResult, repaired: boolean): string {
  return `score ${result.score} (${describeSlop(result)})${repaired ? ', repaired' : ''}`
}
