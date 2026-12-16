#!/usr/bin/env node
/**
 * Compares supabase/migrations/ against what the remote database has actually
 * applied, and fails when they disagree.
 *
 * Why this exists. On 30 Aug 2026 production was found five migrations behind
 * the repo, including 20260811_schedule_queue — and two *later* migrations had
 * been applied on top, so it was not a simple "stopped keeping up". Migrations
 * had been run by hand, selectively, and
 * `supabase_migrations.schema_migrations` was completely empty, so nothing
 * recorded what was live. Nothing failed loudly: /api/settings/sources was
 * querying a table that did not exist and the only symptom was a 500 nobody was
 * looking at. The tracking table has since been backfilled with all 28
 * migrations, which is what makes this check meaningful.
 *
 * Read-only by design. It never applies anything: a CI job with the authority
 * to reshape production on a schedule is a worse problem than the one it
 * solves. It tells you, and a human runs `supabase db push`.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/check-migrations.mjs
 *   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/check-migrations.mjs --json
 *
 * Exit codes: 0 in sync, 1 drift found, 2 could not check (missing token,
 * network, bad response). 2 is deliberately distinct from 1 so a scheduled job
 * can tell "your database is wrong" from "I could not look".
 */

import './probe-env.mjs'
import { readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** The project ref: SUPABASE_PROJECT_REF, or the subdomain of a *.supabase.co URL in the env. */
export function projectRefFrom(env) {
  if (env.SUPABASE_PROJECT_REF) return env.SUPABASE_PROJECT_REF
  const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL
  try {
    const host = new URL(url).hostname
    return host.endsWith('.supabase.co') ? host.split('.')[0] : undefined
  } catch {
    return undefined
  }
}

const PROJECT_REF = projectRefFrom(process.env)
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN
const JSON_OUT = process.argv.includes('--json')

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations')

/** Migration filenames are `<version>_<name>.sql`; the version is the sort key. */
export function localMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => ({
      version: f.split('_')[0],
      name: f.replace(/^\d+_/, '').replace(/\.sql$/, ''),
      file: f,
      path: join(MIGRATIONS_DIR, f),
    }))
    .sort((a, b) => a.version.localeCompare(b.version))
}

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
    signal: AbortSignal.timeout(30_000),
  })

  if (!res.ok) {
    throw new Error(`Supabase API returned ${res.status}: ${(await res.text()).slice(0, 300)}`)
  }

  const rows = await res.json()
  if (!Array.isArray(rows)) {
    throw new Error(`Unexpected response shape: ${JSON.stringify(rows).slice(0, 300)}`)
  }
  return rows
}

async function remoteMigrations() {
  return query('select version, name from supabase_migrations.schema_migrations order by version;')
}

// ---------------------------------------------------------------------------
// Schema-level verification.
//
// The version check above only compares filenames against
// supabase_migrations.schema_migrations, which is a record of what someone
// *said* was applied. On 31 Aug 2026 that record lied: the 30 Aug backfill
// inserted all 28 rows without verifying any of them, and one of those rows,
// 20260809_voice_generation_config, described SQL that had never run. So
// voice_profiles had no `generation` column and none of its four nj_* RPCs
// existed, while this check reported "In sync: 28 migrations, all applied".
//
// The cost was silent. VOICE_COLUMNS in apps/web/lib/voice.ts names
// `generation`, so every getVoiceProfile select failed, every user with a
// trained voice was quietly served the house voice, and the settings editor
// showed them an empty form. Nothing 500ed and nothing was logged where anyone
// looked.
//
// So the tracking table is no longer trusted on its own: the objects the
// migrations create are read back out of the live catalogue. A row saying a
// migration ran is a claim; a column that exists is evidence.
// ---------------------------------------------------------------------------

/** Comments carry example SQL, so they are stripped before anything is parsed. */
function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
}

/**
 * The tables, columns and functions a migration file creates.
 *
 * Deliberately conservative: only the unambiguous forms are matched, because a
 * false alarm in a daily job trains people to ignore it. Missing an object is
 * the acceptable failure here — this check runs alongside the version check,
 * not instead of it.
 *
 * Safe to compare by name alone because no migration in this repo drops or
 * renames a table or column, and the one dropped function
 * (claim_refine, in 20260822_refine_daily_cap) is recreated with a new
 * signature in the same file.
 */
export function expectedObjects(files) {
  const tables = new Map()
  const columns = new Map()
  const functions = new Map()

  for (const { file, path } of files) {
    const sql = stripComments(readFileSync(path, 'utf8'))

    for (const m of sql.matchAll(
      /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?/gi
    )) {
      if (!tables.has(m[1].toLowerCase())) tables.set(m[1].toLowerCase(), file)
    }

    for (const m of sql.matchAll(
      /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?([a-z_][a-z0-9_]*)"?/gi
    )) {
      if (!functions.has(m[1].toLowerCase())) functions.set(m[1].toLowerCase(), file)
    }

    // `alter table X` opens a statement that can carry several `add column`
    // clauses, so each alter is sliced up to its terminating semicolon and the
    // columns inside are attributed to that table. Function bodies are skipped:
    // a $$ ... $$ block can contain its own alter statements.
    const withoutBodies = sql.replace(/\$\$[\s\S]*?\$\$/g, ' ')
    for (const m of withoutBodies.matchAll(
      /alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?([\s\S]*?);/gi
    )) {
      const table = m[1].toLowerCase()
      for (const c of m[2].matchAll(
        /add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi
      )) {
        const key = `${table}.${c[1].toLowerCase()}`
        if (!columns.has(key)) columns.set(key, file)
      }
    }
  }

  return { tables, columns, functions }
}

/** Reads the live catalogue and returns the expected objects it does not have. */
async function missingObjects(expected) {
  const [liveTables, liveColumns, liveFunctions] = await Promise.all([
    query("select table_name as n from information_schema.tables where table_schema = 'public';"),
    query(
      "select table_name || '.' || column_name as n from information_schema.columns where table_schema = 'public';"
    ),
    query(
      "select p.proname as n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public';"
    ),
  ])

  const setOf = (rows) => new Set(rows.map((r) => String(r.n).toLowerCase()))
  const live = {
    tables: setOf(liveTables),
    columns: setOf(liveColumns),
    functions: setOf(liveFunctions),
  }

  const missing = []
  for (const [kind, key] of [
    ['table', 'tables'],
    ['column', 'columns'],
    ['function', 'functions'],
  ]) {
    for (const [name, file] of expected[key]) {
      if (!live[key].has(name)) missing.push({ kind, name, file })
    }
  }
  return missing
}

export function migrationReport(local, remote) {
  const remoteVersions = new Set(remote.map((r) => r.version))
  const localVersions = new Set(local.map((m) => m.version))

  const applied = local.filter((m) => remoteVersions.has(m.version))
  const unapplied = local.filter((m) => !remoteVersions.has(m.version))
  const untracked = remote.filter((r) => !localVersions.has(r.version))

  return {
    applied,
    unapplied,
    untracked,
    inSync: unapplied.length === 0 && untracked.length === 0,
  }
}

async function main() {
  if (!PROJECT_REF) {
    console.error('SUPABASE_PROJECT_REF is not set and no *.supabase.co URL is in the environment.')
    process.exit(2)
  }
  if (!TOKEN) {
    console.error('SUPABASE_ACCESS_TOKEN is not set, so the remote state cannot be read.')
    console.error('Create one at https://supabase.com/dashboard/account/tokens')
    process.exit(2)
  }

  const local = localMigrations()

  let remote
  try {
    remote = await remoteMigrations()
  } catch (err) {
    console.error(`Could not read remote migrations: ${err.message}`)
    process.exit(2)
  }

  const { applied, unapplied, untracked } = migrationReport(local, remote)

  // Read back objects promised by migrations recorded as applied. Objects from
  // pending local migrations are absent by definition and belong in the
  // unapplied report below, not in the stronger "tracking record lied" report.
  let missing
  try {
    missing = await missingObjects(expectedObjects(applied))
  } catch (err) {
    console.error(`Could not read the live schema: ${err.message}`)
    process.exit(2)
  }

  const inSync = unapplied.length === 0 && untracked.length === 0 && missing.length === 0

  if (JSON_OUT) {
    console.log(
      JSON.stringify(
        {
          inSync,
          unapplied,
          untracked,
          missing,
          localCount: local.length,
          remoteCount: remote.length,
        },
        null,
        2
      )
    )
    process.exit(inSync ? 0 : 1)
  }

  if (inSync) {
    console.log(
      `In sync: ${local.length} migrations applied to ${PROJECT_REF}, and every table, column and function they create is present.`
    )
    process.exit(0)
  }

  if (missing.length) {
    console.error(
      `\n${missing.length} object(s) a migration should have created are MISSING from ${PROJECT_REF}:`
    )
    for (const m of missing) console.error(`  ${m.kind} ${m.name}  (${m.file})`)
    console.error(
      '\nThese migrations are recorded as applied but their SQL did not take effect.\n' +
        'Re-run the named files against production, then read the schema back to confirm.'
    )
  }

  if (unapplied.length) {
    console.error(
      `\n${unapplied.length} migration(s) in the repo but NOT applied to ${PROJECT_REF}:`
    )
    for (const m of unapplied) console.error(`  ${m.file}`)
    console.error('\nApply them with:  supabase db push')
  }

  if (untracked.length) {
    // The database knows about something the repo does not. Usually a migration
    // applied by hand and never committed, which is how the repo stops being
    // the description of production.
    console.error(
      `\n${untracked.length} migration(s) applied to ${PROJECT_REF} but NOT in the repo:`
    )
    for (const r of untracked) console.error(`  ${r.version}_${r.name ?? '(unnamed)'}`)
    console.error(
      '\nSomeone changed production without committing it. Get the SQL into supabase/migrations/.'
    )
  }

  process.exit(1)
}

// Guarded so the parser above can be imported by tests without the check
// firing (and calling process.exit) on import.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
