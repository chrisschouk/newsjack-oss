import { describe, expect, it, vi } from 'vitest'
import { NewsjackClient } from '@totalaudiopromo/newsjack-sdk'
import {
  createNewsjackMcpServer,
  invokeHostedAgentOperation,
  listHostedAgentOperations,
} from './server'

describe('createNewsjackMcpServer', () => {
  it('creates an MCP server instance with tool handlers attached', () => {
    const serverInstance = createNewsjackMcpServer({
      apiKey: 'nj_ak_test',
      baseUrl: 'http://localhost:3000/api',
    })

    expect(serverInstance.server).toBeDefined()
    expect(serverInstance.client).toBeDefined()
    expect(typeof serverInstance.startStdio).toBe('function')
  })

  it('loads operation definitions from hosted NewsJack', async () => {
    const list = vi.fn().mockResolvedValue([
      {
        name: 'list_stories',
        description: 'List owned Stories.',
        inputSchema: { type: 'object', properties: {} },
      },
    ])
    const client = { agentOperations: { list } } as unknown as NewsjackClient

    const tools = await listHostedAgentOperations(client)

    expect(tools.map((tool) => tool.name)).toEqual(['list_stories'])
    expect(list).toHaveBeenCalledOnce()
  })

  it('forwards calls and returns hosted structured evidence unchanged', async () => {
    const invoke = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'Post scheduled.' }],
      structuredContent: { post: { id: 'post-1', status: 'scheduled' } },
    })
    const client = { agentOperations: { invoke } } as unknown as NewsjackClient

    const result = await invokeHostedAgentOperation(client, 'schedule_post', {
      content_id: 'post-1',
      scheduled_for: '2026-09-05T09:00:00Z',
    })

    expect(result.structuredContent).toEqual({
      post: { id: 'post-1', status: 'scheduled' },
    })
    expect(invoke).toHaveBeenCalledWith('schedule_post', {
      content_id: 'post-1',
      scheduled_for: '2026-09-05T09:00:00Z',
    })
  })
})
