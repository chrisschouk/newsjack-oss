/**
 * Refine orchestration — the database and model work behind a refine.
 *
 * Mirrors the split in `generate.ts`: the route is a thin HTTP adapter, this
 * module owns the reads, model calls and the write. Kept separate from
 * `generate.ts` because there is no story to fetch, generation allowance to
 * charge or format to resolve. It shares the voice and anti-slop gate, so a
 * model rewrite meets the same writing rules before it can replace a Post.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { completePrompt } from '@/lib/ai'
import { splitAttribution } from '@/lib/attribution'
import { resolveControls, maxTokensFor, type ControlsOverride } from '@/lib/controls'
import { maxCharsFor } from '@/lib/formats'
import { isPublishablePost } from '@/lib/llm'
import { scoreSlop, describeSlop } from '@/lib/slop-score'
import { enforceSlopGate, type SlopGateResult } from '@/lib/slop-gate'
import { SLOP_SCORE_LIMIT, stripTrailingEngagementBait } from '@/lib/slop-repair'
import { scrubSlop } from '@/lib/slop-scrub'
import { substanceJudge } from '@/lib/substance-check'
import type { SlopReport, Platform } from '@/lib/generate'
import {
  buildRefineRequest,
  canRefine,
  refineTemperature,
  MAX_REFINES_PER_DAY,
  refinesRemaining,
  resolveInstruction,
  MAX_REFINES_PER_POST,
} from '@/lib/refine'
import {
  getVoiceProfile,
  hasVoiceSignal,
  buildSystemPrompt,
  resolveStyle,
  enforceStyleRules,
  resolveGenerationConfig,
  type VoiceProfile,
} from '@/lib/voice'

export interface RefinePostParams {
  contentId: string
  presetId?: string | null
  instruction?: string | null
}

export interface RefinePostResult {
  content: string
  refineCount: number
  refinesRemaining: number
  /** How the post scored before this refine, and after it. */
  slopBefore: SlopReport
  slopAfter: SlopReport
  /** True once an original exists to go back to. */
  canRevert: boolean
  /** Refines left in today's account-wide allowance. */
  dailyRemaining: number
}

export interface RefineDeps {
  completePrompt?: typeof completePrompt
}

interface ContentRow {
  id: string
  platform: string
  content: string
  original_content: string | null
  refine_count: number
  /** The dials the post was generated with. resolveControls clamps whatever
   * jsonb actually holds, so a stale or malformed shape degrades rather than throws. */
  controls: ControlsOverride | null
}

interface RefineVoiceContext {
  loadedVoice: VoiceProfile | null
  style: ReturnType<typeof resolveStyle>
  generationConfig: ReturnType<typeof resolveGenerationConfig>
  system: string
}

interface RefinePromptContext {
  body: string
  attribution: string | null
  maxChars: number
  maxTokens: number
  slopBefore: SlopReport
}

function report(text: string, repaired = false): SlopReport {
  const result = scoreSlop(text)
  return {
    score: result.score,
    density: Math.round(result.density * 100) / 100,
    summary: describeSlop(result),
    repaired,
    scrubbed: false,
    stillDirty: result.score >= SLOP_SCORE_LIMIT,
  }
}

function gateReport(gate: SlopGateResult): SlopReport {
  return {
    score: gate.result.score,
    density: Math.round(gate.result.density * 100) / 100,
    summary: describeSlop(gate.result),
    repaired: gate.repaired,
    scrubbed: gate.scrubbed,
    stillDirty: gate.stillDirty,
  }
}

async function loadOwnedPost(
  supabase: SupabaseClient,
  userId: string,
  contentId: string
): Promise<ContentRow> {
  const { data, error } = await supabase
    .from('generated_content')
    .select('id, platform, content, original_content, refine_count, controls')
    .eq('id', contentId)
    // Scoped by user_id as well as id: RLS should already prevent this, but a
    // refine rewrites a row in place and defence in depth is cheap here.
    .eq('user_id', userId)
    .single()

  if (error || !data) throw new RefineInputError('Post not found')
  return data as ContentRow
}

function requireInstruction(params: RefinePostParams): string {
  const instruction = resolveInstruction(params.presetId, params.instruction)
  if (instruction === null) {
    throw new RefineInputError('Say what you want changed, or pick one of the suggestions.')
  }
  return instruction
}

function assertPostCanBeRefined(post: ContentRow): void {
  if (!canRefine(post.refine_count)) throw new RefineLimitError(post.refine_count)
}

async function claimDailyRefine(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data: claimed, error } = await supabase.rpc('claim_refine')
  if (error) {
    console.error(`[refine] could not claim a daily refine for ${userId}:`, error)
    throw new RefineInputError('Could not start the rewrite. Try again.')
  }

  const used = typeof claimed === 'number' ? claimed : MAX_REFINES_PER_DAY
  if (used < 0) throw new RefineDailyLimitError()
  return Math.max(0, MAX_REFINES_PER_DAY - used)
}

function appendExtraRules(system: string, extraRules: string): string {
  if (!extraRules) return system
  return `${system}\n\nAdditional rules from the user, which outrank the house guidance above but never the anti-slop rules or the facts of the story:\n${extraRules}`
}

async function loadRefineVoice(
  supabase: SupabaseClient,
  userId: string
): Promise<RefineVoiceContext> {
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle()
  const { data: tierLimit } = await supabase
    .from('tier_limits')
    .select('has_custom_voice')
    .eq('tier', subscription?.tier || 'free')
    .maybeSingle()

  const loadedVoice = tierLimit?.has_custom_voice ? await getVoiceProfile(supabase, userId) : null
  const voice = hasVoiceSignal(loadedVoice) ? loadedVoice : null
  const generationConfig = resolveGenerationConfig(loadedVoice)
  return {
    loadedVoice,
    style: resolveStyle(loadedVoice),
    generationConfig,
    system: appendExtraRules(buildSystemPrompt(voice), generationConfig.extraRules),
  }
}

function prepareRefinePrompt(
  post: ContentRow,
  generationConfig: RefineVoiceContext['generationConfig']
): RefinePromptContext {
  const { body, attribution } = splitAttribution(post.content)
  const controls = resolveControls(null, post.controls)
  const maxChars = maxCharsFor(post.platform)
  if (body.length > maxChars) {
    throw new RefineInputError(
      'This post is too long to rewrite. Shorten it first, or generate a fresh one.'
    )
  }

  const dialCeiling = generationConfig.maxTokens ?? maxTokensFor(controls)
  return {
    body,
    attribution,
    maxChars,
    maxTokens: Math.min(4096, Math.max(dialCeiling, Math.ceil(body.length / 3))),
    slopBefore: report(body),
  }
}

async function requestRefinement(
  callComplete: typeof completePrompt,
  params: RefinePostParams,
  instruction: string,
  prompt: RefinePromptContext,
  voice: RefineVoiceContext
): Promise<string> {
  const completion = await callComplete({
    system: voice.system,
    prompt: buildRefineRequest(prompt.body, params.presetId, instruction),
    maxTokens: prompt.maxTokens,
    temperature: refineTemperature(voice.generationConfig.temperature),
  })

  return scrubSlop(stripTrailingEngagementBait(enforceStyleRules(completion.text, voice.style)), {
    avoidWords: voice.loadedVoice?.avoid_words ?? [],
    hashtags: voice.style.hashtags,
  })
}

async function enforceRefinement(
  callComplete: typeof completePrompt,
  userId: string,
  rewritten: string,
  prompt: RefinePromptContext,
  voice: RefineVoiceContext
): Promise<SlopGateResult> {
  const scrub = {
    avoidWords: voice.loadedVoice?.avoid_words ?? [],
    hashtags: voice.style.hashtags,
  }
  const polish = (text: string) =>
    scrubSlop(stripTrailingEngagementBait(enforceStyleRules(text, voice.style)), scrub)

  return enforceSlopGate({
    draft: rewritten,
    polish,
    maxChars: prompt.maxChars,
    substance: substanceJudge(callComplete),
    call: async (repairPrompt) =>
      callComplete({
        system: voice.system,
        prompt: repairPrompt,
        maxTokens: prompt.maxTokens,
        temperature: refineTemperature(voice.generationConfig.temperature),
      }),
    logLabel: `refine:${userId}`,
    scrub,
    scoreOptions: { avoidWords: scrub.avoidWords },
  })
}

function requirePublishableRewrite(rewritten: string, maxChars: number): void {
  if (!isPublishablePost(rewritten, maxChars)) {
    throw new RefineInputError('The rewrite came back unusable. Try again, or word it differently.')
  }
}

async function saveRefinement(
  supabase: SupabaseClient,
  userId: string,
  post: ContentRow,
  content: string
): Promise<number> {
  const refineCount = post.refine_count + 1
  const { data: saved, error } = await supabase
    .from('generated_content')
    .update({
      content,
      refine_count: refineCount,
      original_content: post.original_content ?? post.content,
    })
    .eq('id', post.id)
    .eq('user_id', userId)
    .eq('refine_count', post.refine_count)
    .select('id')

  if (error) {
    console.error(`[refine] failed to save ${post.id} for ${userId}:`, error)
    throw new RefineInputError('Could not save the rewrite. Try again.')
  }
  if (Array.isArray(saved) && saved.length === 0) throw new RefineLimitError(post.refine_count)
  return refineCount
}

/**
 * Applies one requested change to an existing post.
 *
 * Charges nothing against the daily generation limit. Refining is how a post
 * gets good, and making people pay a generation for it would push them towards
 * accepting worse output, which is the problem this exists to solve. The
 * per-post cap is what bounds the cost instead.
 */
export async function refinePost(
  supabase: SupabaseClient,
  userId: string,
  params: RefinePostParams,
  deps: RefineDeps = {}
): Promise<RefinePostResult> {
  const instruction = requireInstruction(params)
  const post = await loadOwnedPost(supabase, userId, params.contentId)
  assertPostCanBeRefined(post)
  const dailyRemaining = await claimDailyRefine(supabase, userId)
  const voice = await loadRefineVoice(supabase, userId)
  const prompt = prepareRefinePrompt(post, voice.generationConfig)
  const rewritten = await requestRefinement(
    deps.completePrompt ?? completePrompt,
    params,
    instruction,
    prompt,
    voice
  )
  requirePublishableRewrite(rewritten, prompt.maxChars)
  const gate = await enforceRefinement(
    deps.completePrompt ?? completePrompt,
    userId,
    rewritten,
    prompt,
    voice
  )
  if (gate.stillDirty) {
    throw new RefineInputError(
      'The rewrite still contains a blocked writing pattern. Try again, or change the instruction.'
    )
  }

  const content = prompt.attribution ? `${gate.text}\n\n${prompt.attribution}` : gate.text
  const refineCount = await saveRefinement(supabase, userId, post, content)

  return {
    content,
    refineCount,
    refinesRemaining: refinesRemaining(refineCount),
    slopBefore: prompt.slopBefore,
    // Scored on the rewrite, not on `content`, so it is comparable with
    // slopBefore, which was taken with the credit stripped. Appending the
    // credit moves the closing sentence, which silences the engagement-bait
    // detector and would have shown the user an improvement that partly was not
    // one, next to an undo button.
    slopAfter: gateReport(gate),
    canRevert: true,
    dailyRemaining,
  }
}

/**
 * Puts the post back to how it was generated.
 *
 * Deliberately does not refund `refine_count`. The cap bounds model calls, and
 * a revert does not un-spend the ones already made; refunding would make an
 * unlimited loop out of refine-then-revert.
 */
export async function revertPost(
  supabase: SupabaseClient,
  userId: string,
  contentId: string
): Promise<RefinePostResult> {
  const post = await loadOwnedPost(supabase, userId, contentId)

  if (!post.original_content) {
    throw new RefineInputError('This post has not been refined, so there is nothing to undo.')
  }

  const { error } = await supabase
    .from('generated_content')
    .update({ content: post.original_content, original_content: null })
    .eq('id', post.id)
    .eq('user_id', userId)

  if (error) {
    console.error(`[refine] failed to revert ${post.id} for ${userId}:`, error)
    throw new RefineInputError('Could not undo the changes. Try again.')
  }

  return {
    content: post.original_content,
    refineCount: post.refine_count,
    refinesRemaining: refinesRemaining(post.refine_count),
    slopBefore: report(post.content),
    slopAfter: report(post.original_content),
    canRevert: false,
    // Undoing costs no model call, so it claims nothing from the day's
    // allowance and cannot report what is left without a read it does not need.
    dailyRemaining: MAX_REFINES_PER_DAY,
  }
}

/** Thrown when the request cannot be acted on. The caller maps it to 400. */
export class RefineInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RefineInputError'
  }
}

/** Thrown when the account has spent today's refines. The caller maps it to 429. */
export class RefineDailyLimitError extends Error {
  readonly limit = MAX_REFINES_PER_DAY

  constructor() {
    super(`That is all ${MAX_REFINES_PER_DAY} refines for today. They reset at midnight UTC.`)
    this.name = 'RefineDailyLimitError'
  }
}

/** Thrown when a post has used all its refines. The caller maps it to 429. */
export class RefineLimitError extends Error {
  readonly limit = MAX_REFINES_PER_POST
  readonly used: number

  constructor(used: number) {
    super(`This post has used all ${MAX_REFINES_PER_POST} refines.`)
    this.name = 'RefineLimitError'
    this.used = used
  }
}

export type { Platform }
