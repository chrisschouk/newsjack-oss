'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import {
  getVoiceProfile,
  controlDefaultsFrom,
  hasVoiceSignal,
  buildSystemPrompt,
  resolveStyle,
  enforceStyleRules,
  VOICE_MAX_SAMPLES,
  type VoiceProfile,
} from '@/lib/voice'
import {
  resolveControls,
  temperatureFor,
  maxTokensFor,
  type ControlsOverride,
  type OutputControls,
} from '@/lib/controls'
import { completePrompt, describeAiError } from '@/lib/ai'
import { buildPrompt } from '@/app/api/generate/helpers'
import { stripTrailingEngagementBait } from '@/lib/slop-repair'
import { scrubSlop } from '@/lib/slop-scrub'
import { enforceSlopGate } from '@/lib/slop-gate'
import { describeSlop } from '@/lib/slop-score'
import { substanceJudge } from '@/lib/substance-check'
import { isPublishablePost } from '@/lib/llm'
import { appendAttribution } from '@/lib/attribution'
import {
  profileFromForm,
  sampleStoryFor,
  isOversizedInput,
  type SampleStory,
  type VoiceSampleInput,
} from './voice-sample'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface VoiceFormInput {
  tone: string
  sample_posts: string[]
  avoid_words: string[]
  allow_em_dashes: boolean
  allow_emojis: boolean
  allow_hashtags: boolean
  sign_off: string
  controls: ControlsOverride
}

function voiceProfileRow(userId: string, input: VoiceFormInput) {
  const controls = resolveControls(null, input.controls)
  const clean = (values: string[], limit: number) =>
    (values || [])
      .map((value) => value.trim())
      .filter(Boolean)
      .slice(0, limit)

  return {
    user_id: userId,
    name: 'My voice',
    tone: input.tone?.trim() || null,
    sample_posts: clean(input.sample_posts, VOICE_MAX_SAMPLES),
    avoid_words: clean(input.avoid_words, 50),
    allow_em_dashes: !!input.allow_em_dashes,
    allow_emojis: !!input.allow_emojis,
    allow_hashtags: !!input.allow_hashtags,
    sign_off: input.sign_off?.trim() || null,
    default_heat: controls.heat,
    default_humanise: controls.humanise,
    default_formality: controls.formality,
    default_length: controls.length,
    default_include_source: controls.includeSource,
    is_default: true,
    updated_at: new Date().toISOString(),
  }
}

async function tierAllowsVoice(
  supabase: SupabaseClient,
  userId: string
): Promise<{ canEdit: boolean; tier: string }> {
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .single()
  const tier = sub?.tier || 'free'
  const { data: tl } = await supabase
    .from('tier_limits')
    .select('has_custom_voice')
    .eq('tier', tier)
    .single()
  return { canEdit: !!tl?.has_custom_voice, tier }
}

export async function getMyVoiceProfile(): Promise<{
  profile: VoiceProfile | null
  canEdit: boolean
  tier: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { profile: null, canEdit: false, tier: 'free' }
  const { canEdit, tier } = await tierAllowsVoice(supabase, user.id)
  const profile = await getVoiceProfile(supabase, user.id)
  return { profile, canEdit, tier }
}

/**
 * The user's saved output dials, for seeding the generate page's picker.
 *
 * Independent of the custom-voice tier gate: the dials are free, and only
 * *saving* them to a profile is a paid convenience. A user with no profile gets
 * null and falls back to the house defaults.
 */
export async function getMyOutputDefaults(): Promise<{
  defaults: ControlsOverride | null
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { defaults: null }
  const profile = await getVoiceProfile(supabase, user.id)
  return { defaults: controlDefaultsFrom(profile) }
}

export async function saveMyVoiceProfile(
  input: VoiceFormInput
): Promise<{ success?: true; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { canEdit } = await tierAllowsVoice(supabase, user.id)
  if (!canEdit) {
    return { error: 'Custom voice is a paid feature. Upgrade to train your voice.' }
  }

  // Clamp server-side because a stale client can send values no longer offered.
  const row = voiceProfileRow(user.id, input)

  const existing = await getVoiceProfile(supabase, user.id)
  const { error } = existing
    ? await supabase.from('voice_profiles').update(row).eq('id', existing.id)
    : await supabase.from('voice_profiles').insert(row)

  if (error) {
    console.error('[voice] save failed:', error)
    return { error: 'Could not save your voice profile. Try again.' }
  }

  revalidatePath('/dashboard/settings/voice')
  return { success: true }
}

/** LinkedIn, because it is the only place NewsJack can actually publish. */
const SAMPLE_PLATFORM = 'linkedin' as const

/** Matches the generator's LinkedIn ceiling, so the gate judges like it does. */
const SAMPLE_MAX_CHARS = 3000

/** The shortest gap between two samples for one account. */
const SAMPLE_COOLDOWN_MS = 3000

/**
 * When each account last drew a sample.
 *
 * Best effort by design: module state lives for the life of one serverless
 * instance, so this stops a client stuck in a loop rather than enforcing a
 * quota. The real limit on this surface is the tier gate above it, and a
 * sample writes nothing and spends no part of the daily generation allowance.
 */
const lastSampleAt = new Map<string, number>()

function onCooldown(userId: string, now: number): boolean {
  const previous = lastSampleAt.get(userId)
  if (previous !== undefined && now - previous < SAMPLE_COOLDOWN_MS) return true
  if (lastSampleAt.size > 500) lastSampleAt.clear()
  lastSampleAt.set(userId, now)
  return false
}

/** The first industry the user follows, so the sample story is from their beat. */
async function firstIndustrySlug(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('user_industries')
    .select('industry_slug')
    .eq('user_id', userId)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()
  return data?.industry_slug ?? null
}

/**
 * Drafts the sample through the generation path rather than a prompt of its
 * own: the same system prompt, the same style rules, the same anti-slop gate
 * and the same attribution step. A preview built on a second prompt would
 * eventually disagree with the thing it is previewing.
 */
async function draftSample(
  profile: VoiceProfile,
  story: SampleStory,
  controls: OutputControls
): Promise<{ text: string; slop: { score: number; summary: string } } | null> {
  const style = resolveStyle(profile)
  const scrubOptions = {
    avoidWords: profile.avoid_words ?? [],
    hashtags: style.hashtags,
  }
  const polish = (text: string) =>
    scrubSlop(stripTrailingEngagementBait(enforceStyleRules(text, style)), scrubOptions)
  const callOptions = {
    system: buildSystemPrompt(profile),
    maxTokens: maxTokensFor(controls),
    temperature: temperatureFor(controls),
  }

  const completion = await completePrompt({
    ...callOptions,
    prompt: buildPrompt(story, SAMPLE_PLATFORM, style, undefined, controls),
  })

  const gate = await enforceSlopGate({
    draft: polish(completion.text),
    polish,
    maxChars: SAMPLE_MAX_CHARS,
    logLabel: 'voice-sample',
    scrub: scrubOptions,
    scoreOptions: { avoidWords: scrubOptions.avoidWords },
    call: (prompt) => completePrompt({ ...callOptions, prompt }),
    substance: substanceJudge(completePrompt),
  })

  if (!isPublishablePost(gate.text, SAMPLE_MAX_CHARS)) return null

  return {
    text: controls.includeSource ? appendAttribution(gate.text, story) : gate.text,
    slop: { score: gate.result.score, summary: describeSlop(gate.result) },
  }
}

export interface VoiceSampleResult {
  sample?: string
  /** The invented story the sample was drafted from, for labelling the panel. */
  story?: { title: string; source: string }
  slop?: { score: number; summary: string }
  error?: string
}

/**
 * Drafts one post in the voice currently typed into the form.
 *
 * Deliberately reads nothing from the database except the tier and the user's
 * first industry: the whole point is to show the effect of edits that have not
 * been saved. It writes nothing, increments no counter, and does not touch the
 * daily generation allowance, so trying a tone is free in the way hand editing
 * is free.
 */
export async function previewVoiceSample(input: VoiceSampleInput): Promise<VoiceSampleResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { canEdit } = await tierAllowsVoice(supabase, user.id)
  if (!canEdit) {
    return { error: 'Custom voice is a paid feature. Upgrade to train your voice.' }
  }

  if (isOversizedInput(input)) {
    return { error: 'That is more text than a voice profile holds. Trim it and try again.' }
  }

  const profile = profileFromForm(input)
  if (!hasVoiceSignal(profile)) {
    return { error: 'Add a tone or one real post first. Without one, this is the house voice.' }
  }

  if (onCooldown(user.id, Date.now())) {
    return { error: 'One sample at a time. Give it a couple of seconds.' }
  }

  const story = sampleStoryFor(await firstIndustrySlug(supabase, user.id))

  try {
    const drafted = await draftSample(profile, story, resolveControls(null, input.controls))
    if (!drafted) {
      return { error: 'The writing model would not draft from the sample story. Try again.' }
    }
    return {
      sample: drafted.text,
      story: { title: story.title, source: story.source_name },
      slop: drafted.slop,
    }
  } catch (err) {
    const info = describeAiError(err)
    console.error(`[voice-sample] ${info.reason}: ${info.logDetail}`)
    return { error: info.clientMessage }
  }
}
