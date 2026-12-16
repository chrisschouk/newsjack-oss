import { describe, it, expect } from 'vitest'
import { runRoast, DIMENSION_KEYS, type RoastResult, type RoastCompletion } from './roast'
import {
  CALIBRATION_CASES,
  type ScoreRange,
  type CalibrationCase,
} from './roast-calibration-dataset'

/**
 * Executable calibration suite.
 *
 * Each case carries a RECORDED model response; we replay it through the real
 * scorer path (`runRoast`) with the completion call stubbed at the boundary,
 * so we assert on the scorer's deterministic post-processing — clamping,
 * rounding and the weighted aggregate — not on the live model. Every dimension
 * score, and the derived overall, must land inside its expected `[min, max]`
 * band. Loose bands catch drift without over-fitting to a single number.
 */

/** Completion stub that returns a fixed text block, mimicking one model call. */
function stubCompletion(text: string): RoastCompletion {
  return async () => ({ text, model: 'stub-model', provider: 'openrouter' })
}

function within(value: number, [min, max]: ScoreRange): boolean {
  return value >= min && value <= max
}

async function scoreCase(c: CalibrationCase): Promise<RoastResult> {
  const stub = stubCompletion(JSON.stringify(c.modelResponse))
  return runRoast('system-prompt', 'user-prompt', stub)
}

describe('roast calibration dataset', () => {
  it('covers the full quality spectrum with unique ids', () => {
    expect(CALIBRATION_CASES.length).toBeGreaterThanOrEqual(5)
    const ids = new Set(CALIBRATION_CASES.map((c) => c.id))
    expect(ids.size).toBe(CALIBRATION_CASES.length)
  })

  for (const c of CALIBRATION_CASES) {
    describe(`${c.id} — ${c.label}`, () => {
      for (const dim of DIMENSION_KEYS) {
        it(`scores ${dim} inside [${c.expected[dim][0]}, ${c.expected[dim][1]}]`, async () => {
          const result = await scoreCase(c)
          const score = result.scores[dim].score
          expect(
            within(score, c.expected[dim]),
            `${c.id}: ${dim} scored ${score}, expected ${c.expected[dim][0]}–${c.expected[dim][1]}`
          ).toBe(true)
        })
      }

      it(`derives an overall inside [${c.expected.overall[0]}, ${c.expected.overall[1]}]`, async () => {
        const result = await scoreCase(c)
        expect(
          within(result.overall_score, c.expected.overall),
          `${c.id}: overall ${result.overall_score}, expected ${c.expected.overall[0]}–${c.expected.overall[1]}`
        ).toBe(true)
      })

      it('keeps every dimension within the valid 0-10 range after post-processing', async () => {
        const result = await scoreCase(c)
        for (const dim of DIMENSION_KEYS) {
          const s = result.scores[dim].score
          expect(s).toBeGreaterThanOrEqual(0)
          expect(s).toBeLessThanOrEqual(10)
          expect(Number.isInteger(s)).toBe(true)
        }
      })
    })
  }
})
