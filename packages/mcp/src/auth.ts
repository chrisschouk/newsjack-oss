import fs from 'node:fs'
import path from 'node:path'

export interface ResolvedAuth {
  apiKey?: string
  baseUrl: string
}

const DEFAULT_API_BASE = 'https://newsjack.cc/api'

/**
 * Parses simple KEY=VALUE format from env file content.
 */
function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx !== -1) {
      const key = trimmed.slice(0, idx).trim()
      let val = trimmed.slice(idx + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      result[key] = val
    }
  }
  return result
}

function resolveBaseUrl(explicit?: string, fileEnv?: Record<string, string>): string {
  return explicit || fileEnv?.NEWSJACK_API_BASE || process.env.NEWSJACK_API_BASE || DEFAULT_API_BASE
}

function candidateEnvFiles(): string[] {
  return [
    process.env.NEWSJACK_ENV_FILE,
    path.join(process.cwd(), '.env'),
    path.join(process.cwd(), '.env.local'),
  ].filter((candidate): candidate is string => Boolean(candidate && fs.existsSync(candidate)))
}

function readEnvironmentFile(file: string): Record<string, string> | null {
  try {
    return parseEnvContent(fs.readFileSync(file, 'utf-8'))
  } catch {
    return null
  }
}

/**
 * Resolve NewsJack authentication and base URL from CLI flags, process.env, and local env files.
 */
export function resolveAuth(options: { apiKey?: string; baseUrl?: string } = {}): ResolvedAuth {
  const directKey = options.apiKey || process.env.NEWSJACK_API_KEY
  if (directKey) {
    return {
      apiKey: directKey,
      baseUrl: resolveBaseUrl(options.baseUrl),
    }
  }

  for (const file of candidateEnvFiles()) {
    const fileEnv = readEnvironmentFile(file)
    if (!fileEnv?.NEWSJACK_API_KEY) continue
    return {
      apiKey: fileEnv.NEWSJACK_API_KEY,
      baseUrl: resolveBaseUrl(options.baseUrl, fileEnv),
    }
  }

  return { apiKey: undefined, baseUrl: resolveBaseUrl(options.baseUrl) }
}
