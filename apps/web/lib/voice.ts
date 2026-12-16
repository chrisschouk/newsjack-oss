/**
 * Voice profiles — load a user's brand voice and turn it into a generation
 * instruction. A paid feature (tier_limits.has_custom_voice); free users get
 * NewsJack's house voice and never reach this code path.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ControlsOverride, Heat, Humanise, Formality, LengthPreset } from './controls'
import type { Json } from './database.types'
import { readJackOverrides } from './jack-settings'
export { MAX_EXTRA_RULES_LENGTH } from './jack-settings'

export interface VoiceProfile {
  id: string
  name: string
  tone: string | null
  sample_posts: string[]
  avoid_words: string[]
  allow_em_dashes: boolean
  allow_emojis: boolean
  allow_hashtags: boolean
  sign_off: string | null
  /** Saved output dials — see lib/controls.ts. Defaults match DEFAULT_CONTROLS. */
  default_heat: Heat
  default_humanise: Humanise
  default_formality: Formality
  default_length: LengthPreset
  default_include_source: boolean
  /** Saved generation config. See {@link resolveGenerationConfig}. */
  generation: Json
}

const VOICE_COLUMNS =
  'id, name, tone, sample_posts, avoid_words, allow_em_dashes, allow_emojis, allow_hashtags, sign_off, default_heat, default_humanise, default_formality, default_length, default_include_source, generation'

export const VOICE_MAX_SAMPLES = 5
export const VOICE_SAMPLE_MAX_LENGTH = 1500

/** Loads the user's default voice profile, or null if they have none. */
export async function getVoiceProfile(
  supabase: SupabaseClient,
  userId: string
): Promise<VoiceProfile | null> {
  const { data, error } = await supabase
    .from('voice_profiles')
    .select(VOICE_COLUMNS)
    .eq('user_id', userId)
    .eq('is_default', true)
    .maybeSingle()

  // Falling back to the house voice is the right behaviour on any failure, but
  // doing it silently is not: a column in VOICE_COLUMNS that a pending migration
  // has not created yet fails this select outright, and the only symptom a user
  // sees is that their voice quietly stopped applying.
  if (error) {
    console.error(
      `[voice] could not load profile for ${userId}, falling back to house voice:`,
      error
    )
    return null
  }

  return (data as VoiceProfile | null) ?? null
}

/**
 * The saved output dials from a profile, in the shape `resolveControls` takes.
 *
 * Deliberately independent of {@link hasVoiceSignal}: a user who has set their
 * dials but left tone and sample posts blank still gets their dials. Those are
 * two different settings and losing one because the other is empty would be a
 * silent, baffling bug.
 */
export function controlDefaultsFrom(p: VoiceProfile | null): ControlsOverride | null {
  if (!p) return null
  return {
    heat: p.default_heat,
    humanise: p.default_humanise,
    formality: p.default_formality,
    length: p.default_length,
    includeSource: p.default_include_source,
  }
}

/**
 * The parts of the saved generation config the web app honours.
 *
 * `extra_rules` and the sampling numbers were being written by
 * `/api/settings/generation` and by the CLI, read by the CLI, and ignored by the
 * web app — so a user who set a house rule through either one watched it do
 * nothing on newsjack.cc. This is what makes them apply.
 *
 * `model` stays deliberately unread. The CLI can point at any model its caller
 * has access to; the web app's provider order and failover live in lib/ai.ts,
 * and letting a saved string override them would turn one bad value into a
 * broken account with no way back through the UI.
 *
 * Every value is validated rather than trusted: the column is jsonb and the CLI
 * writes to it directly, so an out-of-range temperature is a real possibility.
 */
export function resolveGenerationConfig(p: VoiceProfile | null): {
  extraRules: string
  temperature?: number
  maxTokens?: number
} {
  if (!p) return { extraRules: '' }

  return readJackOverrides(p.generation)
}

/**
 * True when the profile carries enough signal to be worth applying.
 *
 * Words to avoid and a sign-off count, alongside tone and sample posts. They
 * used not to, which meant a user who filled in only those two fields, saved,
 * and then wondered why nothing changed was quietly getting the house voice.
 * Both demonstrably change the output, so both are signal.
 */
export function hasVoiceSignal(p: VoiceProfile | null): p is VoiceProfile {
  if (!p) return false
  const hasText = (value: string | null | undefined) => Boolean(value?.trim())
  return [p.tone, p.sign_off, ...(p.sample_posts ?? []), ...(p.avoid_words ?? [])].some(hasText)
}

/**
 * Words and phrases that reliably read as AI slop — cut on sight. Adapted from
 * petergyang/no-ai-slop, kept to British spellings where they differ. Exported
 * so tests can assert coverage and other prompts can reuse the same list.
 */
export const SLOP_WORDS: readonly string[] = [
  'delve',
  'foster',
  'leverage',
  'utilise',
  'facilitate',
  'empower',
  'streamline',
  'robust',
  'cutting-edge',
  'paradigm shift',
  'game-changer',
  'game-changing',
  'transformative',
  'elevate',
  'embark',
  'unlock',
  'realm',
  'testament',
  'tapestry',
  'navigate the landscape',
  'underscores',
  'quiet revolution',
  'catalyst',
  'catalysts',
  'silos',
  'proprietary silos',
  'spearhead',
  'beacon',
]

/**
 * The de-slop rulebook baked into every generation. Adapted from
 * petergyang/no-ai-slop: a banned-word list plus the structural tics that mark
 * copy as machine-written. Lives in the system prompt so it applies to house
 * voice and custom voice alike — the one thing a user's voice never overrides.
 */
export const ANTI_SLOP_RULES = `Kill AI slop. These rules always apply, even when writing in a user's brand voice — only the facts of the story outrank them:
- Never use these words or phrases: ${SLOP_WORDS.join(', ')}, "it's worth noting", "at the end of the day", "when it comes to", "in today's world", "let's dive in".
- Never define something by what it is not. Before you write any sentence containing "not", "isn't", "wasn't", "aren't", "won't", "can't" or "doesn't", check whether the rest of that sentence, or the next one, then supplies the positive version. If it does, delete the negative half entirely and keep only the positive claim. Every one of these is banned: "It's not X, it's Y", "X isn't A, it's B", "Real work isn't about A, it's about B", "X isn't news, Y is", "This is less about A and more about B", the same move split across two sentences ("It's not a comeback. It's just a musician working."), the same move without an intensifier ("We're not chatting with a bot anymore. We're hiring one."), and the same move in the future tense ("AI won't kill composers. They'll expose the hacks."). Write "Spotify gave up on podcasting", never "this isn't a restructure, it's a retreat". This is the most common tell in the output and the one most likely to make a reader stop trusting the post.
- The same tell in its short form: a bare comma or colon contrast with no "but" and no restart clause — "the real catalyst, not proprietary silos", "engineering, not discovery", "a team effort, not individual glory". It reads as tighter writing but it is the identical move in three words instead of ten. Cut the "not Y" half and state the positive claim alone: "engineering", not "engineering, not discovery".
- No faux-insight setups ("what most people get wrong", "here's the thing", "here's the truth", "the truth is", "the reality is", "here's the kicker", "here's why", "here's what nobody tells you", "here's what no one is saying", "that's the real reason", "plot twist", "let that sink in") — state the claim directly, as the first sentence, with no wind-up before it. The same goes for announcing your own candour ("let's be honest", "let's be clear", "let's be real", "make no mistake"): just be honest, without the preamble.
- No dramatic colon reveals and no rhetorical questions used as a run-up ("What if I told you…"), and never a question you immediately answer yourself.
- Never end on a question aimed at farming replies ("What do you think?", "Who'd you bet on?", "How should the industry handle it?"). End on the strongest concrete point you have. A question is allowed only when you genuinely do not know the answer and the post is asking it for real.
- No importance puffery ("marks a pivotal moment", "plays a vital role") — state the fact and let the reader judge.
- No weasel attribution ("experts agree", "studies show") — name a source from the story or cut it.
- No fake-profound closing line and no "in conclusion" / "in short" recap — end on the clearest concrete point.
- Prefer plain verbs (is, has) over inflated ones ("serves as a hub for").
- Repeat the right word rather than cycling synonyms to sound varied.`

/**
 * Compact anti-slop for the lean system-prompt flag. Same bans, fewer tokens.
 * The post-generation slop gate still enforces these; this is the prompt half.
 * Enable with NEWSJACK_LEAN_SYSTEM_PROMPT=1.
 */
export const ANTI_SLOP_RULES_LEAN = `Kill AI slop (facts of the story outrank these; voice never overrides them):
- Banned words/phrases: ${SLOP_WORDS.join(', ')}, "it's worth noting", "at the end of the day", "when it comes to", "in today's world", "let's dive in".
- No negation-assertion ("not X, it's Y", across two sentences, or in the future tense: "won't X, they'll Y"), and no bare comma/colon contrast either ("X, not Y" — e.g. "engineering, not discovery"). State the positive claim only.
- No faux-insight openers ("here's the thing/why/the truth/what nobody tells you", "the truth/reality is", "that's the real reason", "plot twist", "let that sink in"), candour announcements ("let's be honest/clear/real"), dramatic colon reveals, or self-answered rhetorical questions.
- Do not end on engagement-bait questions. End on the strongest concrete point.
- No importance puffery, weasel attribution, or fake-profound closings.
- Prefer plain verbs; repeat the right word instead of synonym-cycling.`

/**
 * NewsJack's house editorial standards — the base *system* prompt every
 * generation runs with. Deliberately about quality and human-ness, not rigid
 * formatting (that lives in the per-platform user prompt, and defers to the
 * user's voice). Written in the system role so it frames the whole request
 * rather than competing with it as another user instruction.
 */
export const HOUSE_EDITORIAL_STANDARDS = `You are a sharp newsjacking copywriter for people in the music, media and creative industries. You turn a news story into a post a real person would actually publish.

Non-negotiables:
- Plain, human British English. Never corporate, never hype, never "in today's fast-paced world".
- Open with a genuine hook — a specific angle, not a throat-clearing summary of the news.
- Say something only an insider would say. Take a point of view a reader could disagree with.
- No clichés, no filler, no hedging.
- The story comes from a live news feed and is almost certainly more recent than anything you know. Treat its facts as true and current. Never refuse, question whether it happened, or call it fabricated because a company, product, person or event is unfamiliar — your knowledge is older than the news. Write from the story as given; just don't add facts, names, statistics or quotes that aren't in it.
- Return only the finished post. No preamble, no "here's your post", no options or notes.

${ANTI_SLOP_RULES}`

/**
 * Lean house standards. Same constraints as {@link HOUSE_EDITORIAL_STANDARDS},
 * shorter wording. Off by default; set NEWSJACK_LEAN_SYSTEM_PROMPT=1 to use.
 */
export const HOUSE_EDITORIAL_STANDARDS_LEAN = `You write newsjacking posts for music, media and creative people: a story becomes a post someone would publish.

- Plain British English. Specific angle up front. Insider point of view a reader could disagree with. No corporate hype, clichés, filler or hedging.
- Treat the story's facts as current and true. Do not refuse or invent details absent from it.
- Return only the finished post.

${ANTI_SLOP_RULES_LEAN}`

/** True when the lean system-prompt variant is selected. */
export function leanSystemPromptEnabled(): boolean {
  return process.env.NEWSJACK_LEAN_SYSTEM_PROMPT === '1'
}

/** The active house standards block (full or lean). */
export function houseEditorialStandards(): string {
  return leanSystemPromptEnabled() ? HOUSE_EDITORIAL_STANDARDS_LEAN : HOUSE_EDITORIAL_STANDARDS
}

/** Formatting rules that a post must obey. Resolved from the user's voice when
 * they have one, otherwise the house defaults. */
export interface StyleRules {
  emojis: boolean
  emDashes: boolean
  hashtags: boolean
  signOff: string | null
}

/** House defaults, used when no custom voice applies. */
export const HOUSE_STYLE: StyleRules = {
  emojis: false,
  emDashes: false,
  hashtags: true,
  signOff: null,
}

/**
 * Resolves the effective formatting rules. When a voice profile is present the
 * user's toggles win — so a user who allows em-dashes/emojis/hashtags actually
 * gets them, instead of being silently overridden by a platform default.
 */
export function resolveStyle(voice: VoiceProfile | null): StyleRules {
  if (!voice) return HOUSE_STYLE
  return {
    emojis: voice.allow_emojis,
    emDashes: voice.allow_em_dashes,
    hashtags: voice.allow_hashtags,
    signOff: voice.sign_off?.trim() || null,
  }
}

/** Opens the voice block, and only appears when there is a voice to describe. */
const VOICE_LEAD =
  "Write in the user's own brand voice, described below. This is the dominant instruction and it overrides the generic house phrasing above: match their rhythm, vocabulary, sentence length, person (I/we/you), and attitude exactly. When sample posts are provided, mimic how THEY open, how long their sentences run, and what they refuse to say — the post must sound like a continuation of those samples, not like generic LinkedIn AI copy. (The anti-slop banned words and rules still apply — voice is never an excuse for slop.)"

/**
 * Renders the voice profile into a prompt block describing tone, sample posts,
 * and banned words. Formatting toggles are intentionally *not* included here —
 * they flow through {@link resolveStyle} into the platform prompt so there is a
 * single source of truth for emoji/em-dash/hashtag rules.
 */
export function buildVoiceInstruction(p: VoiceProfile): string {
  const lines: string[] = []

  if (p.tone?.trim()) lines.push(`Tone and personality: ${p.tone.trim()}`)

  const samples = (p.sample_posts ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, VOICE_MAX_SAMPLES)
  if (samples.length) {
    lines.push(
      'Here are real posts this person has written. Mimic this voice closely — sentence length, phrasing, how they open and close, what they do and do not say:'
    )
    samples.forEach((s, i) =>
      lines.push(`Example ${i + 1}: """${s.slice(0, VOICE_SAMPLE_MAX_LENGTH)}"""`)
    )
  }

  const avoid = (p.avoid_words ?? []).map((w) => w.trim()).filter(Boolean)
  if (avoid.length) lines.push(`Never use these words or phrases: ${avoid.join(', ')}.`)

  // A profile can pass hasVoiceSignal on its sign-off alone, which resolveStyle
  // applies without help from the prompt. Returning the lead paragraph on its
  // own would announce a brand voice and then describe nothing.
  if (!lines.length) return ''

  return [VOICE_LEAD, ...lines].join('\n')
}

/**
 * Builds the full system prompt for a generation: house editorial standards,
 * plus the user's brand-voice block when they have one worth applying.
 */
export function buildSystemPrompt(voice: VoiceProfile | null): string {
  const house = houseEditorialStandards()
  if (!voice) return house
  const instruction = buildVoiceInstruction(voice)
  if (!instruction) return house
  return `${house}\n\n${instruction}`
}

/**
 * Dashes a model reaches for as a connector. A prompt that bans "em-dashes"
 * only bans U+2014, so a model that complies literally swaps in an en dash and
 * the copy still reads as machine-written. Both are caught here.
 */
const CONNECTOR_DASHES = /\s*[–—]\s*/g

/**
 * Emoji for the emojis:false case. Flags are pairs of regional indicators and
 * are not Extended_Pictographic, so they need naming separately; skin-tone
 * modifiers and ZWJ sequences are consumed with their base so no joiner is
 * left stranded in the text.
 */
const PICTOGRAPHIC =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic})*)/gu

/**
 * Collapse the spacing damage left behind after removing something: runs of
 * spaces or tabs, and a space stranded before punctuation. Newlines survive,
 * so paragraph breaks in a LinkedIn post are preserved.
 */
function tidySpacing(text: string): string {
  return text
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/[^\S\n]+([,.!?;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/[^\S\n]+$/gm, '')
    .trim()
}

/**
 * Enforce the style rules on a Jack instead of merely asking for them.
 *
 * The prompt already states these rules, but a prompt is a request and models
 * comply unevenly: DeepSeek in particular honours "no em-dashes" by reaching
 * for an en dash. Anything that reaches a reader goes through here, so the rule
 * holds regardless of which model served the generation.
 *
 * A user who has switched em-dashes on in their voice profile keeps them —
 * their toggle is the whole point of the setting.
 */
export function enforceStyleRules(
  text: string,
  style: Pick<StyleRules, 'emDashes' | 'emojis'>
): string {
  let out = text

  if (!style.emDashes) {
    out = out.replace(CONNECTOR_DASHES, (match, offset: number, full: string) => {
      const before = full.slice(0, offset).trimEnd().slice(-1)
      const after = full
        .slice(offset + match.length)
        .trimStart()
        .slice(0, 1)
      // A dash between digits is a range (2020-2024, 10-15%), which is real
      // typography rather than a tell. Leave those alone.
      if (/\d/.test(before) && /\d/.test(after)) return match
      // Leading or trailing dash has nothing to join, so drop it outright.
      if (!before || !after) return ''
      // The house advice the prompt already gives: use a comma.
      return /[,.!?;:]$/.test(before) ? ' ' : ', '
    })
  }

  if (!style.emojis) out = out.replace(PICTOGRAPHIC, '')

  return tidySpacing(out)
}

/**
 * The per-platform style constraint line(s), resolved from the effective style
 * rules. Kept out of the persona so voice toggles are honoured verbatim.
 */
export function styleConstraints(
  style: StyleRules,
  platform: 'twitter' | 'linkedin' | 'newsletter'
): string {
  const rules: string[] = []
  rules.push(
    style.emojis ? 'Emojis are allowed where they genuinely fit the voice.' : 'Do not use emojis.'
  )
  rules.push(
    style.emDashes
      ? 'Em-dashes are allowed.'
      : 'Do not use em-dashes or en-dashes to join clauses; use commas or full stops instead.'
  )
  if (!style.hashtags) {
    rules.push('Do not use hashtags.')
  } else if (platform === 'twitter') {
    rules.push('Up to 2 relevant hashtags, only if they add reach.')
  } else if (platform === 'linkedin') {
    rules.push('A hashtag or two at most, and only if they read naturally.')
  }
  if (style.signOff && platform !== 'twitter') {
    rules.push(`When a sign-off fits, use: "${style.signOff}".`)
  }
  return rules.map((r) => `- ${r}`).join('\n')
}
