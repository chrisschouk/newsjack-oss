/**
 * The corpus the slop scorer is calibrated against.
 *
 * Loaded from scripts/slop/fixtures.json — the same file the independent
 * Python probe and pytest suite use — so TS and Python cannot drift apart on
 * what "clean" and "sloppy" mean.
 *
 * When a real generation reads as slop but scores clean, add it to the JSON
 * sloppy list with the category it should have tripped. That failing test is
 * the specification for the next detector.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SlopCategory } from './slop-score'

export interface CleanCase {
  id: string
  /** Why this one is fine, in a line. */
  note: string
  post: string
}

export interface SloppyCase {
  id: string
  note: string
  post: string
  /** The detector this post exists to exercise. */
  expectCategory: SlopCategory
}

interface FixtureFile {
  clean: CleanCase[]
  sloppy: SloppyCase[]
}

function loadFixtures(): FixtureFile {
  // Prefer the shared corpus next to the Python probe. Fall back to a path
  // relative to this file when the monorepo root layout differs in CI.
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, '../../../scripts/slop/fixtures.json'),
    join(process.cwd(), 'scripts/slop/fixtures.json'),
    join(process.cwd(), '../../scripts/slop/fixtures.json'),
  ]
  for (const path of candidates) {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as FixtureFile
    } catch {
      // try next
    }
  }
  throw new Error(
    'Could not load scripts/slop/fixtures.json — the shared corpus is required for scorer calibration'
  )
}

const FIXTURES = loadFixtures()

export const CLEAN_POSTS: readonly CleanCase[] = FIXTURES.clean
export const SLOPPY_POSTS: readonly SloppyCase[] = FIXTURES.sloppy
