#!/usr/bin/env node
/**
 * Does every cron endpoint actually have a schedule?
 *
 * Why this exists. `/api/cron/scheduler` existed for weeks and was never listed
 * in `apps/web/vercel.json`, so in production no scheduled post ever left the
 * `scheduled` status. The route was written, reviewed, tested and deployed. It
 * simply never ran, and nothing said so: a cron that is not scheduled produces
 * no logs, no errors and no rows, which is indistinguishable from a quiet week.
 *
 * The inverse rots too. A schedule pointing at a route that has been renamed or
 * deleted fires into a 404 every interval, equally silently.
 *
 * Writing a route under app/api/cron/ is a statement that it should run on a
 * timer. This makes that statement checkable.
 *
 * Node built-ins only.
 */

import { readFile, readdir, access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..'))
const WEB = join(ROOT, 'apps', 'web')

export const meta = {
  id: 'crons-scheduled',
  question: 'Does every cron route have a schedule, and does every schedule have a route?',
  reads: 'apps/web/vercel.json and the app router tree',
  cost: 'cheap',
}

/** Every route.ts under a directory, as an app-router path. */
async function routesUnder(relDir) {
  const found = []
  async function walk(dir, segments) {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), [...segments, entry.name])
      } else if (entry.name === 'route.ts' || entry.name === 'route.tsx') {
        found.push('/' + segments.join('/'))
      }
    }
  }
  await walk(join(WEB, relDir), relDir.replace(/^app\//, '').split('/'))
  return found
}

const routeExists = async (path) => {
  for (const ext of ['ts', 'tsx']) {
    try {
      await access(join(WEB, 'app', `${path.replace(/^\//, '')}`, `route.${ext}`))
      return true
    } catch {
      /* try the next extension */
    }
  }
  return false
}

export async function run() {
  const vercel = JSON.parse(await readFile(join(WEB, 'vercel.json'), 'utf8'))
  const scheduled = (vercel.crons ?? []).map((c) => ({
    path: c.path.split('?')[0],
    raw: c.path,
    schedule: c.schedule,
  }))

  const cronRoutes = await routesUnder('app/api/cron')
  const problems = []

  // A route under app/api/cron/ that nothing schedules will never run.
  for (const route of cronRoutes) {
    if (!scheduled.some((s) => s.path === route)) {
      problems.push(`${route} is a cron route with no schedule in vercel.json, so it never runs`)
    }
  }

  // A schedule pointing nowhere fires into a 404 on every interval.
  for (const entry of scheduled) {
    if (!(await routeExists(entry.path))) {
      problems.push(`vercel.json schedules ${entry.raw} but no route.ts exists for it`)
    }
  }

  const detail = [
    `${scheduled.length} schedule(s), ${cronRoutes.length} route(s) under app/api/cron/`,
    ...scheduled.map((s) => `${s.schedule.padEnd(16)} ${s.raw}`),
  ]

  return problems.length === 0
    ? { ok: true, summary: `every cron route is scheduled and every schedule resolves`, detail }
    : { ok: false, summary: `${problems.length} cron wiring problem(s)`, detail: [...problems, ...detail] }
}
