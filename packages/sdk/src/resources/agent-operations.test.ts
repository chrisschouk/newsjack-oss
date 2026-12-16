import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'

describe('AgentOperationsResource', () => {
  it('loads the authoritative operation catalogue from the hosted MCP endpoint', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [
              {
                name: 'list_stories',
                title: 'List Music News Stories',
                description: 'List owned Stories.',
                inputSchema: { type: 'object', properties: {} },
                annotations: { readOnlyHint: true },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const client = new NewsjackClient({ fetch: fetcher })

    const tools = await client.agentOperations.list()

    expect(tools.map((tool) => tool.name)).toEqual(['list_stories'])
    expect(fetcher).toHaveBeenCalledOnce()
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://newsjack.cc/api/mcp')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toMatchObject({ method: 'tools/list' })
  })

  it('invokes a hosted Agent Operation and preserves structured evidence', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            content: [{ type: 'text', text: 'One Story found.' }],
            structuredContent: { stories: [{ id: 'story-1' }], count: 1 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const client = new NewsjackClient({ apiKey: 'nj_ak_test', fetch: fetcher })

    const result = await client.agentOperations.invoke('list_stories', { limit: 1 })

    expect(result.structuredContent).toEqual({ stories: [{ id: 'story-1' }], count: 1 })
    const [, init] = fetcher.mock.calls[0]
    expect(JSON.parse(init.body)).toMatchObject({
      method: 'tools/call',
      params: { name: 'list_stories', arguments: { limit: 1 } },
    })
  })

  it('turns JSON-RPC errors into SDK errors', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          error: { code: -32601, message: 'Unknown operation' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    const client = new NewsjackClient({ fetch: fetcher })

    await expect(client.agentOperations.invoke('missing_operation', {})).rejects.toMatchObject<
      Partial<NewsjackApiError>
    >({
      code: 'MCP_-32601',
      message: 'Unknown operation',
    })
  })
})
