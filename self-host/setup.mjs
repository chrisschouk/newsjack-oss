#!/usr/bin/env node
/**
 * Writes self-host/.env from .env.example and fills in every secret the stack
 * generates for itself: the database password, the JWT secret and the two
 * Supabase keys signed with it, the cron secret and the token keys.
 *
 *   node self-host/setup.mjs
 *
 * Run it again at any time: values already in .env are kept, only blanks are
 * filled. No dependencies beyond Node 20.
 */
import { createHmac, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const envPath = path.join(here, '.env')
const examplePath = path.join(here, '.env.example')
const TEN_YEARS = 10 * 365 * 24 * 60 * 60

const base64url = (input) => Buffer.from(input).toString('base64url')

export function signJwt(payload, secret) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = base64url(JSON.stringify(payload))
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${signature}`
}

function supabaseKey(role, secret) {
  const iat = Math.floor(Date.now() / 1000)
  return signJwt({ role, iss: 'supabase', iat, exp: iat + TEN_YEARS }, secret)
}

const generators = {
  POSTGRES_PASSWORD: () => randomBytes(24).toString('hex'),
  JWT_SECRET: () => randomBytes(32).toString('hex'),
  ANON_KEY: (values) => supabaseKey('anon', values.JWT_SECRET),
  SERVICE_ROLE_KEY: (values) => supabaseKey('service_role', values.JWT_SECRET),
  CRON_SECRET: () => randomBytes(24).toString('hex'),
  EMAIL_UNSUBSCRIBE_SECRET: () => randomBytes(24).toString('hex'),
  SOCIAL_TOKEN_KEY: () => randomBytes(32).toString('base64'),
}

function readValues(text) {
  const values = {}
  for (const line of text.split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (match) values[match[1]] = match[2].trim()
  }
  return values
}

function fill(text) {
  const values = readValues(text)
  const filled = []
  for (const [key, generate] of Object.entries(generators)) {
    if (values[key]) continue
    values[key] = generate(values)
    filled.push(key)
  }
  const output = text.replace(/^([A-Z0-9_]+)=(.*)$/gm, (line, key) =>
    filled.includes(key) ? `${key}=${values[key]}` : line
  )
  return { output, filled, values }
}

function main() {
  const fresh = !existsSync(envPath)
  const source = readFileSync(fresh ? examplePath : envPath, 'utf8')
  const { output, filled, values } = fill(source)
  writeFileSync(envPath, output, { mode: 0o600 })
  console.log(fresh ? 'Wrote self-host/.env' : 'Updated self-host/.env')
  if (filled.length) console.log(`Generated: ${filled.join(', ')}`)
  const missing = ['OWNER_EMAIL', 'OPENROUTER_API_KEY', 'RESEND_API_KEY'].filter(
    (key) => !values[key]
  )
  if (missing.length) console.log(`Now set ${missing.join(', ')} in self-host/.env`)
  else console.log('Ready: docker compose -f self-host/docker-compose.yml up -d --build')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
