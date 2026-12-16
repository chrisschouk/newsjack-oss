import { describe, it, expect } from 'vitest'
import {
  DEFAULT_CONTROLS,
  HEAT_OPTIONS,
  HUMANISE_OPTIONS,
  FORMALITY_OPTIONS,
  LENGTH_OPTIONS,
  SOURCE_OPTIONS,
  controlsEqual,
  controlsInstruction,
  effectiveHeat,
  heatIsClamped,
  lengthDirective,
  maxTokensFor,
  resolveControls,
  summariseControlsParts,
  temperatureFor,
  type Heat,
  type Humanise,
  type Formality,
  type LengthPreset,
  type OutputControls,
} from './controls'
import { FORMATS, resolveFormat } from './formats'

const single = resolveFormat('twitter', 'single')
const thread = resolveFormat('twitter', 'thread')
const hotTake = resolveFormat('twitter', 'hot_take')
const linkedInHotTake = resolveFormat('linkedin', 'hot_take')
const story = resolveFormat('linkedin', 'story')

function controls(overrides: Partial<OutputControls> = {}): OutputControls {
  return { ...DEFAULT_CONTROLS, ...overrides }
}

const ALL_HEAT: Heat[] = [0, 1, 2, 3, 4]
const ALL_HUMANISE: Humanise[] = [0, 1, 2, 3]
const ALL_FORMALITY: Formality[] = [0, 1, 2, 3]
const ALL_LENGTHS: LengthPreset[] = ['short', 'standard', 'long']

describe('resolveControls', () => {
  it('returns the house defaults with no input', () => {
    expect(resolveControls()).toEqual(DEFAULT_CONTROLS)
    expect(resolveControls(null, null)).toEqual(DEFAULT_CONTROLS)
  })

  it('applies saved profile defaults over the house defaults', () => {
    expect(resolveControls({ heat: 4, length: 'long' })).toEqual({
      ...DEFAULT_CONTROLS,
      heat: 4,
      length: 'long',
    })
  })

  it('lets a per-generation override beat the saved defaults', () => {
    expect(resolveControls({ heat: 4, humanise: 0 }, { heat: 1 })).toMatchObject({
      heat: 1,
      humanise: 0,
    })
  })

  it('ignores undefined fields in an override rather than resetting them', () => {
    expect(resolveControls({ heat: 4 }, { humanise: 3 })).toMatchObject({ heat: 4, humanise: 3 })
  })

  it('clamps out-of-range numbers instead of throwing', () => {
    expect(resolveControls(null, { heat: 9 as Heat })).toMatchObject({ heat: 4 })
    expect(resolveControls(null, { heat: -3 as Heat })).toMatchObject({ heat: 0 })
    expect(resolveControls(null, { humanise: 7 as Humanise })).toMatchObject({ humanise: 3 })
    expect(resolveControls(null, { formality: 99 as Formality })).toMatchObject({ formality: 3 })
  })

  it('falls back to the default length for an unknown preset', () => {
    expect(resolveControls(null, { length: 'epic' as LengthPreset })).toMatchObject({
      length: 'standard',
    })
  })

  it('falls back for a non-numeric dial value', () => {
    expect(resolveControls(null, { heat: 'hot' as unknown as Heat })).toMatchObject({
      heat: DEFAULT_CONTROLS.heat,
    })
  })
})

describe('effectiveHeat', () => {
  it('passes heat through for ordinary formats', () => {
    for (const heat of ALL_HEAT) {
      expect(effectiveHeat(heat, single)).toBe(heat)
      expect(effectiveHeat(heat, story)).toBe(heat)
    }
  })

  it('clamps low heat up on both hot-take formats, which already brief a contrarian opinion', () => {
    expect(effectiveHeat(0, hotTake)).toBe(3)
    expect(effectiveHeat(2, hotTake)).toBe(3)
    expect(effectiveHeat(0, linkedInHotTake)).toBe(3)
  })

  it('leaves heat above the floor alone on a hot-take format', () => {
    expect(effectiveHeat(4, hotTake)).toBe(4)
  })

  it('reports whether the clamp is active so the UI can say so', () => {
    expect(heatIsClamped(0, hotTake)).toBe(true)
    expect(heatIsClamped(4, hotTake)).toBe(false)
    expect(heatIsClamped(0, single)).toBe(false)
  })
})

describe('controlsInstruction', () => {
  it('gives every heat level distinct, non-empty text', () => {
    const lines = ALL_HEAT.map((heat) => controlsInstruction(controls({ heat }), single))
    expect(new Set(lines).size).toBe(ALL_HEAT.length)
    lines.forEach((l) => expect(l.length).toBeGreaterThan(0))
  })

  it('neutralises the house "take a point of view" rule at the low heat levels', () => {
    // HOUSE_EDITORIAL_STANDARDS states this as a non-negotiable, so a low dial
    // has to say out loud that it wins, or the model splits the difference.
    for (const heat of [0, 1] as Heat[]) {
      expect(controlsInstruction(controls({ heat }), single)).toMatch(/overrides|dial wins/i)
    }
  })

  it('says nothing for humanise off', () => {
    const off = controlsInstruction(controls({ humanise: 0 }), single)
    const light = controlsInstruction(controls({ humanise: 1 }), single)
    expect(off).not.toContain(HUMANISE_OPTIONS[1].line)
    expect(light).toContain(HUMANISE_OPTIONS[1].line)
  })

  it('layers humanise cumulatively', () => {
    const heavy = controlsInstruction(controls({ humanise: 3 }), single)
    expect(heavy).toContain(HUMANISE_OPTIONS[1].line)
    expect(heavy).toContain(HUMANISE_OPTIONS[2].line)
    expect(heavy).toContain(HUMANISE_OPTIONS[3].line)
  })

  it('keeps the anti-slop rules in force at the formal end', () => {
    expect(controlsInstruction(controls({ formality: 3 }), single)).toMatch(/anti-slop/i)
  })

  it('uses the clamped heat text on a hot-take format', () => {
    expect(controlsInstruction(controls({ heat: 0 }), hotTake)).toContain(HEAT_OPTIONS[3].line)
  })

  it('emits one bullet per instruction with no blank bullets', () => {
    for (const humanise of ALL_HUMANISE) {
      const block = controlsInstruction(controls({ humanise }), single)
      expect(block).not.toMatch(/^-\s*$/m)
    }
  })

  it('never mentions length, which belongs with the format brief', () => {
    for (const length of ALL_LENGTHS) {
      expect(controlsInstruction(controls({ length }), single)).not.toMatch(/^Length:/m)
    }
  })
})

describe('lengthDirective', () => {
  it('says nothing at standard, for every format', () => {
    for (const list of Object.values(FORMATS)) {
      for (const format of list) {
        expect(lengthDirective('standard', format)).toBe('')
      }
    }
  })

  it('respects the hard 280 ceiling on a single tweet', () => {
    expect(lengthDirective('long', single)).toContain('280')
    expect(lengthDirective('long', single)).toMatch(/never exceed 280/i)
    expect(lengthDirective('short', single)).toContain('280')
  })

  it('stays relative to the format brief for everything else', () => {
    expect(lengthDirective('long', story)).toMatch(/top of the character or word range/i)
    expect(lengthDirective('short', thread)).toMatch(/low end of the character or word range/i)
  })

  it('never states an absolute count that could contradict a multi-part brief', () => {
    for (const list of Object.values(FORMATS)) {
      for (const format of list) {
        if (format.singleTweet) continue
        for (const length of ALL_LENGTHS) {
          expect(lengthDirective(length, format)).not.toMatch(/\d{2,}\s*(characters|words)/i)
        }
      }
    }
  })
})

describe('temperatureFor', () => {
  it('hits the landmark values', () => {
    expect(temperatureFor(DEFAULT_CONTROLS)).toBe(0.73)
    expect(temperatureFor(controls({ heat: 0, humanise: 0, formality: 3 }))).toBe(0.5)
    expect(temperatureFor(controls({ heat: 4, humanise: 3, formality: 0 }))).toBe(0.95)
  })

  it('stays inside the clamp across every combination', () => {
    for (const heat of ALL_HEAT) {
      for (const humanise of ALL_HUMANISE) {
        for (const formality of ALL_FORMALITY) {
          const t = temperatureFor(controls({ heat, humanise, formality }))
          expect(t).toBeGreaterThanOrEqual(0.45)
          expect(t).toBeLessThanOrEqual(0.95)
        }
      }
    }
  })

  it('rises with heat and with humanise', () => {
    let previous = -1
    for (const heat of ALL_HEAT) {
      const t = temperatureFor(controls({ heat, humanise: 0, formality: 1 }))
      expect(t).toBeGreaterThan(previous)
      previous = t
    }
    previous = -1
    for (const humanise of ALL_HUMANISE) {
      const t = temperatureFor(controls({ heat: 2, humanise, formality: 1 }))
      expect(t).toBeGreaterThan(previous)
      previous = t
    }
  })

  it('does not move with length', () => {
    const base = temperatureFor(controls({ length: 'standard' }))
    expect(temperatureFor(controls({ length: 'short' }))).toBe(base)
    expect(temperatureFor(controls({ length: 'long' }))).toBe(base)
  })
})

describe('maxTokensFor', () => {
  it('raises the ceiling only for long', () => {
    expect(maxTokensFor(controls({ length: 'long' }))).toBe(1600)
    expect(maxTokensFor(controls({ length: 'standard' }))).toBe(1024)
    expect(maxTokensFor(controls({ length: 'short' }))).toBe(1024)
  })
})

describe('summariseControlsParts', () => {
  it('reads as a sentence of labels once joined', () => {
    expect(summariseControlsParts(DEFAULT_CONTROLS).join(' · ')).toBe(
      'Opinionated · Humanise: natural · Standard length · Conversational'
    )
  })

  it('keeps each setting as its own part, so the picker can hold it on one line', () => {
    // The picker renders each part unbroken. A part that arrived pre-joined
    // could split across lines and strand "length" or "source" on its own.
    expect(summariseControlsParts(DEFAULT_CONTROLS)).toEqual([
      'Opinionated',
      'Humanise: natural',
      'Standard length',
      'Conversational',
    ])
  })

  it('uses each dial’s own label', () => {
    const summary = summariseControlsParts(
      controls({ heat: 4, humanise: 0, length: 'short', formality: 3 })
    ).join(' · ')
    expect(summary).toContain(HEAT_OPTIONS[4].label)
    expect(summary).toContain(FORMALITY_OPTIONS[3].label)
    expect(summary).toContain(LENGTH_OPTIONS[0].label)
  })
})

describe('controlsEqual', () => {
  it('compares every axis', () => {
    expect(controlsEqual(DEFAULT_CONTROLS, { ...DEFAULT_CONTROLS })).toBe(true)
    expect(controlsEqual(DEFAULT_CONTROLS, controls({ heat: 4 }))).toBe(false)
    expect(controlsEqual(DEFAULT_CONTROLS, controls({ length: 'long' }))).toBe(false)
  })
})

describe('dial option tables', () => {
  it('are indexed by their own value, so OPTIONS[n] is level n', () => {
    HEAT_OPTIONS.forEach((o, i) => expect(o.value).toBe(i))
    HUMANISE_OPTIONS.forEach((o, i) => expect(o.value).toBe(i))
    FORMALITY_OPTIONS.forEach((o, i) => expect(o.value).toBe(i))
  })

  it('give every level a label and a hint for the picker', () => {
    for (const table of [HEAT_OPTIONS, HUMANISE_OPTIONS, FORMALITY_OPTIONS, LENGTH_OPTIONS]) {
      for (const option of table) {
        expect(option.label.length).toBeGreaterThan(0)
        expect(option.hint.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('the source dial', () => {
  it('is off by default', () => {
    expect(DEFAULT_CONTROLS.includeSource).toBe(false)
    expect(resolveControls().includeSource).toBe(false)
  })

  it('takes the saved profile default', () => {
    expect(resolveControls({ includeSource: true }).includeSource).toBe(true)
  })

  it('lets a single generation override the saved default in both directions', () => {
    expect(resolveControls({ includeSource: true }, { includeSource: false }).includeSource).toBe(
      false
    )
    expect(resolveControls({ includeSource: false }, { includeSource: true }).includeSource).toBe(
      true
    )
  })

  it('keeps the saved default when the request omits the field', () => {
    // A client that spreads its state can send an explicit undefined, and an
    // older client sends nothing at all. Neither should blank the layer beneath.
    expect(resolveControls({ includeSource: true }, {}).includeSource).toBe(true)
    expect(resolveControls({ includeSource: true }, { includeSource: undefined }).includeSource).toBe(
      true
    )
  })

  it('coerces whatever jsonb or an old client hands over', () => {
    expect(resolveControls({ includeSource: 1 as unknown as boolean }).includeSource).toBe(true)
    expect(resolveControls({ includeSource: 0 as unknown as boolean }).includeSource).toBe(false)
    expect(resolveControls({ includeSource: null as unknown as boolean }).includeSource).toBe(false)
  })

  it('counts towards controlsEqual, so the picker knows it has been changed', () => {
    const base = resolveControls()
    expect(controlsEqual(base, resolveControls({ includeSource: true }))).toBe(false)
    expect(controlsEqual(base, resolveControls())).toBe(true)
  })

  it('shows in the collapsed summary only when it is on', () => {
    expect(summariseControlsParts(resolveControls({ includeSource: true }))).toContain('With source')
    expect(summariseControlsParts(resolveControls())).not.toContain('With source')
  })

  it('does not touch sampling temperature, which is about how it is written', () => {
    expect(temperatureFor(resolveControls({ includeSource: true }))).toBe(
      temperatureFor(resolveControls())
    )
  })

  it('offers exactly the two states the UI renders', () => {
    expect(SOURCE_OPTIONS.map((o) => o.value)).toEqual([false, true])
  })
})
