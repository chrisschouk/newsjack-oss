/**
 * The generation orchestration module — the single interface for producing a
 * post from a story or article payload.
 *
 * Every caller that needs to create a Jack (the HTTP route, the CLI, the
 * MCP server, the cron) goes through `generatePost()`. The function owns the
 * DB reads/writes and prompt orchestration; pure prompt-building and style
 * helpers live in the modules it imports.
 *
 * Before this module existed, every generation path either called the HTTP API
 * (adding latency and coupling) or replicated the orchestration. One interface
 * replaces N copies.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { AllModelsFailedError, completePrompt, describeAiError, ProviderError } from '@/lib/ai'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { describeViolations } from '@/lib/grounding'
import { describeSlop } from '@/lib/slop-score'
import { stripTrailingEngagementBait } from '@/lib/slop-repair'
import { scrubSlop } from '@/lib/slop-scrub'
import { REFUSAL_RETRY_INSTRUCTION } from '@/lib/llm'
import {
  getVoiceProfile,
  hasVoiceSignal,
  buildSystemPrompt,
  resolveStyle,
  enforceStyleRules,
  controlDefaultsFrom,
  resolveGenerationConfig,
  type StyleRules,
  type VoiceProfile,
} from '@/lib/voice'
import { resolveControls, temperatureFor, maxTokensFor, type OutputControls } from '@/lib/controls'
import { resolveFormat, type Platform } from '@/lib/formats'
import {
  buildPrompt,
  buildUsagePayload,
  type ExtractedArticle,
  type UsagePayload,
} from '@/app/api/generate/helpers'
import { fallbackDailyLimit } from '@/lib/tiers'
import { shapeLayout } from '@/lib/post-layout'
import { resolveOwnedStory, StoryIntakeError } from '@/lib/story-intake'
import { acceptJack, JackAcceptanceError } from '@/lib/jack-acceptance'
import { substanceJudge } from '@/lib/substance-check'
import { formatEditExamples, loadEditExamples, type EditExample } from '@/lib/edit-examples'

export type { Platform }

export interface GeneratePostParams {
  storyId?: string | null
  platform: Platform
  /** Preview spends the normal allowance but creates no durable Post. */
  mode?: 'save' | 'preview'
  format?: string
  article?: ExtractedArticle
  controls?: Record<string, unknown>
  /** The writer's own material for this post. Counts as grounded, like the story. */
  notes?: string
  voiceOverrides?: Partial<
    Pick<VoiceProfile, 'tone' | 'allow_emojis' | 'allow_em_dashes' | 'allow_hashtags'>
  >
}

/**
 * What became of the user's brand voice on this generation.
 *
 * `usedVoice` alone could not tell a user why their edits changed nothing: an
 * unentitled tier, a profile with every field blank and no profile at all all
 * reported the same false. Each of those needs a different thing done about it,
 * so each gets its own name.
 */
export type VoiceStatus =
  /** A profile was found, had something to say, and shaped the prompt. */
  | 'applied'
  /** A profile exists but every field that shapes the prompt is empty. */
  | 'no-signal'
  /** The tier does not include custom voice, so the profile was never loaded. */
  | 'not-entitled'
  /** The tier allows a custom voice and the user has not made one. */
  | 'none'

/** What the slop scorer made of the copy the user is about to see. */
export interface SlopReport {
  score: number
  density: number
  /** Per-category counts, e.g. "negation-assertion×2, banned-word×1". */
  summary: string
  /** True when a repair pass ran and its rewrite scored better than the draft. */
  repaired: boolean
  /** True when the deterministic scrub improved the draft without an LLM call. */
  scrubbed: boolean
  /** True when the final text still scores at or above the repair threshold. */
  stillDirty: boolean
}

export interface GeneratePostResult {
  content: string
  platform: Platform
  contentId?: string
  format: string
  controls: OutputControls
  usedVoice: boolean
  canUseVoice: boolean
  voiceStatus: VoiceStatus
  slop: SlopReport
  usage: UsagePayload
}

/**
 * How long a finished post can plausibly be, per platform, before it is more
 * likely to be the model narrating than posting.
 *
 * `isPublishablePost` defaults to 2000, which is under a newsletter deep-dive's
 * own 300-450 word brief, so passing an explicit ceiling is what stops the guard
 * rejecting the longest legitimate format.
 */
export const PUBLISHABLE_MAX_CHARS: Record<Platform, number> = {
  // A six-tweet thread with its numbering runs close to 1800, so the ceiling
  // sits above that rather than on it.
  twitter: 3000,
  linkedin: 3000,
  newsletter: 8000,
}

/**
 * Seams for tests. Production passes nothing and gets the real network and DB.
 */
export interface GenerateDeps {
  completePrompt?: typeof completePrompt
  /** Claims one paid generation. Hosted Agent Operations use a service-role RPC. */
  claimGeneration?: (userId: string) => Promise<number>
  /** Refunds a claimed generation. Defaults to the service-role RPC below. */
  releaseGeneration?: (userId: string) => Promise<void>
}

/**
 * Hands the claimed generation back when the model never produced anything.
 *
 * The claim happens before the model call, because reading a count and writing
 * it back seconds later is the race a cap has to survive. That ordering costs a
 * spent generation whenever the provider then fails, which claim_refine and
 * claim_roast simply accept.
 *
 * Generations cannot accept it. The free tier is one a day and /welcome step 4
 * spends it, so a provider outage during first run would leave a new account
 * unable to finish onboarding until midnight, having watched nothing work. Both
 * providers were down on 1 Sep 2026.
 *
 * Only a provider failure refunds. A refusal does not: the model answered, we
 * paid for the completion, and refunding those would make an unparseable story
 * an unlimited supply of free model calls. Nor does a failure to save, because
 * by then the user has their post.
 *
 * release_generation is service-role only by design. A refund a user can call
 * is a cap they can clear, so it is not reachable with the public anon key.
 */
async function releaseGenerationViaServiceRole(userId: string): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error(
      `[generate] no service role key configured, so ${userId} keeps a generation they never received`
    )
    return
  }

  const admin = createClient<Database>(url, key, { auth: { persistSession: false } })
  const { error: refundError } = await admin.rpc('release_generation', { p_user_id: userId })

  if (refundError) {
    console.error('[generate] could not refund the claimed generation:', refundError.message)
    return
  }
  console.warn(`[generate] provider failed, refunded the claimed generation for ${userId}`)
}

/** True only when the model produced nothing at all. See the note above. */
function isProviderFailure(error: unknown): boolean {
  return error instanceof AllModelsFailedError || error instanceof ProviderError
}

interface GenerationEntitlement {
  tier: string
  dailyLimit: number
  canUseVoice: boolean
}

interface GenerationVoice {
  loadedVoice: VoiceProfile | null
  promptVoice: VoiceProfile | null
  style: StyleRules
  usedVoice: boolean
  voiceStatus: VoiceStatus
}

interface GenerationPlan {
  format: ReturnType<typeof resolveFormat>
  controls: OutputControls
  callOptions: { system: string; maxTokens: number; temperature: number }
  userPrompt: string
  maxChars: number
  scrubOptions: { avoidWords: string[]; hashtags: boolean }
  polish: (text: string) => string
  notes?: string
}

type AcceptedJack = Awaited<ReturnType<typeof acceptJack>>

async function resolveStoryInput(
  supabase: SupabaseClient,
  userId: string,
  params: Pick<GeneratePostParams, 'storyId' | 'article'>
) {
  try {
    return await resolveOwnedStory(supabase, userId, params)
  } catch (error) {
    if (error instanceof StoryIntakeError) throw new GenerationInputError(error.message)
    throw error
  }
}

async function loadGenerationEntitlement(
  supabase: SupabaseClient,
  userId: string
): Promise<GenerationEntitlement> {
  const { data: subscription, error: subscriptionError } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle()
  if (subscriptionError) {
    console.error('Failed to load subscription, defaulting to free tier:', subscriptionError)
  }
  const tier = subscription?.tier || 'free'

  const { data: tierLimit, error: tierLimitError } = await supabase
    .from('tier_limits')
    .select('stories_per_day, has_custom_voice')
    .eq('tier', tier)
    .single()
  if (tierLimitError) {
    console.error('Failed to load tier limits, defaulting to 1/day:', tierLimitError)
  }
  return {
    tier,
    dailyLimit: tierLimit?.stories_per_day || fallbackDailyLimit(),
    canUseVoice: Boolean(tierLimit?.has_custom_voice),
  }
}

async function defaultGenerationClaim(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc('claim_generation')
  if (error) throw error
  return typeof data === 'number' ? data : -1
}

async function claimDailyGeneration(
  supabase: SupabaseClient,
  userId: string,
  dailyLimit: number,
  claimOverride?: (userId: string) => Promise<number>
): Promise<number> {
  try {
    const claimed = claimOverride
      ? await claimOverride(userId)
      : await defaultGenerationClaim(supabase)
    if (claimed < 0) throw new GenerationLimitError(dailyLimit, dailyLimit)
    return claimed
  } catch (error) {
    if (error instanceof GenerationLimitError) throw error
    console.error('Failed to claim a daily generation:', error)
    throw new GenerationClaimError()
  }
}

function voiceStatusFor(
  canUseVoice: boolean,
  loadedVoice: VoiceProfile | null,
  usedVoice: boolean
): VoiceStatus {
  if (!canUseVoice) return 'not-entitled'
  if (!loadedVoice) return 'none'
  return usedVoice ? 'applied' : 'no-signal'
}

async function resolveGenerationVoice(
  supabase: SupabaseClient,
  userId: string,
  canUseVoice: boolean,
  overrides: GeneratePostParams['voiceOverrides']
): Promise<GenerationVoice> {
  const stored = canUseVoice ? await getVoiceProfile(supabase, userId) : null
  const loadedVoice =
    canUseVoice && overrides ? ({ ...(stored ?? {}), ...overrides } as VoiceProfile) : stored
  const promptVoice = hasVoiceSignal(loadedVoice) ? loadedVoice : null
  const usedVoice = promptVoice !== null
  return {
    loadedVoice,
    promptVoice,
    style: resolveStyle(loadedVoice),
    usedVoice,
    voiceStatus: voiceStatusFor(canUseVoice, loadedVoice, usedVoice),
  }
}

function buildGenerationPlan(
  story: Awaited<ReturnType<typeof resolveStoryInput>>,
  params: GeneratePostParams,
  voice: GenerationVoice,
  editExamples: readonly EditExample[] = []
): GenerationPlan {
  const format = resolveFormat(params.platform, params.format)
  const controls = resolveControls(controlDefaultsFrom(voice.loadedVoice), params.controls)
  const config = resolveGenerationConfig(voice.loadedVoice)
  const basePrompt = buildSystemPrompt(voice.promptVoice)
  const withRules = config.extraRules
    ? `${basePrompt}\n\nAdditional rules from the user, which outrank the house guidance above but never the anti-slop rules or the facts of the story:\n${config.extraRules}`
    : basePrompt
  const edits = formatEditExamples(editExamples)
  const system = edits ? `${withRules}\n\n${edits}` : withRules
  const scrubOptions = {
    avoidWords: voice.loadedVoice?.avoid_words ?? [],
    hashtags: voice.style.hashtags,
  }
  return {
    format,
    controls,
    callOptions: {
      system,
      maxTokens: config.maxTokens ?? maxTokensFor(controls),
      temperature: config.temperature ?? temperatureFor(controls),
    },
    userPrompt: buildPrompt(
      story,
      params.platform,
      voice.style,
      params.format,
      controls,
      params.notes
    ),
    notes: params.notes,
    maxChars: PUBLISHABLE_MAX_CHARS[params.platform],
    scrubOptions,
    polish: (text) =>
      shapeLayout(
        scrubSlop(stripTrailingEngagementBait(enforceStyleRules(text, voice.style)), scrubOptions),
        params.platform,
        params.format
      ),
  }
}

/** Sticky cache key for one user's Jack generations within OpenRouter's TTL. */
function generationSessionId(userId: string): string {
  return `nj-gen:${userId}`
}

async function completeWithRefund(
  prompt: string,
  plan: GenerationPlan,
  userId: string,
  complete: typeof completePrompt,
  release: (userId: string) => Promise<void>
) {
  try {
    return await complete({
      ...plan.callOptions,
      prompt,
      sessionId: generationSessionId(userId),
    })
  } catch (error) {
    if (isProviderFailure(error)) await release(userId)
    throw error
  }
}

async function completeAcceptedJack(
  story: Awaited<ReturnType<typeof resolveStoryInput>>,
  plan: GenerationPlan,
  userId: string,
  complete: typeof completePrompt,
  release: (userId: string) => Promise<void>
): Promise<AcceptedJack> {
  const completion = await completeWithRefund(plan.userPrompt, plan, userId, complete, release)
  try {
    return await acceptJack({
      draft: completion.text,
      story,
      includeSource: plan.controls.includeSource,
      notes: plan.notes,
      polish: plan.polish,
      maxChars: plan.maxChars,
      logLabel: userId,
      scrub: plan.scrubOptions,
      scoreOptions: { avoidWords: plan.scrubOptions.avoidWords },
      repair: (prompt) =>
        complete({
          ...plan.callOptions,
          prompt,
          sessionId: generationSessionId(userId),
        }),
      substance: substanceJudge(complete),
      retryRefusal: async () => {
        console.warn(
          `[generate] draft read as a refusal for ${userId}, retrying with hardened framing`
        )
        const retry = await completeWithRefund(
          `${plan.userPrompt}\n\n${REFUSAL_RETRY_INSTRUCTION}`,
          plan,
          userId,
          complete,
          release
        )
        return retry.text
      },
    })
  } catch (error) {
    if (error instanceof JackAcceptanceError) throw new GenerationRefusedError()
    throw error
  }
}

function reportGrounding(userId: string, accepted: AcceptedJack): void {
  if (accepted.grounding.ok) return
  console.warn(
    `[generate] details not present in story for ${userId}: ${describeViolations(accepted.grounding.violations)}`
  )
}

async function persistPost(
  supabase: SupabaseClient,
  userId: string,
  storyId: string,
  params: GeneratePostParams,
  plan: GenerationPlan,
  voice: GenerationVoice,
  accepted: AcceptedJack
): Promise<{ id: string } | null> {
  if ((params.mode ?? 'save') === 'preview') return null
  const gate = accepted.gate
  const score = gate.result
  const { data, error } = await supabase
    .from('generated_content')
    .insert({
      user_id: userId,
      story_id: storyId,
      platform: params.platform,
      content: accepted.jack,
      is_published: false,
      format: plan.format.id,
      controls: plan.controls,
      generation_settings: {
        voiceStatus: voice.voiceStatus,
        usedVoice: voice.usedVoice,
        slopBefore: gate.scoreBefore.score,
        slopAfter: score.score,
        slopDensity: Math.round(score.density * 100) / 100,
        scrubbed: gate.scrubbed,
        repaired: gate.repaired,
        stillDirty: gate.stillDirty,
      },
    })
    .select('id')
    .single()

  if (error || !data) {
    console.error('Error saving content:', error)
    throw new GenerationPersistenceError()
  }
  return data
}

async function markStoryUsed(
  supabase: SupabaseClient,
  userId: string,
  storyId: string,
  mode: GeneratePostParams['mode']
): Promise<void> {
  if (mode === 'preview') return
  const { error } = await supabase
    .from('stories')
    .update({ status: 'used' })
    .eq('id', storyId)
    .eq('user_id', userId)
  if (error) console.error('Failed to update story status to used:', error)
}

function generationResult(
  params: GeneratePostParams,
  plan: GenerationPlan,
  voice: GenerationVoice,
  entitlement: GenerationEntitlement,
  claimedCount: number,
  accepted: AcceptedJack,
  savedPost: { id: string } | null
): GeneratePostResult {
  const gate = accepted.gate
  const score = gate.result
  return {
    content: accepted.jack,
    platform: params.platform,
    contentId: savedPost?.id,
    format: plan.format.id,
    controls: plan.controls,
    usedVoice: voice.usedVoice,
    canUseVoice: entitlement.canUseVoice,
    voiceStatus: voice.voiceStatus,
    slop: {
      score: score.score,
      density: Math.round(score.density * 100) / 100,
      summary: describeSlop(score),
      repaired: gate.repaired,
      scrubbed: gate.scrubbed,
      stillDirty: gate.stillDirty,
    },
    usage: buildUsagePayload({
      used: claimedCount,
      dailyLimit: entitlement.dailyLimit,
      tier: entitlement.tier,
    }),
  }
}

/**
 * Core generation orchestration.
 *
 * Reads subscription, usage, story data and voice from Supabase; resolves the
 * platform format and output dials; builds the prompt, calls the AI, enforces
 * style rules, checks grounding, persists the result, and returns everything
 * the caller needs to respond.
 *
 * Throws on provider outage (the caller should catch with `describeAiError`)
 * and on unexpected DB errors. Daily-limit violations return a structured
 * error with status 429 semantics.
 */
export async function generatePost(
  supabase: SupabaseClient,
  userId: string,
  params: GeneratePostParams,
  deps: GenerateDeps = {}
): Promise<GeneratePostResult> {
  const story = await resolveStoryInput(supabase, userId, params)
  const entitlement = await loadGenerationEntitlement(supabase, userId)
  const claimedCount = await claimDailyGeneration(
    supabase,
    userId,
    entitlement.dailyLimit,
    deps.claimGeneration
  )
  const voice = await resolveGenerationVoice(
    supabase,
    userId,
    entitlement.canUseVoice,
    params.voiceOverrides
  )
  const editExamples = await loadEditExamples(supabase, userId, params.platform)
  const plan = buildGenerationPlan(story, params, voice, editExamples)
  const accepted = await completeAcceptedJack(
    story,
    plan,
    userId,
    deps.completePrompt ?? completePrompt,
    deps.releaseGeneration ?? releaseGenerationViaServiceRole
  )
  reportGrounding(userId, accepted)
  const savedPost = await persistPost(supabase, userId, story.id, params, plan, voice, accepted)
  await markStoryUsed(supabase, userId, story.id, params.mode)
  return generationResult(params, plan, voice, entitlement, claimedCount, accepted, savedPost)
}

/**
 * Thrown when the daily allowance could not be claimed for a reason that is not
 * "you have used it up" — the RPC itself failed. Distinct from
 * GenerationLimitError because the user is not over their limit and retrying is
 * reasonable, and because a claim that errors must never fall through into a
 * free generation.
 */
export class GenerationClaimError extends Error {
  constructor() {
    super('Could not start the generation. Please try again.')
    this.name = 'GenerationClaimError'
  }
}

/** A save-mode Jack is incomplete until its durable Post exists. */
export class GenerationPersistenceError extends Error {
  constructor() {
    super('The Jack was created but its Post could not be saved. Please try again.')
    this.name = 'GenerationPersistenceError'
  }
}

/**
 * Thrown when the request is malformed or refers to a story that does not
 * exist. The HTTP caller maps this to 4xx.
 */
export class GenerationInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GenerationInputError'
  }
}

/**
 * Thrown when the model declined to write the post twice, including once with
 * the hardened framing that exists for exactly this case.
 *
 * Separate from {@link GenerationInputError} because nothing about the request
 * was malformed: the story is usually real and simply thin. The caller maps it
 * to 422, so the user is told the story could not be worked with rather than
 * being shown the model's refusal as if it were their post.
 */
export class GenerationRefusedError extends Error {
  constructor() {
    super('The writing model would not draft a post from this story. Try another story.')
    this.name = 'GenerationRefusedError'
  }
}

/**
 * Thrown when the user has hit their daily generation cap. Carries the limit
 * and current usage so the caller can report them.
 */
export class GenerationLimitError extends Error {
  readonly limit: number
  readonly used: number

  constructor(limit: number, used: number) {
    super(`Daily Jack limit reached (${limit})`)
    this.name = 'GenerationLimitError'
    this.limit = limit
    this.used = used
  }
}
