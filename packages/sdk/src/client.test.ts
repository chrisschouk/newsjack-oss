import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from './client'
import { NewsjackApiError } from './errors'

describe('NewsjackClient', () => {
  it('initializes with default base URL when options are omitted', () => {
    const client = new NewsjackClient()
    expect(client.baseUrl).toBe('https://newsjack.cc/api')
    expect(client.timeout).toBe(30000)
  })

  it('normalizes custom baseUrl by stripping trailing slashes', () => {
    const client = new NewsjackClient({ baseUrl: 'http://localhost:3000/api///' })
    expect(client.baseUrl).toBe('http://localhost:3000/api')
  })

  it('sets authorization headers when apiKey is supplied', async () => {
    let capturedHeaders: Headers | null = null
    const mockFetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
      capturedHeaders = new Headers(init.headers)
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            content: [],
            structuredContent: {
              service: 'newsjack-ai',
              status: 'ok',
              timestamp: '2026-09-04T00:00:00.000Z',
              models: ['model'],
              hasFallback: false,
              probed: false,
            },
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    })

    const client = new NewsjackClient({
      apiKey: 'nj_ak_demo',
      fetch: mockFetch,
    })

    await client.health.check()

    expect(mockFetch).toHaveBeenCalledOnce()
    expect(capturedHeaders?.get('Authorization')).toBe('Bearer nj_ak_demo')
    expect(capturedHeaders?.get('X-API-Key')).toBe('nj_ak_demo')
    expect(capturedHeaders?.get('Accept')).toBe('application/json')
  })

  it('prefers authToken over apiKey when both are supplied', async () => {
    let capturedHeaders: Headers | null = null
    const mockFetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
      capturedHeaders = new Headers(init.headers)
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            content: [],
            structuredContent: {
              service: 'newsjack-ai',
              status: 'ok',
              timestamp: '2026-09-04T00:00:00.000Z',
              models: ['model'],
              hasFallback: false,
              probed: false,
            },
          },
        }),
        { status: 200 }
      )
    })

    const client = new NewsjackClient({
      apiKey: 'nj_ak_key',
      authToken: 'oauth_jwt_token_abc',
      fetch: mockFetch,
    })

    await client.health.check()
    expect(capturedHeaders?.get('Authorization')).toBe('Bearer oauth_jwt_token_abc')
  })

  it('throws NewsjackApiError on non-2xx responses', async () => {
    const mockFetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid API Key' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    })

    const client = new NewsjackClient({ fetch: mockFetch })

    await expect(client.health.check()).rejects.toThrow(NewsjackApiError)
    try {
      await client.health.check()
    } catch (err: any) {
      expect(err).toBeInstanceOf(NewsjackApiError)
      expect(err.status).toBe(401)
      expect(err.code).toBe('UNAUTHORIZED')
      expect(err.message).toBe('Invalid API Key')
      expect(err.isRetryable).toBe(false)
    }
  })

  it('handles timeout correctly by throwing REQUEST_TIMEOUT error', async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
      // Simulate abort
      const error = new Error('The operation was aborted')
      error.name = 'AbortError'
      throw error
    })

    const client = new NewsjackClient({ timeout: 100, fetch: mockFetch })
    await expect(client.health.check()).rejects.toThrow('timed out after 100ms')
  })
})
