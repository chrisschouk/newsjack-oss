import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

/**
 * The Supabase host every probe is about: SUPABASE_PROJECT_REF when set,
 * otherwise whatever the project's own .env points at (resolved at load time).
 */
export const PROJECT_HOST = process.env.SUPABASE_PROJECT_REF
  ? `${process.env.SUPABASE_PROJECT_REF}.supabase.co`
  : undefined

/**
 * The database credential set. Treated as one unit: a URL from one project
 * must never be paired with a service key from another.
 */
const DATABASE_KEYS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
]

function readEnvFile(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}
}

/** The hostname of a URL, or 'unparsable' for a value that is set but is not a URL. */
function hostOf(url) {
  if (!url) return undefined
  try {
    return new URL(url).hostname
  } catch {
    return 'unparsable'
  }
}

/** True when either database URL in the process points somewhere other than this project. */
function pointsElsewhere(env, projectHost) {
  return [env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_URL]
    .map(hostOf)
    .some((host) => host !== undefined && host !== projectHost)
}

/**
 * A machine-wide Supabase URL and key (a sibling product's, exported from a
 * shell profile) would otherwise win over this project's `.env` and every
 * probe would silently ask the wrong database. On 5 Sep 2026 that shell
 * reported "404 for generated_content" from Total Audio Platform's project.
 * The whole set is replaced from the project file, or removed if the project
 * file cannot supply it, so the probes report "not set" rather than a
 * neighbour's answer.
 */
function repointDatabaseCredentials(env, project, projectHost, warn) {
  if (!pointsElsewhere(env, projectHost)) return
  const projectSupplies =
    hostOf(project.NEXT_PUBLIC_SUPABASE_URL || project.SUPABASE_URL) === projectHost
  for (const key of DATABASE_KEYS) {
    if (projectSupplies && project[key] !== undefined) env[key] = project[key]
    else delete env[key]
  }
  warn(
    projectSupplies
      ? `[probe-env] ignoring a Supabase URL for another project in the environment; using this project's .env`
      : `[probe-env] the Supabase URL in the environment is for another project and .env has none; database probes will report unknown`
  )
}

/** Explicit process settings win, except that machine credentials must not change the target project. */
export function loadProbeEnvironment({
  root = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  machineFile = join(homedir(), '.secrets.env'),
  env = process.env,
  projectHost = PROJECT_HOST,
  warn = (message) => console.error(message),
} = {}) {
  const projectFile = env.NEWSJACK_ENV_FILE
    ? resolve(root, env.NEWSJACK_ENV_FILE)
    : join(root, '.env')
  const project = readEnvFile(projectFile)
  for (const [key, value] of Object.entries(project)) {
    if (env[key] === undefined) env[key] = value
  }
  const host = projectHost ?? hostOf(project.NEXT_PUBLIC_SUPABASE_URL || project.SUPABASE_URL)
  if (host) repointDatabaseCredentials(env, project, host, warn)
  if (env.SUPABASE_ACCESS_TOKEN === undefined) {
    const token = readEnvFile(machineFile).SUPABASE_ACCESS_TOKEN
    if (token) env.SUPABASE_ACCESS_TOKEN = token
  }
}

loadProbeEnvironment()
