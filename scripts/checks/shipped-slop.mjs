#!/usr/bin/env node
/**
 * Are recent shipped drafts clean of AI-slop tells?
 *
 * The generate path claims to scrub and score every draft. That claim used to
 * live only in TypeScript unit tests. This probe asks production, via the
 * independent Python scorer in scripts/slop/, so a regression that ships dirty
 * copy fails loudly without trusting the Next.js module graph or an LLM.
 */

import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHECK = join(HERE, '../slop/check_shipped.py')

export const meta = {
  id: 'shipped-slop',
  question: 'Are recent Jacks free of scored AI-slop tells?',
  reads: 'production database (generated_content) via scripts/slop/check_shipped.py',
  cost: 'cheap',
}

export async function run() {
  const result = spawnSync('python3', [CHECK], {
    encoding: 'utf8',
    env: process.env,
  })

  if (result.error) {
    return {
      ok: null,
      summary: `could not run python scorer: ${result.error.message}`,
      detail: ['Install python3, or run pytest scripts/slop locally to verify the suite.'],
    }
  }

  const stdout = (result.stdout || '').trim()
  let payload
  try {
    payload = JSON.parse(stdout.split('\n').filter(Boolean).at(-1) || '{}')
  } catch {
    return {
      ok: null,
      summary: 'python scorer returned unparseable output',
      detail: [stdout.slice(0, 500) || result.stderr?.slice(0, 500) || `exit ${result.status}`],
    }
  }

  return {
    ok: payload.ok,
    summary: payload.summary || 'no summary',
    detail: payload.detail || [],
  }
}
