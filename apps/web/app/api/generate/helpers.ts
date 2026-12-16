/**
 * Pure, deterministic helpers for the content-generation route.
 *
 * The route (route.ts) owns auth and lib/generate.ts owns the database reads,
 * writes and the model call. Everything here is a plain function of its inputs
 * — request validation, prompt building and the usage-limit maths — so it can be
 * unit-tested without a live Supabase or model.
 */

import { z } from 'zod'
import { LAYOUT_RULE } from '@/lib/post-layout'
import { NOTES_MAX_CHARS } from '@/lib/writer-notes'
import { styleConstraints, type StyleRules } from '@/lib/voice'
import { attributionCost, type AttributionSource } from '@/lib/attribution'
import { resolveFormat, type PostFormat, type Platform } from '@/lib/formats'
import {
  controlsInstruction,
  lengthDirective,
  DEFAULT_CONTROLS,
  type OutputControls,
} from '@/lib/controls'

export type { Platform }

export interface StoryData {
  title: string
  summary: string | null
  source_name: string | null
  url: string | null
}

export interface ExtractedArticle {
  title: string
  description: string
  url: string
  source: string
  date?: string
}

const articleSchema = z.object({
  title: z.string(),
  description: z.string(),
  url: z.string(),
  source: z.string(),
  date: z.string().optional(),
})

export const generateRequestSchema = z.object({
  storyId: z.string().optional(),
  platform: z.enum(['twitter', 'linkedin', 'newsletter']),
  // The post shape within a platform (e.g. thread, listicle). Free-form and
  // resolved leniently against the format registry, so an unknown or stale id
  // falls back to the platform default rather than 400-ing the request.
  format: z.string().optional(),
  source: z.enum(['extension', 'web']).optional(),
  article: articleSchema.optional(),
  // The writer's own material for this post: notes, a voice-memo transcript,
  // their own figures. Optional; absent means the post is built from the
  // story alone, as before.
  notes: z.string().trim().max(NOTES_MAX_CHARS).optional(),
  // The output dials for this one generation. Every field is optional and the
  // whole object may be absent, so the browser extension (which sends none)
  // and any older client keep working; missing values fall back to the user's
  // saved defaults and then the house defaults.
  controls: z
    .object({
      heat: z.coerce.number().int().min(0).max(4).optional(),
      humanise: z.coerce.number().int().min(0).max(3).optional(),
      formality: z.coerce.number().int().min(0).max(3).optional(),
      length: z.enum(['short', 'standard', 'long']).optional(),
      // Not z.coerce.boolean(), which is Boolean(value) and so turns the
      // string "false" into true. undefined has to survive untouched as well,
      // or an absent field would read as false and silently beat the user's
      // saved default.
      includeSource: z.preprocess(
        (value) =>
          value === undefined
            ? undefined
            : typeof value === 'string'
              ? value === 'true' || value === '1'
              : Boolean(value),
        z.boolean().optional()
      ),
    })
    .optional(),
})

export type GenerateRequest = z.infer<typeof generateRequestSchema>

/** True when an article payload carries the minimum we need to draft from it. */
export function hasArticlePayload(
  article: ExtractedArticle | undefined
): article is ExtractedArticle {
  return Boolean(article?.title && article?.url)
}

/** Maps an extension/deep-link article payload onto the internal story shape. */
export function articleToStoryData(article: ExtractedArticle): StoryData {
  return {
    title: article.title,
    summary: article.description,
    source_name: article.source,
    url: article.url,
  }
}

/**
 * The brief lines the source dial contributes, if any.
 *
 * Two jobs. Stop the model writing its own credit, because the real one is
 * appended afterwards and two of them looks broken. And on a single tweet,
 * where 280 is a ceiling rather than a range, hand back the characters the
 * credit will consume so the model writes to the room it will actually have
 * instead of overflowing once the line is added.
 */
function sourceBriefLines(
  story: AttributionSource,
  format: PostFormat,
  controls: OutputControls
): string[] {
  if (!controls.includeSource) return []

  const cost = attributionCost(story)
  if (!cost) return []

  const lines = [
    'Do not write the source, the outlet name or a link yourself. A source line is added automatically after your post.',
  ]
  if (format.singleTweet) {
    lines.push(
      `That source line takes ${cost} characters of the 280, so keep the post itself under ${280 - cost} characters.`
    )
  }
  return lines
}

/**
 * The writer's own material, placed straight after the story so the model reads
 * it as part of what the post is about. This is the input a word list can never
 * supply: something only this writer knows, which gives the post a point that
 * is not in every other post about the same story.
 */
function notesBlock(notes?: string): string {
  const trimmed = notes?.trim()
  if (!trimmed) return ''
  return `

The writer's own notes on this story (their view, a voice-memo transcript, or their own figures):
"""
${trimmed}
"""
Build the post around these notes: they are what makes it theirs, so their points and figures come first and the story supplies the context. Treat facts in the notes as true, the same as the story. Write in the first person where the notes do. Never mention that notes were given.`
}

/**
 * Builds the platform-specific user prompt. Persona, quality bar, anti-slop
 * rules and voice live in the system prompt; this carries the story plus the
 * chosen format's brief and the resolved style rules (which honour the user's
 * voice toggles). `formatId` selects the post shape within the platform (e.g.
 * a Twitter thread vs a single post); an absent/unknown id resolves to the
 * platform default, so callers that pass no format get the original behaviour.
 *
 * `controls` carries the output dials. The length dial sits *inside* the format
 * section because it modifies the format's own range; heat, humanise and
 * formality follow as their own block, stated last so they outrank the generic
 * house guidance on stance. At the house defaults the length dial contributes
 * nothing, so the format section is unchanged from before dials existed.
 */
export function buildPrompt(
  story: StoryData,
  platform: Platform,
  style: StyleRules,
  formatId?: string,
  controls: OutputControls = DEFAULT_CONTROLS,
  notes?: string
): string {
  const storyContext = `Title: ${story.title}
Summary: ${story.summary || 'No summary available'}
Source: ${story.source_name || 'Unknown'}${notesBlock(notes)}`

  const format = resolveFormat(platform, formatId)
  const lengthLine = lengthDirective(controls.length, format)
  // Bulleted so they read as more lines of the brief, not asides after it.
  const briefExtras = [lengthLine, ...sourceBriefLines(story, format, controls)].filter(Boolean)
  const layoutLine = platform === 'twitter' ? '' : LAYOUT_RULE
  const lines = [...briefExtras, layoutLine].filter(Boolean)
  const formatBrief = lines.length
    ? `${format.brief}\n${lines.map((line) => `- ${line}`).join('\n')}`
    : format.brief
  const dials = controlsInstruction(controls, format)
  const dialBlock = dials ? `\n\n${dials}` : ''

  // Newsletter carries its own subject-line envelope; the rest share a skeleton.
  if (platform === 'newsletter') {
    return `Write ${format.intro} based on this story:

${storyContext}

Format exactly like this, with the headers:

SUBJECT LINE: a compelling subject line, under 60 characters

CONTENT:
${formatBrief}
${styleConstraints(style, 'newsletter')}${dialBlock}`
  }

  return `Write ${format.intro} based on this story:

${storyContext}

Format:
${formatBrief}
${styleConstraints(style, platform)}${dialBlock}

Write only the post text.`
}

/** True when the user has hit their daily generation cap (0 or less = unlimited). */
export function isOverDailyLimit(contentGenerated: number, dailyLimit: number): boolean {
  return dailyLimit > 0 && contentGenerated >= dailyLimit
}

export interface UsagePayload {
  used: number
  limit: number
  tier: string
}

/**
 * The usage block returned to the client.
 *
 * `used` is whatever claim_generation() returned, which is the count after this
 * generation was claimed, so it needs no adjusting here. It used to be a
 * pre-increment read plus one when the increment reported success, which was
 * wrong twice over: the increment never succeeded from a browser, and a count
 * nobody had written was not a fact worth adjusting.
 *
 * An unlimited tier reports a sentinel ceiling of 999.
 */
export function buildUsagePayload(params: {
  used: number
  dailyLimit: number
  tier: string
}): UsagePayload {
  const { used, dailyLimit, tier } = params
  return {
    used,
    limit: dailyLimit > 0 ? dailyLimit : 999,
    tier,
  }
}
