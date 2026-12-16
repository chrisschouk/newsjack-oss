import { describe, it, expect, vi, afterEach } from 'vitest'
import { GET } from './route'

async function callGet(authHeader: string | null) {
  const headers = new Headers()
  if (authHeader) headers.set('authorization', authHeader)
  return GET(new Request('http://localhost/api/engine/community', { method: 'GET', headers }))
}

describe('GET /api/engine/community', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('returns 401 without the correct cron secret in production', async () => {
    vi.stubEnv('CRON_SECRET', 'sekret')
    vi.stubEnv('NODE_ENV', 'production')
    const res = await callGet('Bearer wrong')
    expect(res.status).toBe(401)
  })

  it('returns 500 not 401 when supabase env is missing and the secret is valid', async () => {
    vi.stubEnv('CRON_SECRET', 'sekret')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    const res = await callGet('Bearer sekret')
    expect(res.status).toBe(500)
  })
})