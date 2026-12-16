import type { StoryData } from '@/app/api/generate/helpers'
import { appendAttribution } from '@/lib/attribution'
import { checkGrounding, type GroundingReport } from '@/lib/grounding'
import { looksLikeRefusal } from '@/lib/llm'
import { enforceSlopGate, type SlopGateCall, type SlopGateResult } from '@/lib/slop-gate'
import type { ScoreSlopOptions } from '@/lib/slop-score'
import type { ScrubOptions } from '@/lib/slop-scrub'

declare const acceptedJack: unique symbol

/** Text that has passed the shared Jack acceptance policy. */
export type AcceptedJack = string & { readonly [acceptedJack]: true }

export class JackAcceptanceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JackAcceptanceError'
  }
}

export interface JackAcceptanceInput {
  draft: string
  story: StoryData
  includeSource: boolean
  /** The writer's own notes; names and figures from them are grounded too. */
  notes?: string
  maxChars: number
  logLabel: string
  polish: (text: string) => string
  repair: SlopGateCall
  substance?: SlopGateCall
  retryRefusal?: () => Promise<string>
  scrub?: ScrubOptions
  scoreOptions?: ScoreSlopOptions
}

export interface JackAcceptanceResult {
  jack: AcceptedJack
  gate: SlopGateResult
  grounding: GroundingReport
}

function fitsAcceptanceBoundary(text: string, maxChars: number): boolean {
  const trimmed = text.trim()
  return trimmed.length > 0 && trimmed.length <= maxChars && !looksLikeRefusal(trimmed)
}

/**
 * One acceptance boundary for every model-produced Jack.
 *
 * Refusals never become Posts. Style and deterministic repairs run before the
 * optional model repair, grounding is observed before attribution, and source
 * text is appended last so a model cannot rewrite it.
 */
export async function acceptJack(input: JackAcceptanceInput): Promise<JackAcceptanceResult> {
  let draft = input.polish(input.draft)

  if (looksLikeRefusal(draft)) {
    if (!input.retryRefusal) {
      throw new JackAcceptanceError('The writing model did not return a Jack.')
    }
    draft = input.polish(await input.retryRefusal())
  }

  if (!fitsAcceptanceBoundary(draft, input.maxChars)) {
    throw new JackAcceptanceError('The writing model did not return a publishable Jack.')
  }

  const gate = await enforceSlopGate({
    draft,
    polish: input.polish,
    maxChars: input.maxChars,
    logLabel: input.logLabel,
    scrub: input.scrub,
    scoreOptions: input.scoreOptions,
    call: input.repair,
    substance: input.substance,
  })

  const grounding = checkGrounding(
    gate.text,
    [input.story.title, input.story.summary ?? '', input.story.url ?? '', input.notes ?? ''],
    { allow: [input.story.source_name ?? ''].filter(Boolean) }
  )
  const attributed = input.includeSource ? appendAttribution(gate.text, input.story) : gate.text

  if (!fitsAcceptanceBoundary(attributed, input.maxChars)) {
    throw new JackAcceptanceError('The accepted Jack does not fit the selected platform.')
  }

  return { jack: attributed as AcceptedJack, gate, grounding }
}
