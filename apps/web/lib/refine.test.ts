/**
 * Tests for the refine vocabulary: presets, instruction resolution and the cap.
 *
 * The prompt assertions matter more than they look. A refine prompt that fails
 * to restate the anti-slop rules, or that lets the instruction read as new
 * system instructions, would quietly undo the enforcement the rest of this
 * work exists to add.
 */

import { describe, it, expect } from 'vitest'
import {
  REFINE_PRESETS,
  FIX_TELLS_PRESET_ID,
  MAX_INSTRUCTION_LENGTH,
  MAX_REFINES_PER_POST,
  MAX_REFINES_PER_DAY,
  REFINE_TEMPERATURE,
  refineTemperature,
  buildRefinePrompt,
  buildRefineRequest,
  canRefine,
  findPreset,
  refinesRemaining,
  resolveInstruction,
} from './refine'

describe('the presets', () => {
  it('all have a unique id, a label and a hint', () => {
    const ids = REFINE_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const preset of REFINE_PRESETS) {
      expect(preset.label, preset.id).toBeTruthy()
      expect(preset.hint, preset.id).toBeTruthy()
    }
  })

  it('gives every preset an instruction except the one built from live hits', () => {
    for (const preset of REFINE_PRESETS) {
      if (preset.id === FIX_TELLS_PRESET_ID) {
        expect(preset.instruction).toBe('')
      } else {
        expect(preset.instruction.length, preset.id).toBeGreaterThan(20)
      }
    }
  })

  it('offers nothing that would make the copy worse', () => {
    // "Punch it up" and "make it engaging" are how output got like this. If one
    // ever gets added, this is the test that should stop it.
    const text = REFINE_PRESETS.map((p) => `${p.label} ${p.instruction}`).join(' ').toLowerCase()
    for (const banned of ['punch', 'engaging', 'catchy', 'viral', 'hook them']) {
      expect(text, banned).not.toContain(banned)
    }
  })
})

describe('resolveInstruction', () => {
  it('resolves a preset id to its instruction', () => {
    expect(resolveInstruction('shorter')).toBe(findPreset('shorter')?.instruction)
  })

  it('resolves the fix-tells preset to an empty instruction, built later from hits', () => {
    expect(resolveInstruction(FIX_TELLS_PRESET_ID)).toBe('')
  })

  it('accepts free text when no preset is given', () => {
    expect(resolveInstruction(null, '  cut the second paragraph  ')).toBe('cut the second paragraph')
  })

  it('prefers the preset when a confused client sends both', () => {
    expect(resolveInstruction('shorter', 'make it longer')).toBe(findPreset('shorter')?.instruction)
  })

  it('truncates over-long free text rather than rejecting it', () => {
    const resolved = resolveInstruction(null, 'x'.repeat(MAX_INSTRUCTION_LENGTH + 100))
    expect(resolved).toHaveLength(MAX_INSTRUCTION_LENGTH)
  })

  it('is null when there is nothing to act on', () => {
    expect(resolveInstruction()).toBeNull()
    expect(resolveInstruction(null, '   ')).toBeNull()
    expect(resolveInstruction('no-such-preset', '')).toBeNull()
  })
})

describe('the per-post cap', () => {
  it('allows exactly MAX_REFINES_PER_POST', () => {
    for (let used = 0; used < MAX_REFINES_PER_POST; used++) {
      expect(canRefine(used), `${used} used`).toBe(true)
    }
    expect(canRefine(MAX_REFINES_PER_POST)).toBe(false)
  })

  it('counts down and never goes negative', () => {
    expect(refinesRemaining(0)).toBe(MAX_REFINES_PER_POST)
    expect(refinesRemaining(MAX_REFINES_PER_POST)).toBe(0)
    expect(refinesRemaining(MAX_REFINES_PER_POST + 5)).toBe(0)
  })
})

describe('buildRefinePrompt', () => {
  const prompt = buildRefinePrompt('Spotify cut the team.', 'cut the last sentence')

  it('carries the post and the requested change', () => {
    expect(prompt).toContain('Spotify cut the team.')
    expect(prompt).toContain('cut the last sentence')
  })

  it('quotes the instruction rather than folding it into prose', () => {
    // A user typing something that reads like a directive should land as a
    // request about the post, not as new instructions to the model.
    expect(prompt).toContain('"""\ncut the last sentence\n"""')
  })

  it('keeps the anti-slop rules in force above the request', () => {
    expect(prompt).toMatch(/anti-slop rules .* still apply/i)
    expect(prompt).toMatch(/never overrides them/i)
  })

  it('changes only what was asked', () => {
    expect(prompt).toMatch(/nothing else/i)
  })

  it('forbids inventing facts, as the repair prompt does', () => {
    expect(prompt).toMatch(/Do not add facts/i)
  })

  it('asks for the post alone', () => {
    expect(prompt).toMatch(/Return only the rewritten post/i)
  })
})

describe('buildRefineRequest', () => {
  const sloppy = "This isn't a restructure, it's a retreat. We should leverage that."

  it('routes fix-tells through the repair prompt, so both paths share one wording', () => {
    const request = buildRefineRequest(sloppy, FIX_TELLS_PRESET_ID)
    expect(request).toContain('Problems found:')
    expect(request).toContain('negation-assertion')
  })

  it('routes everything else through the refine prompt', () => {
    const request = buildRefineRequest(sloppy, 'shorter', 'Cut roughly a third of the length.')
    expect(request).toContain('The change:')
    expect(request).toContain('Cut roughly a third')
  })

  it('handles free text with no preset', () => {
    const request = buildRefineRequest(sloppy, null, 'drop the second sentence')
    expect(request).toContain('drop the second sentence')
  })
})

describe('refineTemperature', () => {
  it('is fixed and low by default, because an edit is not a first draft', () => {
    expect(refineTemperature()).toBe(REFINE_TEMPERATURE)
    expect(REFINE_TEMPERATURE).toBeLessThan(0.5)
  })

  it('keeps a lower saved temperature, since that asks for more determinism', () => {
    expect(refineTemperature(0.1)).toBe(0.1)
  })

  it('caps a higher saved temperature rather than discarding the setting', () => {
    expect(refineTemperature(0.95)).toBe(REFINE_TEMPERATURE)
  })
})

describe('the daily ceiling', () => {
  it('is generous enough that honest editing never reaches it', () => {
    // An abuse ceiling, not a product lever. If this ever drops to something a
    // real session could hit, it has stopped being the former.
    expect(MAX_REFINES_PER_DAY).toBeGreaterThanOrEqual(20)
  })

  it('allows several posts to be fully refined in one day', () => {
    expect(MAX_REFINES_PER_DAY).toBeGreaterThan(MAX_REFINES_PER_POST * 3)
  })
})
