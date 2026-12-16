import { describe, expect, it, vi } from 'vitest'
import {
  hostedAnnotations,
  hostedOperationTools,
  hostedResultValue,
  invokeHostedOperation,
  listHostedOperations,
  type HostedOperation,
} from './hosted-operations'

function rpc(result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function operation(name: string, readOnlyHint: boolean): HostedOperation {
  return {
    name,
    description: `Operation ${name}`,
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: `Title ${name}`, readOnlyHint, destructiveHint: !readOnlyHint },
  }
}

describe('hosted Agent Operations adapter', () => {
  it('discovers the hosted catalogue instead of declaring a browser subset', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      rpc({
        tools: Array.from({ length: 21 }, (_, index) => operation(`operation_${index}`, true)),
      })
    )
    const signal = new AbortController().signal

    const operations = await listHostedOperations(fetcher, signal)

    expect(operations).toHaveLength(21)
    const [, init] = fetcher.mock.calls[0]
    expect(init.credentials).toBe('same-origin')
    expect(init.signal).toBe(signal)
    expect(JSON.parse(init.body)).toMatchObject({ method: 'tools/list' })
  })

  it('forwards invocations and preserves hosted structured evidence', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      rpc({
        content: [{ type: 'text', text: 'Source added.' }],
        structuredContent: { source: { id: 'source-1' } },
      })
    )

    const result = await invokeHostedOperation(fetcher, 'add_source', {
      name: 'Example',
      url: 'https://example.com/feed.xml',
      industry_slug: 'music',
    })

    expect(result.structuredContent).toEqual({ source: { id: 'source-1' } })
    const [, init] = fetcher.mock.calls[0]
    expect(JSON.parse(init.body)).toMatchObject({
      method: 'tools/call',
      params: {
        name: 'add_source',
        arguments: {
          name: 'Example',
          url: 'https://example.com/feed.xml',
          industry_slug: 'music',
        },
      },
    })
  })

  it('surfaces a JSON-RPC error as a thrown error the agent can read', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          error: { code: -32001, message: 'Unauthorized' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    await expect(listHostedOperations(fetcher)).rejects.toThrow('Unauthorized')
  })
})

describe('hostedAnnotations', () => {
  it('treats anything that writes to the account as consequential', () => {
    expect(hostedAnnotations(operation('schedule_post', false))).toEqual({
      readOnlyHint: false,
      consequentialHint: true,
      untrustedContentHint: true,
    })
  })

  it('marks feed-derived output untrusted but system diagnostics trusted', () => {
    expect(hostedAnnotations(operation('list_stories', true)).untrustedContentHint).toBe(true)
    expect(hostedAnnotations(operation('get_service_health', true))).toEqual({
      readOnlyHint: true,
      consequentialHint: false,
      untrustedContentHint: false,
    })
  })
})

describe('hostedResultValue', () => {
  it('prefers structured content, falls back to text, and throws on isError', () => {
    expect(
      hostedResultValue({
        content: [{ type: 'text', text: 'ignored' }],
        structuredContent: { ok: 1 },
      })
    ).toEqual({ ok: 1 })
    expect(hostedResultValue({ content: [{ type: 'text', text: 'plain' }] })).toBe('plain')
    expect(() =>
      hostedResultValue({ content: [{ type: 'text', text: 'Forbidden' }], isError: true })
    ).toThrow('Forbidden')
  })
})

describe('hostedOperationTools', () => {
  it('builds WebMCP tools that forward with the browser’s signal', async () => {
    const fetcher = vi.fn().mockResolvedValue(rpc({ content: [{ type: 'text', text: 'ok' }] }))
    const [tool] = hostedOperationTools(fetcher, [operation('get_story', true)])
    const signal = new AbortController().signal

    expect(tool.name).toBe('get_story')
    expect(tool.title).toBe('Title get_story')
    expect(await tool.execute({ id: 'x' }, { signal })).toBe('ok')
    expect(fetcher.mock.calls[0][1].signal).toBe(signal)
  })
})
