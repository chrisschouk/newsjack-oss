/**
 * Output dials — the "how should this be pitched" choice, sitting alongside the
 * platform and format choices. Five independent axes: how strong an opinion to
 * take (heat), how hard to push for human rhythm (humanise), how buttoned-up the
 * register is (formality), where in the format's own range to aim (length), and
 * whether to credit the article the post came from (includeSource).
 *
 * The source dial is the odd one out and deliberately so. The other four shape
 * what the model writes; this one decides whether `lib/attribution.ts` appends a
 * credit line afterwards, because a source line has to be exactly right and a
 * model asked to add one paraphrases the outlet or invents the link.
 *
 * Deliberately kept out of {@link StyleRules}. That type is the contract for
 * `enforceStyleRules()`, which physically rewrites generated text after the
 * fact; the dials have no post-processing counterpart and only ever shape the
 * prompt and the sampling temperature.
 *
 * Plain data and pure functions (no zod, no SDK types) so the client picker and
 * the server prompt builder read from one source of truth — the same convention
 * as `formats.ts`.
 */

import type { PostFormat } from './formats'

export type Heat = 0 | 1 | 2 | 3 | 4
export type Humanise = 0 | 1 | 2 | 3
export type Formality = 0 | 1 | 2 | 3
export type LengthPreset = 'short' | 'standard' | 'long'

export interface OutputControls {
  heat: Heat
  humanise: Humanise
  formality: Formality
  length: LengthPreset
  includeSource: boolean
}

/**
 * A partial set of dials — what a saved profile, a request body or a
 * localStorage entry carries. Deliberately loose on the numeric axes: the
 * values arrive from zod, JSON or Postgres as plain numbers, and
 * {@link resolveControls} is what narrows and clamps them.
 */
export interface ControlsOverride {
  heat?: number
  humanise?: number
  formality?: number
  length?: string
  includeSource?: boolean
}

/**
 * House defaults. Humanise sits at 2 rather than 1 because the complaint these
 * dials exist to answer is that output reads as AI, so the neutral position is
 * already pushing for human rhythm.
 */
export const DEFAULT_CONTROLS: OutputControls = {
  heat: 2,
  humanise: 2,
  formality: 1,
  length: 'standard',
  // Off by default: attribution is useful but it is a change to what every
  // existing user's posts look like, so it is opt-in rather than opt-out.
  includeSource: false,
}

export interface DialOption<T> {
  value: T
  /** Short label for the picker. */
  label: string
  /** One line shown under the picker when this level is selected. */
  hint: string
  /**
   * The instruction injected into the prompt. Empty means "say nothing".
   * Absent on length, whose wording depends on the chosen format and so lives
   * in {@link lengthDirective}.
   */
  line?: string
}

/**
 * Heat 0 and 1 carry an explicit override clause because
 * HOUSE_EDITORIAL_STANDARDS lists "Take a point of view a reader could disagree
 * with" as a non-negotiable. Without the clause a low dial silently argues with
 * the system prompt and the model splits the difference.
 */
export const HEAT_OPTIONS: readonly DialOption<Heat>[] = [
  {
    value: 0,
    label: 'Straight',
    hint: 'Report it. No opinion of your own.',
    line: `Heat: straight. Report the story as it is. State what happened and what it means for people working in this industry. Do not editorialise, do not pick a side, do not tell the reader what to think. For this post only, this overrides the house instruction to take a point of view a reader could disagree with.`,
  },
  {
    value: 1,
    label: 'Measured',
    hint: 'A considered view, reasoned from the facts.',
    line: `Heat: measured. Have a clear view, but present it as considered judgement rather than provocation. One line of opinion, reasoned from the facts in the story. No rhetorical escalation. Where this conflicts with the house instruction to take a disagreeable position, this dial wins.`,
  },
  {
    value: 2,
    label: 'Opinionated',
    hint: 'A definite position, landed early. The default.',
    line: `Heat: opinionated. Take a definite position on this story that a reader could genuinely disagree with, and land it inside the first two lines. Back it with reasoning only an insider would have. No hedging: cut "arguably", "perhaps", "it could be said", "to be fair".`,
  },
  {
    value: 3,
    label: 'Sharp',
    hint: 'Lead with the take. Argue against the obvious reading.',
    line: `Heat: sharp. Lead with the take, not the news — the reader can infer the story from your argument. Argue against the obvious reading of it and name what the consensus is missing. Commit: no balancing paragraph, no "on the other hand", no softening qualifier before the claim. Keep the claim specific to this story: a sharp generality is weaker than a plain fact, and reaching for punchier phrasing is not the same as having a point.`,
  },
  {
    value: 4,
    label: 'Hot take',
    hint: 'Deliberately provocative. Picks a fight worth having.',
    line: `Heat: hot take. This is a deliberately provocative opinion piece. Open with the most contentious claim you can actually defend from this story, then spend the rest defending it. Pick a fight with the consensus. Never soften it, never both-sides it, never close on a neutral summary. Provocation comes from the argument, never from the vocabulary: no hype words, no manufactured drama, no cliché standing in for a point. If a line sounds bold but says nothing specific to this story, cut it. Hard limits that still hold: no invented facts, no personal attacks on named individuals, and no accusation of wrongdoing the story does not support.`,
  },
]

/**
 * Humanise layers rhythm coaching on top of the anti-slop rulebook. Level 0 is
 * "no extra coaching", never "slop allowed" — ANTI_SLOP_RULES stays in the
 * system prompt at every level. Levels are cumulative: each one's text is
 * appended to the levels below it.
 */
export const HUMANISE_OPTIONS: readonly DialOption<Humanise>[] = [
  {
    value: 0,
    label: 'Off',
    hint: 'Standard de-slop only, with no extra rhythm coaching. The banned-words rules still apply.',
    line: '',
  },
  {
    value: 1,
    label: 'Light',
    hint: 'Uneven sentence lengths and contractions.',
    // Stated as a countable constraint rather than an instruction to "vary".
    // Three runs of the eval showed "vary sentence length on purpose" moving
    // measured sentence-length variation by -0.01, +0.05 and -0.05: noise. A
    // model cannot check whether it has varied enough, but it can check whether
    // it has written a sentence of five words.
    line: `Humanise: include at least one sentence of five words or fewer and at least one of twenty words or more. Use contractions throughout.`,
  },
  {
    value: 2,
    label: 'Natural',
    hint: 'Reads like someone talking. The default.',
    line: `Write the way a person talks: an occasional sentence fragment, one aside dropped in mid-thought. Never open two consecutive sentences with the same construction. Somewhere in the post, put a sentence of three words or fewer directly next to one of twenty-five words or more.`,
  },
  {
    value: 3,
    label: 'Heavy',
    hint: 'First person, spoken rhythm, no symmetry anywhere.',
    line: `Push it further: first person, and at least one concrete specific — a name, a number, a place — taken only from the story. At least one line should sound spoken rather than written. No symmetrical list structures, no three-part parallel phrasing, no sentence that could open a press release. If a line could appear in a post about any other story, cut it and write a sharper one.`,
  },
]

export const FORMALITY_OPTIONS: readonly DialOption<Formality>[] = [
  {
    value: 0,
    label: 'Casual',
    hint: 'Like a message to a colleague you actually like.',
    line: `Register: casual. Write like a message to a colleague you actually like. Short words, contractions, mild slang where it lands naturally. Never a job title where a name will do.`,
  },
  {
    value: 1,
    label: 'Conversational',
    hint: 'Professional but relaxed. The default.',
    line: `Register: conversational. Professional but relaxed — plain words, contractions, no jargon and no corporate register.`,
  },
  {
    value: 2,
    label: 'Professional',
    hint: 'Composed and industry-literate. No slang.',
    line: `Register: professional. Clear, composed and industry-literate. Contractions are fine, slang is not. No jokes at anyone's expense.`,
  },
  {
    value: 3,
    label: 'Formal',
    hint: 'Measured and precise. Still plain English, never waffle.',
    line: `Register: formal. Measured and precise: no slang, no contractions, no exclamation marks, industry terminology used accurately. Formal still means plain English — it is not permission for corporate waffle, and the anti-slop rules apply in full.`,
  },
]

/**
 * Length is expressed relative to whatever range the chosen format already
 * states, so it can never contradict the format brief. The one exception is a
 * single tweet, where 280 is a hard ceiling rather than a range.
 */
export const LENGTH_OPTIONS: readonly DialOption<LengthPreset>[] = [
  { value: 'short', label: 'Short', hint: 'Aim low in the format’s range and stop early.' },
  { value: 'standard', label: 'Standard', hint: 'Whatever the format specifies. The default.' },
  { value: 'long', label: 'Long', hint: 'Aim high in the format’s range, if there is substance for it.' },
]

/**
 * Whether to credit the article. No `line` on either option: nothing about this
 * reaches the model as an instruction to follow, beyond the character budget the
 * prompt reserves for it on a single tweet.
 */
export const SOURCE_OPTIONS: readonly DialOption<boolean>[] = [
  { value: false, label: 'No source', hint: 'Just the post. The default.' },
  {
    value: true,
    label: 'Credit the source',
    hint: 'Adds “Source: outlet, link” on its own line at the end.',
  },
]

const LENGTH_LINES: Record<LengthPreset, { general: string; singleTweet: string }> = {
  short: {
    general: `Length: short. Aim for the low end of the character or word range in the Format brief above, and stop the moment the point lands. Cut any sentence not doing work. Where the brief gives a range of items, sections or steps, use the fewest it allows.`,
    singleTweet: `Length: short. Aim for roughly 120 to 180 characters. The 280 ceiling above still applies.`,
  },
  standard: { general: '', singleTweet: '' },
  long: {
    // The anti-padding intent below used to end with "if the story does not
    // carry enough substance, write it shorter" — and the model took it as
    // blanket permission, collapsing the long/short gap from 59% to 8%. The
    // first sentence already forbids padding; the escape hatch only cost the
    // dial its effect.
    general: `Length: long. Aim for the top of the character or word range in the Format brief above and use the most items, sections or steps it allows. Every extra sentence must add a new concrete point from the story — length is never padding, and the limits stated in the brief remain hard. Reach the top of that range by finding more to say about the story, not by restating what you have already said.`,
    singleTweet: `Length: long. Use the room you have — aim for 240 to 280 characters. Never exceed 280.`,
  },
}

/** The minimum heat a format that is *itself* a hot take can be run at. */
const HOT_TAKE_MIN_HEAT: Heat = 3

/**
 * A "Hot take" / "Contrarian take" format briefs a contrarian opinion in its own
 * right, so running it at heat 0 hands the model two contradictory instructions.
 * Clamping here keeps the resolution in one tested place rather than leaving the
 * model to referee it.
 */
export function effectiveHeat(heat: Heat, format: PostFormat): Heat {
  if (format.id !== 'hot_take') return heat
  return (heat < HOT_TAKE_MIN_HEAT ? HOT_TAKE_MIN_HEAT : heat) as Heat
}

/** True when the chosen format will override the requested heat. */
export function heatIsClamped(heat: Heat, format: PostFormat): boolean {
  return effectiveHeat(heat, format) !== heat
}

/**
 * Drops explicitly-undefined keys, so `{ heat: undefined }` from a client that
 * spread its state does not blank out the layer beneath it.
 */
function stripUndefined(source?: ControlsOverride | null): ControlsOverride {
  if (!source) return {}
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) out[key] = value
  }
  return out as ControlsOverride
}

function clampInt<T extends number>(value: unknown, min: number, max: number, fallback: T): T {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return (Math.min(max, Math.max(min, Math.round(n))) as T)
}

/**
 * Resolves the dials for a generation: house defaults, overlaid with the user's
 * saved profile defaults, overlaid with anything they changed for this one post.
 * Out-of-range values clamp rather than throw, matching `resolveFormat`'s
 * leniency — a stale client should degrade, not 400.
 */
export function resolveControls(
  defaults?: ControlsOverride | null,
  override?: ControlsOverride | null
): OutputControls {
  const merged: ControlsOverride = {
    ...DEFAULT_CONTROLS,
    ...stripUndefined(defaults),
    ...stripUndefined(override),
  }
  return {
    heat: clampInt<Heat>(merged.heat, 0, 4, DEFAULT_CONTROLS.heat),
    humanise: clampInt<Humanise>(merged.humanise, 0, 3, DEFAULT_CONTROLS.humanise),
    formality: clampInt<Formality>(merged.formality, 0, 3, DEFAULT_CONTROLS.formality),
    length: LENGTH_OPTIONS.some((o) => o.value === merged.length)
      ? (merged.length as LengthPreset)
      : DEFAULT_CONTROLS.length,
    // Coerced rather than clamped: this arrives from zod, from a jsonb column
    // and from localStorage, and Postgres hands back a real boolean while an
    // older client may send nothing at all.
    includeSource:
      merged.includeSource === undefined
        ? DEFAULT_CONTROLS.includeSource
        : Boolean(merged.includeSource),
  }
}

/**
 * The length instruction, which belongs inside the Format section of the prompt
 * because it modifies the format's brief rather than standing on its own.
 * Returns '' at `standard`, so the default prompt is byte-identical to the
 * prompt before dials existed.
 */
export function lengthDirective(length: LengthPreset, format: PostFormat): string {
  const lines = LENGTH_LINES[length] ?? LENGTH_LINES.standard
  return format.singleTweet ? lines.singleTweet : lines.general
}

/**
 * The heat / humanise / formality block. Humanise is cumulative, so level 3
 * carries the text of levels 1 and 2 as well.
 */
export function controlsInstruction(controls: OutputControls, format: PostFormat): string {
  const heat = HEAT_OPTIONS[effectiveHeat(controls.heat, format)]
  const formality = FORMALITY_OPTIONS[controls.formality]
  const humanise = HUMANISE_OPTIONS.slice(1, controls.humanise + 1)
    .map((o) => o.line)
    .filter(Boolean)

  const lines = [heat.line, ...humanise, formality.line].filter(Boolean)
  if (!lines.length) return ''

  return `Editorial dials for this post (these override the general house guidance where they conflict; the anti-slop rules and the facts of the story outrank everything):
${lines.map((l) => `- ${l}`).join('\n')}`
}

/**
 * Sampling temperature for the dials. Until now the generate route passed none
 * at all, so generation ran at the provider default — making it explicit is
 * itself part of the fix. Length is a budget rather than a creativity knob and
 * does not move it.
 */
export function temperatureFor(controls: OutputControls): number {
  const heat = [0, 0.05, 0.1, 0.18, 0.25][controls.heat] ?? 0.1
  const humanise = [0, 0.04, 0.08, 0.12][controls.humanise] ?? 0.08
  const formality = [0.03, 0, -0.02, -0.05][controls.formality] ?? 0
  const raw = 0.55 + heat + humanise + formality
  return Math.round(Math.min(0.95, Math.max(0.45, raw)) * 100) / 100
}

/** Token ceiling. A long newsletter deep-dive runs close to the 1024 default. */
export function maxTokensFor(controls: OutputControls): number {
  return controls.length === 'long' ? 1600 : 1024
}

/**
 * The summary as its separate parts.
 *
 * Returned as parts rather than one joined string so the picker can hold each
 * setting together on a line. Several are two words ("Long length", "With
 * source"), and a joined string broke wherever it ran out of room, stranding
 * "length" or "source" on a line of its own. The picker joins them with " · ".
 */
export function summariseControlsParts(controls: OutputControls): string[] {
  return [
    HEAT_OPTIONS[controls.heat].label,
    `Humanise: ${HUMANISE_OPTIONS[controls.humanise].label.toLowerCase()}`,
    `${LENGTH_OPTIONS.find((o) => o.value === controls.length)?.label ?? 'Standard'} length`,
    FORMALITY_OPTIONS[controls.formality].label,
    ...(controls.includeSource ? ['With source'] : []),
  ]
}


/** True when two sets of dials are the same, used to label the picker. */
export function controlsEqual(a: OutputControls, b: OutputControls): boolean {
  return (
    a.heat === b.heat &&
    a.humanise === b.humanise &&
    a.formality === b.formality &&
    a.length === b.length &&
    a.includeSource === b.includeSource
  )
}
