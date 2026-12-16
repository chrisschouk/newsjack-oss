import { describe, expect, it } from 'vitest'
import { NewsjackApiError } from './errors'

describe('NewsjackApiError', () => {
  it('constructs an instance with default retryable status for 429 and 503', () => {
    const error503 = new NewsjackApiError({
      status: 503,
      code: 'PROVIDER_DOWN',
      message: 'AI Provider is down',
    })
    expect(error503.isRetryable).toBe(true)

    const error400 = new NewsjackApiError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Missing storyId',
    })
    expect(error400.isRetryable).toBe(false)
  })

  it('parses structured JSON error responses correctly via fromResponse', async () => {
    const response = new Response(
      JSON.stringify({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests',
        },
        providerReason: 'openrouter_quota',
        logDetail: 'Details in server log',
      }),
      { status: 429, headers: { 'Content-Type': 'application/json' } }
    )

    const error = await NewsjackApiError.fromResponse(response)
    expect(error.status).toBe(429)
    expect(error.code).toBe('RATE_LIMIT_EXCEEDED')
    expect(error.message).toBe('Too many requests')
    expect(error.providerReason).toBe('openrouter_quota')
    expect(error.logDetail).toBe('Details in server log')
    expect(error.isRetryable).toBe(true)
  })

  it('handles plain text error bodies gracefully', async () => {
    const response = new Response('Internal Server Error', {
      status: 500,
      headers: { 'Content-Type': 'text/plain' },
    })

    const error = await NewsjackApiError.fromResponse(response)
    expect(error.status).toBe(500)
    expect(error.code).toBe('HTTP_500')
    expect(error.message).toBe('Internal Server Error')
  })
})
