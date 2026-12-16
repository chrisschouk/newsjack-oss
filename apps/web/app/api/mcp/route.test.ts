import { describe, it, expect, vi, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from './route'

describe('GET /api/mcp', () => {
  it('returns server metadata and tools list', async () => {
    const response = await GET()
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.name).toBe('newsjack-mcp')
    expect(body.version).toBe('0.2.0')
    expect(body.tools_count).toBe(21)
    expect(body.tools).toBeInstanceOf(Array)
    expect(body.tools).toHaveLength(21)
  })
})

describe('POST /api/mcp (JSON-RPC 2.0 Protocol Handler)', () => {
  // The health case below asserts the no-probe path, which depends on there
  // being no Supabase credentials. Restore the real environment afterwards so
  // the stub cannot leak into the cases that follow.
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns 400 for invalid JSON payload', async () => {
    const req = new NextRequest('http://localhost:3000/api/mcp', {
      method: 'POST',
      body: 'invalid-json-content',
    })

    const response = await POST(req)
    expect(response.status).toBe(400)

    const body = await response.json()
    expect(body.error.code).toBe(-32700)
  })

  it('handles initialize request without authentication', async () => {
    const req = new NextRequest('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
      }),
    })

    const response = await POST(req)
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.result.protocolVersion).toBe('2024-11-05')
    expect(body.result.serverInfo.name).toBe('newsjack-mcp')
  })

  it('rejects protected tools/call without authentication with 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'generate_post',
          arguments: { story_id: 'story_1', platform: 'twitter' },
        },
      }),
    })

    const response = await POST(req)
    expect(response.status).toBe(401)

    const body = await response.json()
    expect(body.error.code).toBe(-32001)
  })

  it('allows public tools/call (get_service_health) without authentication', async () => {
    // `unknown` is what health reports when it has no stored probe to read.
    // Pin that condition: with real credentials exported the handler correctly
    // returns a live status instead, and the assertion below would flip.
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

    const req = new NextRequest('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'get_service_health',
          arguments: {},
        },
      }),
    })

    const response = await POST(req)
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.result.isError).toBeFalsy()
    expect(body.result.structuredContent.status).toBe('unknown')
  })

  it('passes an authenticated tools/call to schema validation', async () => {
    const req = new NextRequest('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer nj_ak_test_key_12345',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'list_stories',
          arguments: { limit: 'not-a-number' },
        },
      }),
    })

    const response = await POST(req)
    expect(response.status).toBe(200)

    const body = await response.json()
    expect(body.result).toBeDefined()
    expect(body.result.isError).toBe(true)
    expect(body.result.content[0].text).toContain('Invalid arguments for list_stories')
  })
})
