import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * posthog-js (~230KB) and the Sentry browser SDK (~430KB) were once static
 * imports in browser code, which put both in the shared chunk every page parses
 * before it becomes interactive. That was most of the homepage's ~400ms Total
 * Blocking Time on mobile Lighthouse (8 Nov 2026).
 *
 * Both now load on demand: posthog-js from lib/analytics.ts after consent, the
 * Sentry SDK from instrumentation-client.ts when a DSN is set. One static
 * `import ... from 'posthog-js'` anywhere in browser code pulls it back into
 * the bundle, so this test fails on that. Type-only imports are erased and fine.
 */

const WEB_ROOT = join(__dirname, '..')
const SKIP_DIRS = new Set(['node_modules', '.next', 'e2e', 'eval', 'public', 'scripts'])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : []
  })
}

/** A value import (not `import type`) of the package or one of its subpaths. */
function staticValueImport(pkg: string): RegExp {
  const escaped = pkg.replace(/[/.]/g, '\\$&')
  return new RegExp(`^\\s*import\\s+(?!type\\b)[^;]*?from\\s+['"]${escaped}(/[^'"]*)?['"]`, 'm')
}

describe('client bundle weight', () => {
  it('imports posthog-js only dynamically', () => {
    const offenders = sourceFiles(WEB_ROOT)
      .filter((file) => staticValueImport('posthog-js').test(readFileSync(file, 'utf8')))
      .map((file) => relative(WEB_ROOT, file))

    expect(offenders).toEqual([])
  })

  it('imports the Sentry SDK in the browser entry only dynamically', () => {
    const source = readFileSync(join(WEB_ROOT, 'instrumentation-client.ts'), 'utf8')

    expect(staticValueImport('@sentry/nextjs').test(source)).toBe(false)
  })

  it('has no browser component importing the Sentry SDK statically', () => {
    const offenders = sourceFiles(WEB_ROOT)
      .filter((file) => /^\s*['"]use client['"]/.test(readFileSync(file, 'utf8')))
      .filter((file) => staticValueImport('@sentry/nextjs').test(readFileSync(file, 'utf8')))
      .map((file) => relative(WEB_ROOT, file))

    expect(offenders).toEqual([])
  })
})
