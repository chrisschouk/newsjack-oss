#!/usr/bin/env node
/**
 * The one command that tells you what is true right now.
 *
 * Why this exists. Every incident written down in CLAUDE.md is the same bug: a
 * claim that held in the code and failed in the world, with nothing able to
 * notice the gap. The fallback that was configured and never exercised. The 28
 * migrations in the repo and the 5 that were never applied. The health endpoint
 * reporting which environment variables existed rather than which calls
 * answered. The scheduler route that was not in vercel.json. The publish path
 * that was fully built and had 422'd on every attempt ever made.
 *
 * Prose cannot catch that, because prose cannot fail. This can.
 *
 * The pattern is not new here. `check-migrations.mjs` and `check-feeds.mjs`
 * already had this shape, and check-feeds says so in its own header: read-only,
 * scheduled, reports rather than edits. Two probes, no registry, no way to find
 * them. On 1 Sep 2026 an agent rebuilt check-feeds from scratch mid-session
 * because nothing put it in front of it. This file is that pattern named, so
 * the third probe is discovered instead of reinvented.
 *
 *   node scripts/check.mjs              every cheap probe
 *   node scripts/check.mjs --list       what can I ask? (read this first)
 *   node scripts/check.mjs <id> [<id>]  named probes
 *   node scripts/check.mjs --all        include slow and paid probes
 *   node scripts/check.mjs --json       machine-readable
 *
 * Exit codes follow check-migrations.mjs, which got them right: 0 everything
 * true, 1 something is false, 2 could not tell. 2 is deliberately distinct,
 * because "I cannot see" is an answer and reporting it as failure trains people
 * to ignore the check.
 *
 * Adding a probe: drop a module in scripts/checks/ exporting `meta` and `run`.
 * It is picked up automatically. See docs/system/DESIGN.md for the contract and
 * for the rule about when you are obliged to leave one behind.
 */

import './probe-env.mjs'
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHECKS_DIR = join(HERE, 'checks')

const OK = 0
const FALSE = 1
const UNKNOWN = 2

const COLOURS = {
  ok: '\x1b[32m',
  bad: '\x1b[31m',
  unknown: '\x1b[33m',
  dim: '\x1b[2m',
  off: '\x1b[0m',
}

const paint = (colour, text) =>
  process.stdout.isTTY ? `${COLOURS[colour]}${text}${COLOURS.off}` : text

/** Every probe in scripts/checks/, sorted by id so output order is stable. */
async function loadProbes() {
  let files
  try {
    files = await readdir(CHECKS_DIR)
  } catch {
    return []
  }

  const probes = []
  for (const file of files.filter((f) => f.endsWith('.mjs')).sort()) {
    const mod = await import(join(CHECKS_DIR, file))
    if (!mod.meta?.id || typeof mod.run !== 'function') {
      console.error(`[check] ${file} exports no meta.id or run(), skipping`)
      continue
    }
    probes.push(mod)
  }
  return probes.sort((a, b) => a.meta.id.localeCompare(b.meta.id))
}

/**
 * Runs one probe without letting it take the runner down with it.
 *
 * A probe that throws is reporting "could not tell", not "false". The
 * difference matters: a missing access token must never read as a healthy
 * production, and it must never read as a broken one either.
 */
async function runProbe(probe) {
  const started = Date.now()
  try {
    const result = await probe.run()
    return { ...result, id: probe.meta.id, ms: Date.now() - started }
  } catch (err) {
    return {
      ok: null,
      summary: `could not check: ${err instanceof Error ? err.message : String(err)}`,
      id: probe.meta.id,
      ms: Date.now() - started,
    }
  }
}

function statusOf(result) {
  if (result.ok === true) return { code: OK, glyph: paint('ok', '  ok  '), key: 'ok' }
  if (result.ok === false) return { code: FALSE, glyph: paint('bad', ' FALSE'), key: 'bad' }
  return { code: UNKNOWN, glyph: paint('unknown', '   ?  '), key: 'unknown' }
}

function printList(probes) {
  console.log('\nWhat this repo can tell you about itself:\n')
  const width = Math.max(...probes.map((p) => p.meta.id.length))
  for (const { meta } of probes) {
    const tag = meta.cost === 'cheap' ? '' : paint('dim', ` (${meta.cost})`)
    console.log(`  ${meta.id.padEnd(width)}  ${meta.question}${tag}`)
  }
  console.log(paint('dim', `\n  reads: ${probes.map((p) => p.meta.reads).join(' | ')}`))
  console.log(`\nRun one:  node scripts/check.mjs <id>`)
  console.log(`Run all:  node scripts/check.mjs --all\n`)
}

async function main() {
  const args = process.argv.slice(2)
  const json = args.includes('--json')
  const all = args.includes('--all')
  const list = args.includes('--list')
  const named = args.filter((a) => !a.startsWith('--'))

  const probes = await loadProbes()
  if (probes.length === 0) {
    console.error('[check] no probes found in scripts/checks/')
    process.exit(UNKNOWN)
  }

  if (list) {
    printList(probes)
    process.exit(OK)
  }

  let selected = probes
  if (named.length > 0) {
    selected = probes.filter((p) => named.includes(p.meta.id))
    const unknown = named.filter((n) => !probes.some((p) => p.meta.id === n))
    if (unknown.length > 0) {
      console.error(`[check] no such probe: ${unknown.join(', ')}`)
      console.error(`[check] try: node scripts/check.mjs --list`)
      process.exit(UNKNOWN)
    }
  } else if (!all) {
    selected = probes.filter((p) => p.meta.cost === 'cheap')
  }

  // In parallel: probes are read-only by contract, so nothing here can race.
  const results = await Promise.all(selected.map(runProbe))

  if (json) {
    console.log(JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2))
  } else {
    console.log('')
    const width = Math.max(...results.map((r) => r.id.length))
    for (const result of results) {
      const { glyph } = statusOf(result)
      console.log(`${glyph}  ${result.id.padEnd(width)}  ${result.summary}`)
      for (const line of result.detail ?? []) {
        console.log(paint('dim', `        ${line}`))
      }
    }
    const skipped = probes.length - selected.length
    if (skipped > 0 && named.length === 0) {
      console.log(paint('dim', `\n  ${skipped} slower probe(s) not run. --all to include them.`))
    }
    console.log('')
  }

  // The worst outcome wins: one false claim makes the whole report false.
  if (results.some((r) => r.ok === false)) process.exit(FALSE)
  if (results.some((r) => r.ok === null)) process.exit(UNKNOWN)
  process.exit(OK)
}

main().catch((err) => {
  console.error('[check] runner failed:', err)
  process.exit(UNKNOWN)
})
