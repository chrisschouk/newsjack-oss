import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MCP_TOOLS, getToolByName } from './tools-registry'
import { executeMcpRequest, zodToJsonSchema } from './executor'
import { logMcpExecution, getMcpLogs, getMcpAnalytics } from './logger'
import { generateAllToolDocs } from './documentation'
import { AGENT_OPERATION_NAMES } from '@/lib/agent-operations/contract'
import { INDUSTRY_SLUGS } from '@/lib/domain/industries'

describe('MCP Tools Registry & Store Review Compliance', () => {
  it('registers all 21 core tools for full feature parity', () => {
    expect(MCP_TOOLS.map((tool) => tool.name)).toEqual(AGENT_OPERATION_NAMES)
  })

  it('enforces store review guidelines on tool names and formats', () => {
    for (const tool of MCP_TOOLS) {
      // Name length must be <= 64 characters (Anthropic & OpenAI criteria)
      expect(tool.name.length).toBeLessThanOrEqual(64)
      // Tool name must match snake_case pattern
      expect(tool.name).toMatch(/^[a-z][a-z0-9_]*$/)
      // Title must be present
      expect(tool.title).toBeTruthy()
      // Description must be meaningful and not empty
      expect(tool.description.length).toBeGreaterThan(20)

      // Descriptions must not contain prompt-hijacking imperatives
      const descLower = tool.description.toLowerCase()
      expect(descLower).not.toContain('you must always')
      expect(descLower).not.toContain('ignore previous instructions')
      expect(descLower).not.toContain('pretend you are')
    }
  })

  it('includes required store review annotations for auto-permissions and safety', () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.annotations).toBeDefined()
      expect(typeof tool.annotations.title).toBe('string')
      expect(typeof tool.annotations.readOnlyHint).toBe('boolean')
      expect(typeof tool.annotations.destructiveHint).toBe('boolean')
      expect(typeof tool.annotations.idempotentHint).toBe('boolean')
      expect(typeof tool.annotations.openWorldHint).toBe('boolean')

      // Destructive tools must not be marked readOnly
      if (tool.annotations.destructiveHint) {
        expect(tool.annotations.readOnlyHint).toBe(false)
      }
    }
  })

  it('converts Zod schemas to valid JSON Schemas with parameter descriptions', () => {
    const listStoriesTool = getToolByName('list_stories')
    expect(listStoriesTool).toBeDefined()

    const jsonSchema = zodToJsonSchema(listStoriesTool!.inputSchema)
    expect(jsonSchema.type).toBe('object')
    expect(jsonSchema.properties).toBeDefined()
    expect(jsonSchema.properties.limit).toBeDefined()
    expect(jsonSchema.properties.limit.description).toBeTruthy()
    expect(jsonSchema.properties.sort_by).toBeDefined()
    expect(jsonSchema.properties.sort_by.enum).toEqual(['relevance', 'recency'])
  })

  it('names every industry slug the list_stories category filter matches', () => {
    const schema = zodToJsonSchema(getToolByName('list_stories')!.inputSchema)
    for (const slug of INDUSTRY_SLUGS) {
      expect(schema.properties.category.description).toContain(slug)
    }
  })

  it('points each overlapping tool at its sibling', () => {
    const pairs: Array<[string, string]> = [
      ['generate_post', 'generate_post_dry_run'],
      ['generate_post_dry_run', 'generate_post'],
      ['toggle_source', 'disable_global_source'],
      ['disable_global_source', 'toggle_source'],
      ['enable_global_source', 'toggle_source'],
    ]
    for (const [tool, sibling] of pairs) {
      expect(getToolByName(tool as never)!.description, tool).toContain(sibling)
    }
  })

  it('marks export_to_tap destructive because campaign_id overwrites a TAP campaign goal', () => {
    const tool = getToolByName('export_to_tap')!
    expect(tool.annotations).toMatchObject({ destructiveHint: true, readOnlyHint: false })
    expect(tool.description).toContain('overwrites')
  })

  it('documents every parameter of the tools Glama rated below A', () => {
    for (const name of ['list_stories', 'list_scheduled', 'export_to_tap', 'cancel_scheduled']) {
      const schema = zodToJsonSchema(getToolByName(name as never)!.inputSchema)
      for (const [key, property] of Object.entries(schema.properties)) {
        expect(property.description?.length ?? 0, `${name}.${key}`).toBeGreaterThan(30)
      }
    }
  })
})

describe('MCP Protocol JSON-RPC Executor', () => {
  // Some cases below assert the no-credentials path. Without this the result
  // depends on whether the shell happened to export Supabase keys, so the same
  // commit passes in CI and fails locally after `source .env`.
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const mockContext = {
    userId: '00000000-0000-0000-0000-000000000001',
    authType: 'api_key' as const,
    scopes: [
      'read:stories',
      'generate:posts',
      'roast:posts',
      'manage:sources',
      'manage:schedule',
      'read:voice',
      'manage:voice',
    ],
  }

  it('handles initialize request according to MCP 2024-11-05 specification', async () => {
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
    })

    expect(res.jsonrpc).toBe('2.0')
    expect(res.id).toBe(1)
    expect(res.result).toBeDefined()
    expect(res.result.protocolVersion).toBe('2024-11-05')
    expect(res.result.serverInfo.name).toBe('newsjack-mcp')
    expect(res.result.capabilities.tools).toBeDefined()
    expect(res.result.capabilities).toEqual({ tools: { listChanged: false } })
  })

  it('handles ping request', async () => {
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 'ping_1',
      method: 'ping',
    })

    expect(res.jsonrpc).toBe('2.0')
    expect(res.id).toBe('ping_1')
    expect(res.result).toEqual({})
  })

  it('handles tools/list request returning all 21 tools with annotations', async () => {
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
    })

    expect(res.result.tools).toHaveLength(21)
    const storyTool = res.result.tools.find((t: any) => t.name === 'list_stories')
    expect(storyTool).toBeDefined()
    expect(storyTool.annotations.readOnlyHint).toBe(true)
  })

  it('offloads non-core tool schemas when NEWSJACK_MCP_CORE_TOOLS_ONLY=1', async () => {
    vi.stubEnv('NEWSJACK_MCP_CORE_TOOLS_ONLY', '1')
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 'core_only',
      method: 'tools/list',
    })
    expect(res.result.tools).toHaveLength(21)
    const core = res.result.tools.find((t: any) => t.name === 'list_stories')
    const offloaded = res.result.tools.find((t: any) => t.name === 'add_source')
    expect(Object.keys(core.inputSchema.properties).length).toBeGreaterThan(0)
    expect(offloaded.inputSchema.properties).toEqual({})
    expect(offloaded.description).toMatch(/Params:/)
  })

  it('does not fabricate Stories when the Story store is unavailable', async () => {
    // "Unavailable" is the fact under test, so state it rather than inheriting
    // it from the environment. The store treats either value as absent.
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

    const res = await executeMcpRequest(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'list_stories',
          arguments: { limit: 5, min_relevance: 0.3 },
        },
      },
      mockContext
    )

    expect(res.result).toBeDefined()
    expect(res.result.isError).toBe(true)
    expect(res.result.content[0].text).toContain('Failed to list Stories')
    expect(JSON.stringify(res.result)).not.toContain('story_sample_1')
  })

  it('reports observed service health without inventing an operational state', async () => {
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'get_service_health',
        arguments: {},
      },
    })

    expect(res.result.isError).toBeFalsy()
    expect(['ok', 'degraded', 'down', 'unknown']).toContain(res.result.structuredContent.status)
    expect(res.result.structuredContent).not.toHaveProperty('scanner', 'active')
  })

  it('returns TAP acknowledgement evidence after exporting a Jack', async () => {
    vi.stubEnv('TAP_API_KEY', 'tap_ak_test')
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ campaign: { id: 'campaign-1' } }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ campaign: { id: 'campaign-1', goal: 'stored' } }))
    vi.stubGlobal('fetch', fetcher)

    try {
      const res = await executeMcpRequest(
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'export_to_tap',
            arguments: {
              content:
                'Streaming royalty update: Why independent artists win with direct fan models.',
              platform: 'linkedin',
              title: 'Royalty News Breakdown',
            },
          },
        },
        mockContext
      )

      expect(res.result.isError).toBeFalsy()
      expect(res.result.structuredContent.receipt).toMatchObject({
        campaignId: 'campaign-1',
        created: true,
      })
      expect(fetcher).toHaveBeenCalledTimes(2)
    } finally {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
    }
  })

  it('returns structured validation error for invalid tool arguments', async () => {
    const res = await executeMcpRequest(
      {
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'list_stories',
          arguments: { limit: -5 }, // Invalid limit
        },
      },
      mockContext
    )

    expect(res.result.isError).toBe(true)
    expect(res.result.content[0].text).toContain('Invalid arguments')
  })

  it('enforces the scopes declared by the Agent Operation contract', async () => {
    const res = await executeMcpRequest(
      {
        jsonrpc: '2.0',
        id: 61,
        method: 'tools/call',
        params: {
          name: 'add_source',
          arguments: {
            name: 'Example',
            url: 'https://example.com/feed.xml',
            industry_slug: 'music',
          },
        },
      },
      {
        ...mockContext,
        scopes: ['read:stories'],
      }
    )

    expect(res.result.isError).toBe(true)
    expect(res.result.content[0].text).toContain('requires manage:sources')
  })

  it('returns -32601 error for unknown tool call', async () => {
    const res = await executeMcpRequest(
      {
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'non_existent_tool',
          arguments: {},
        },
      },
      mockContext
    )

    expect(res.error).toBeDefined()
    expect(res.error?.code).toBe(-32601)
  })

  it('returns -32601 error for unknown JSON-RPC method', async () => {
    const res = await executeMcpRequest({
      jsonrpc: '2.0',
      id: 8,
      method: 'custom/unknown',
    })

    expect(res.error?.code).toBe(-32601)
  })

  it('does not advertise or fabricate unsupported prompt and resource surfaces', async () => {
    const [prompts, resources] = await Promise.all([
      executeMcpRequest({ jsonrpc: '2.0', id: 9, method: 'prompts/list' }),
      executeMcpRequest({ jsonrpc: '2.0', id: 10, method: 'resources/list' }),
    ])

    expect(prompts.error?.code).toBe(-32601)
    expect(resources.error?.code).toBe(-32601)
  })
})

describe('MCP Execution Telemetry & Analytics', () => {
  it('logs executions and computes aggregate analytics', async () => {
    await logMcpExecution({
      userId: 'test_user_analytics',
      toolName: 'list_stories',
      authType: 'api_key',
      durationMs: 45,
      status: 'success',
    })

    await logMcpExecution({
      userId: 'test_user_analytics',
      toolName: 'generate_post',
      authType: 'oauth',
      durationMs: 320,
      status: 'success',
    })

    const logs = await getMcpLogs({ userId: 'test_user_analytics' })
    expect(logs.length).toBeGreaterThanOrEqual(2)

    const analytics = await getMcpAnalytics('test_user_analytics')
    expect(analytics.totalCalls).toBeGreaterThanOrEqual(2)
    expect(analytics.successRate).toBeGreaterThan(0)
    expect(analytics.topTools.length).toBeGreaterThan(0)
  })
})

describe('MCP Self-Contained Documentation Generator', () => {
  it('generates rich documentation blocks for all tools', () => {
    const docs = generateAllToolDocs()
    expect(docs.length).toBe(21)

    const doc = docs.find((d) => d.name === 'generate_post')
    expect(doc).toBeDefined()
    expect(doc!.parameters.length).toBeGreaterThan(0)
    expect(doc!.exampleCall.method).toBe('tools/call')
    expect(doc!.exampleCall.params.name).toBe('generate_post')
    expect(doc!.errorScenarios.length).toBeGreaterThan(0)
  })
})
