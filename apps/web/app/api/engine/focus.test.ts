import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { MIN_RELEVANCE_TO_STORE } from '@/lib/engine/policy'
import { MAX_FOCUS_LENGTH } from '../../../lib/focus'

// The scan body lives in lib/engine so the cron and the manual refresh share it.
const routeSource = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'lib', 'engine', 'scan.ts'),
  'utf8'
)
// __dirname is apps/web/app/api/engine
const APP_DIR = path.join(__dirname, '..', '..')
const REPO_ROOT = path.join(__dirname, '..', '..', '..', '..', '..')

const actionsSource = fs.readFileSync(
  path.join(APP_DIR, 'dashboard', 'settings', 'actions.ts'),
  'utf8'
)
const migration = fs.readFileSync(
  path.join(REPO_ROOT, 'supabase', 'migrations', '20260728000000_industry_focus.sql'),
  'utf8'
)

describe('MIN_RELEVANCE_TO_STORE', () => {
  it('sits between 0 and 1 so it can be compared against a relevance score', () => {
    expect(MIN_RELEVANCE_TO_STORE).toBeGreaterThan(0)
    expect(MIN_RELEVANCE_TO_STORE).toBeLessThan(1)
  })

  it('stays permissive enough to leave ranking doing the work', () => {
    expect(MIN_RELEVANCE_TO_STORE).toBeLessThanOrEqual(0.5)
  })
})

describe('scan route focus handling', () => {
  it('selects focus alongside the industry subscription', () => {
    expect(routeSource).toMatch(/\.select\(\s*'industry_slug,\s*user_id,\s*focus'\s*\)/)
  })

  // Passing focus into the score, sharing one score per focus group and
  // dropping stories below the floor are asserted by running the scan, in
  // lib/engine/scan.rejections.test.ts ("focus grouping"). They used to be
  // checked here by searching scan.ts for variable names, which failed on
  // 13 Dec 2026 when the scan was restructured to remember rejected articles
  // and read custom feeds, although none of the three rules had changed.
  // See docs/system/DESIGN.md, "Guard discipline".
})

describe('settings actions', () => {
  // saveIndustries deletes and reinserts the whole set, so without carrying the
  // focus text across, changing your categories silently wipes the beat you wrote.
  it('preserves existing focus when industries are replaced', () => {
    expect(actionsSource).toContain('focusBySlug')
    const readAt = actionsSource.indexOf('focusBySlug')
    const deleteAt = actionsSource.indexOf(".from('user_industries')\n    .delete()")
    expect(deleteAt).toBeGreaterThan(-1)
    expect(readAt).toBeLessThan(deleteAt)
  })

  it('exposes focus read and write actions', () => {
    expect(actionsSource).toMatch(/export async function getIndustryFocus\(/)
    expect(actionsSource).toMatch(/export async function saveIndustryFocus\(/)
  })

  it('rejects a focus longer than the documented limit', () => {
    expect(MAX_FOCUS_LENGTH).toBe(500)
    expect(actionsSource).toMatch(
      /focusSchema\s*=\s*z\.string\(\)\.trim\(\)\.max\(MAX_FOCUS_LENGTH\)/
    )
  })

  // 'use server' modules may only export async functions, and next build is the
  // only thing that catches a stray constant — tsc and vitest both pass. Keep the
  // shared limit out of the actions module.
  it('exports only async functions from the server-action module', () => {
    const exports = actionsSource.match(/^export\s+(?!async function)\S.*$/gm) ?? []
    expect(exports).toEqual([])
  })

  it('does not gate focus behind a paid tier', () => {
    const fn = actionsSource.slice(
      actionsSource.indexOf('export async function saveIndustryFocus(')
    )
    const body = fn.slice(0, fn.indexOf('\nexport '))
    expect(body).not.toContain('PAID_TIERS')
  })

  it('fails rather than reporting success for a category the user does not follow', () => {
    expect(actionsSource).toMatch(/count === 0/)
  })
})

describe('focus migration', () => {
  it('adds the column idempotently', () => {
    expect(migration).toMatch(/add column if not exists focus text/)
  })

  it('caps length in the database as well as the app', () => {
    expect(migration).toMatch(/char_length\(focus\)\s*<=\s*500/)
  })

  it('can be re-run without colliding on the constraint', () => {
    expect(migration).toMatch(/drop constraint if exists user_industries_focus_length/)
  })
})
