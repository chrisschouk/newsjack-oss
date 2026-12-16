/**
 * The scheduler's cron maths, kept apart from the loop so it can be tested.
 *
 * It reads the same `crons` list Vercel runs from apps/web/vercel.json, so a
 * self-hosted install runs the same jobs at the same times (UTC) as
 * newsjack.cc. Five fields: minute, hour, day of month, month, day of week.
 * Each accepts `*`, a number, a range (`1-5`), a step (`0-30/10`, or an asterisk with a step for "every n") and
 * comma lists of those. Names (MON, JAN) are not supported because nothing in
 * vercel.json uses them.
 */

const FIELD_RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 6],
]

function bounds(range, hasStep, [min, max]) {
  if (range === '*') return [min, max]
  if (range.includes('-')) return range.split('-').map(Number)
  const start = Number(range)
  return [start, hasStep ? max : start]
}

function parsePart(part, limits) {
  const [range, stepText] = part.split('/')
  const step = stepText === undefined ? 1 : Number(stepText)
  const [start, end] = bounds(range, stepText !== undefined, limits)
  const valid =
    [start, end, step].every(Number.isInteger) &&
    step >= 1 &&
    start >= limits[0] &&
    end <= limits[1] &&
    start <= end
  if (!valid) throw new Error(`Cannot read cron field "${part}"`)
  const values = []
  for (let value = start; value <= end; value += step) values.push(value)
  return values
}

export function parseSchedule(expression) {
  const fields = expression.trim().split(/\s+/)
  if (fields.length !== 5) throw new Error(`A cron schedule needs 5 fields: "${expression}"`)
  return fields.map((field, index) => {
    const limits = FIELD_RANGES[index]
    return new Set(field.split(',').flatMap((part) => parsePart(part, limits)))
  })
}

export function isDue(schedule, date) {
  const [minutes, hours, days, months, weekdays] = schedule
  return (
    minutes.has(date.getUTCMinutes()) &&
    hours.has(date.getUTCHours()) &&
    days.has(date.getUTCDate()) &&
    months.has(date.getUTCMonth() + 1) &&
    weekdays.has(date.getUTCDay())
  )
}

/** Jobs from a parsed vercel.json, minus any whose path starts with a skipped prefix. */
export function loadJobs(vercelConfig, skipList = '') {
  const skipped = skipList
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
  return (vercelConfig.crons ?? [])
    .filter((cron) => !skipped.some((prefix) => cron.path.startsWith(prefix)))
    .map((cron) => ({
      path: cron.path,
      expression: cron.schedule,
      schedule: parseSchedule(cron.schedule),
    }))
}
