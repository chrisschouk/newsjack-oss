import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Exercises the real route handler with the auth and executor boundaries
 * mocked, so route wiring is covered without needing live Supabase
 * credentials. This is the layer that carries the WWW-Authenticate header and
 * the tool-result challenge, both of which a host needs before it will offer
 * account linking.
 */

const authenticateMcpRequest = vi.fn()
const executeMcpRequest = vi.fn()

vi.mock('@/lib/mcp/auth', () => ({
  authenticateMcpRequest: (...a: unknown[]) => authenticateMcpRequest(...a),
}))
vi.mock('@/lib/mcp/executor', () => ({
  executeMcpRequest: (...a: unknown[]) => executeMcpRequest(...a),
}))

const { GET, POST } = await import('./route')

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://newsjack.cc/apps/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }) as never
}

beforeEach(() => {
  authenticateMcpRequest.mockReset()
  executeMcpRequest.mockReset()
  authenticateMcpRequest.mockResolvedValue(null)
  executeMcpRequest.mockImplementation(async (request: { method: string }) => {
    if (request.method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'list_stories',
              description: 'List scored stories',
              inputSchema: { type: 'object', properties: {} },
              requiredScopes: ['read:stories'],
            },
          ],
        },
      }
    }
    return { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: 'ok' }] } }
  })
})

describe('GET /apps/mcp', () => {
  it('reports the endpoint and its widget count', async () => {
    const response = await GET()
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.endpoint).toBe('https://newsjack.cc/apps/mcp')
    expect(body.resources).toBeGreaterThan(0)
  })
})

describe('POST /apps/mcp', () => {
  it('answers initialize and advertises resources', async () => {
    const response = await POST(post({ jsonrpc: '2.0', id: 1, method: 'initialize' }))
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.result.capabilities.resources).toBeTruthy()
    expect(response.headers.get('x-mcp-server')).toMatch(/newsjack-apps/)
  })

  it('decorates the tool list from the product executor', async () => {
    const response = await POST(post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))
    const body = await response.json()
    const tool = body.result.tools[0]
    expect(tool._meta.securitySchemes).toEqual([{ type: 'oauth2', scopes: ['read:stories'] }])
    expect(tool._meta.ui.resourceUri).toBe('ui://widget/stories.html')
  })

  it('serves a widget through resources/read', async () => {
    const response = await POST(
      post({
        jsonrpc: '2.0',
        id: 3,
        method: 'resources/read',
        params: { uri: 'ui://widget/stories.html' },
      })
    )
    const body = await response.json()
    expect(body.result.contents[0].text).toMatch(/<!doctype html>/i)
    expect(body.result.contents[0].text).not.toMatch(/__BASE__|__BRIDGE__/)
  })

  it('refuses an unauthenticated tool call with the challenge in both places', async () => {
    const response = await POST(
      post({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'list_stories', arguments: {} },
      })
    )
    const body = await response.json()
    expect(response.status).toBe(401)
    const header = response.headers.get('www-authenticate') ?? ''
    expect(header).toContain('resource_metadata=')
    expect(body.error.data._meta['mcp/www_authenticate'][0]).toContain('resource_metadata=')
    // The executor must never be reached without a token.
    expect(executeMcpRequest).not.toHaveBeenCalled()
  })

  it('lets a public tool through without an account', async () => {
    const response = await POST(
      post({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'get_service_health', arguments: {} },
      })
    )
    expect(response.status).toBe(200)
    expect(executeMcpRequest).toHaveBeenCalled()
  })

  it('relays an authenticated call to the executor', async () => {
    authenticateMcpRequest.mockResolvedValue({
      userId: 'u1',
      authType: 'oauth',
      scopes: ['read:stories'],
    })
    const response = await POST(
      post({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'list_stories', arguments: {} },
      })
    )
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.result.content[0].text).toBe('ok')
    expect(body.result._meta.tool).toBe('list_stories')
  })

  it('turns an executor auth error into a challenge on the result', async () => {
    authenticateMcpRequest.mockResolvedValue({ userId: 'u1', authType: 'oauth', scopes: [] })
    executeMcpRequest.mockResolvedValue({
      jsonrpc: '2.0',
      id: 7,
      error: { code: -32001, message: 'Unauthorized: Missing or invalid API key' },
    })
    const response = await POST(
      post({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'list_stories', arguments: {} },
      })
    )
    const body = await response.json()
    expect(body.result.isError).toBe(true)
    expect(body.result._meta['mcp/www_authenticate'][0]).toContain('resource_metadata=')
  })

  it('rejects malformed JSON without leaking a stack', async () => {
    const response = await POST(
      new Request('https://newsjack.cc/apps/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{not json',
      }) as never
    )
    const body = await response.json()
    expect(response.status).toBe(400)
    expect(body.error.code).toBe(-32700)
  })

  it('returns 204 for the initialized notification', async () => {
    const response = await POST(post({ jsonrpc: '2.0', method: 'notifications/initialized' }))
    expect(response.status).toBe(204)
  })

  it('answers an unknown method', async () => {
    const response = await POST(post({ jsonrpc: '2.0', id: 8, method: 'nope' }))
    const body = await response.json()
    expect(body.error.code).toBe(-32601)
  })
})
