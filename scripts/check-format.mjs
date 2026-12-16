import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import * as prettier from 'prettier'

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function resolveBase() {
  const requested = process.env.FORMAT_BASE
  if (requested && !/^0+$/.test(requested)) {
    try {
      git('cat-file', '-e', `${requested}^{commit}`)
      return requested
    } catch {
      // A shallow or first checkout can fall back to the previous commit.
    }
  }
  return git('rev-parse', 'HEAD')
}

async function supportsPrettier(path) {
  const info = await prettier.getFileInfo(path, { ignorePath: '.prettierignore' })
  return !info.ignored && info.inferredParser !== null
}

async function prettierOptions(path) {
  return { ...(await prettier.resolveConfig(path)), filepath: path }
}

async function wasFormattedAtBase(base, path, options) {
  try {
    const source = execFileSync('git', ['show', `${base}:${path}`], { encoding: 'utf8' })
    return prettier.check(source, options)
  } catch {
    // A new file has no inherited debt, so it must arrive formatted.
    return true
  }
}

const base = resolveBase()
const paths = [
  ...new Set(
    [
      git('diff', '--name-only', '--diff-filter=ACMR', `${base}...HEAD`),
      git('diff', '--name-only', '--diff-filter=ACMR', 'HEAD'),
    ]
      .flatMap((output) => output.split('\n'))
      .filter(Boolean)
  ),
]

const regressions = []
const inherited = []

for (const path of paths) {
  if (!(await supportsPrettier(path))) continue
  const source = await readFile(path, 'utf8')
  const options = await prettierOptions(path)
  if (await prettier.check(source, options)) continue

  if (await wasFormattedAtBase(base, path, options)) regressions.push(path)
  else inherited.push(path)
}

if (inherited.length > 0) {
  console.warn(`Formatting debt remains in ${inherited.length} changed file(s).`)
  for (const path of inherited) console.warn(`- ${path}`)
}

if (regressions.length > 0) {
  console.error('New formatting regressions:')
  for (const path of regressions) console.error(`- ${path}`)
  process.exit(1)
}

console.log(`No formatting regressions across ${paths.length} changed file(s).`)
