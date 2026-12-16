/**
 * Scheduler for self-hosted NewsJack.
 *
 * On Vercel the platform calls each route in apps/web/vercel.json on its
 * schedule. Here this loop does the same: once a minute it works out which
 * jobs are due (UTC) and calls them on the app with the CRON_SECRET bearer
 * token the routes already require. A job still running from its last turn is
 * not started again.
 *
 *   APP_URL      where the app answers inside the stack (default http://app:3000)
 *   CRON_SECRET  the same secret the app has
 *   CRON_SKIP    comma-separated path prefixes not to run
 *   CRON_CONFIG  path to vercel.json (default: next to this file)
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { isDue, loadJobs } from './cron-schedule.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const appUrl = (process.env.APP_URL || 'http://app:3000').replace(/\/+$/, '')
const secret = process.env.CRON_SECRET?.trim()
const configPath = process.env.CRON_CONFIG || path.join(here, 'vercel.json')
const TIMEOUT_MS = 10 * 60 * 1000

if (!secret) {
  console.error('[cron] CRON_SECRET is not set, so every job would be refused. Stopping.')
  process.exit(1)
}

const jobs = loadJobs(JSON.parse(readFileSync(configPath, 'utf8')), process.env.CRON_SKIP)
const running = new Set()

async function run(job) {
  if (running.has(job.path)) {
    console.log(`[cron] ${job.path} is still running from last time, skipped`)
    return
  }
  running.add(job.path)
  const started = Date.now()
  try {
    const response = await fetch(`${appUrl}${job.path}`, {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    console.log(`[cron] ${job.path} -> ${response.status} in ${seconds}s`)
  } catch (error) {
    console.error(`[cron] ${job.path} failed: ${error instanceof Error ? error.message : error}`)
  } finally {
    running.delete(job.path)
  }
}

function tick() {
  const now = new Date()
  for (const job of jobs) if (isDue(job.schedule, now)) void run(job)
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 500)
}

console.log(`[cron] ${jobs.length} jobs against ${appUrl} (times are UTC):`)
for (const job of jobs) console.log(`[cron]   ${job.expression.padEnd(18)} ${job.path}`)
for (const job of jobs.filter((entry) =>
  process.env.CRON_RUN_ON_START?.split(',').includes(entry.path)
))
  void run(job)
setTimeout(tick, 60_000 - (Date.now() % 60_000) + 500)
