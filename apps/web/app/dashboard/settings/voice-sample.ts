/**
 * The pure half of the live voice sample.
 *
 * Voice was a form you filled in and then found out about a day later, on the
 * next generation. The sample panel closes that: it drafts a post from the
 * values currently in the form, through the same prompt builders a real
 * generation uses, so what the user sees is what their next jack will read
 * like.
 *
 * Everything here is a plain function of its inputs. The model call, the auth
 * and the tier gate live in `voice-actions.ts`; this module is what the tests
 * can run.
 */

import { VOICE_MAX_SAMPLES, type VoiceProfile } from '@/lib/voice'
import { resolveControls, type ControlsOverride } from '@/lib/controls'

/**
 * The voice form exactly as the editor holds it: raw strings, not the split
 * arrays that reach the database. Sharing this shape is what lets the client
 * decide "nothing that changes the output has changed" with the same rules the
 * server would apply.
 */
export interface VoiceSampleInput {
  tone: string
  /** The textarea contents. Posts are separated by a blank line. */
  samples: string
  /** Comma or newline separated. */
  avoid: string
  allowEmDashes: boolean
  allowEmojis: boolean
  allowHashtags: boolean
  signOff: string
  controls: ControlsOverride
}

/** A story the sample is drafted from. Satisfies StoryData and AttributionSource. */
export interface SampleStory {
  title: string
  summary: string
  source_name: string
  /**
   * Always null. A credit line is built from this record verbatim, so a made-up
   * story must never carry a link that looks like a real article.
   */
  url: null
}

const SAMPLE_SOURCE = 'Sample feed'

/**
 * One invented story per industry, so a tech user is not shown a post about
 * streaming royalties. Invented on purpose and labelled as such wherever it is
 * rendered: the panel is demonstrating the voice, not reporting the news.
 */
export const SAMPLE_STORIES: Readonly<Record<string, SampleStory>> = {
  music: {
    title: 'Streaming platform drops per-stream payouts for tracks under 1,000 plays',
    summary:
      'A major streaming service will stop paying royalties on recordings that fall below a thousand annual plays, redistributing the money to tracks above the threshold. Independent labels say the change hits catalogue and debut releases hardest.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
  tech: {
    title: 'Seed-stage developer tool ships an agent API and cuts its free tier the same week',
    summary:
      'A developer tools company opened an agent-facing API to every account, then reduced its free tier from unlimited projects to three. Early users are asking whether the API is the product or the reason the free tier had to move.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
  marketing: {
    title: 'Search engine puts AI answers above organic results for commercial queries',
    summary:
      'Generated answers now sit above the first organic link on buying-intent searches. Small publishers report click-through falling by a third on pages that had held position one for years.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
  'live-touring': {
    title: 'Grassroots venue levy on arena tickets confirmed for next touring season',
    summary:
      'A voluntary pound-per-ticket levy on arena shows becomes standard from next season, with the money going to a fund for venues under 500 capacity. Promoters disagree on who actually pays it.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
  'sync-licensing': {
    title: 'Advertiser signs a catalogue-wide sync deal that pays a flat annual fee',
    summary:
      'A brand has licensed an entire independent catalogue for a fixed yearly sum rather than paying per placement. Publishers are split on whether this is guaranteed income or the end of the negotiated fee.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
  'radio-podcast': {
    title: 'National station moves its new-music show to an AI-assisted playlisting system',
    summary:
      'A broadcaster will use an automated system to shortlist tracks for its new-music slot, with a producer making the final call. Pluggers say submissions now have to survive a filter nobody can see.',
    source_name: SAMPLE_SOURCE,
    url: null,
  },
}

/** The sample story for an industry slug, falling back to the music one. */
export function sampleStoryFor(slug: string | null | undefined): SampleStory {
  return (slug && SAMPLE_STORIES[slug]) || SAMPLE_STORIES.music
}

/** Splits the posts textarea the way the editor's save path does. */
export function splitSamplePosts(raw: string): string[] {
  return raw
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Splits the avoid-words field on commas and newlines. */
export function splitAvoidWords(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * The unsaved form as a voice profile.
 *
 * Built so the sample runs through `buildSystemPrompt`, `resolveStyle` and
 * `hasVoiceSignal` unchanged. The caps match `saveMyVoiceProfile`, so the
 * sample cannot be shaped by a sixth post or a fifty-first banned word that
 * saving would have thrown away.
 */
export function profileFromForm(input: VoiceSampleInput): VoiceProfile {
  const controls = resolveControls(null, input.controls)
  return {
    id: 'unsaved-preview',
    name: 'My voice',
    tone: input.tone.trim() || null,
    sample_posts: splitSamplePosts(input.samples).slice(0, VOICE_MAX_SAMPLES),
    avoid_words: splitAvoidWords(input.avoid).slice(0, 50),
    allow_em_dashes: input.allowEmDashes,
    allow_emojis: input.allowEmojis,
    allow_hashtags: input.allowHashtags,
    sign_off: input.signOff.trim() || null,
    default_heat: controls.heat,
    default_humanise: controls.humanise,
    default_formality: controls.formality,
    default_length: controls.length,
    default_include_source: controls.includeSource,
    // Saved house rules and sampling settings are deliberately not applied to a
    // preview: they are written by the CLI and by /api/settings/generation, and
    // reading them here would make the panel depend on state this form cannot
    // show or change.
    generation: null,
  }
}

/**
 * A stable string for everything about the form that changes the output.
 *
 * The panel regenerates when this changes and not otherwise, so typing in a
 * field, deleting it again and stopping does not spend a model call.
 */
export function voiceSignature(input: VoiceSampleInput): string {
  const p = profileFromForm(input)
  return JSON.stringify([
    p.tone,
    p.sample_posts,
    p.avoid_words,
    p.allow_em_dashes,
    p.allow_emojis,
    p.allow_hashtags,
    p.sign_off,
    p.default_heat,
    p.default_humanise,
    p.default_formality,
    p.default_length,
    p.default_include_source,
  ])
}

/**
 * How much form text the preview will accept, characters.
 *
 * Five posts at their 1,500 ceiling plus tone, banned words and a sign-off is
 * comfortably under this. Anything larger is not a voice profile.
 */
export const MAX_SAMPLE_INPUT_CHARS = 12000

/** True when the form carries more text than a voice profile plausibly holds. */
export function isOversizedInput(input: VoiceSampleInput): boolean {
  const total = input.tone.length + input.samples.length + input.avoid.length + input.signOff.length
  return total > MAX_SAMPLE_INPUT_CHARS
}
