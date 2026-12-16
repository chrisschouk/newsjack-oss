import { describe, expect, it, vi } from 'vitest'
import type { AppDeps, AppRpcResponse, AppTool, AppToolResult } from './app'
import {
  authChallenge,
  decorateTool,
  handleAppRpc,
  listWidgetResources,
  readWidgetResource,
  widgetUri,
} from './app'
import { CSP, RESOURCE_METADATA_URL, TOOL_UI } from './config'

/**
 * A stand-in for the executor's tool list, shaped like the real one: the app
 * layer reads names and requiredScopes, and must not care about the rest.
 */
const TOOLS: AppTool[] = [
  {
    name: 'list_stories',
    description: 'List scored stories',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'List stories', readOnlyHint: true, destructiveHint: false },
    requiredScopes: ['read:stories'],
  },
  {
    name: 'roast_post',
    description: 'Pressure-test a draft',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Roast post', readOnlyHint: true, destructiveHint: false },
    requiredScopes: ['roast:posts'],
  },
  {
    name: 'schedule_post',
    description: 'Queue a post',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Schedule post', readOnlyHint: false, destructiveHint: false },
    requiredScopes: ['manage:schedule'],
  },
  {
    name: 'get_service_health',
    description: 'Service health',
    inputSchema: { type: 'object', properties: {} },
    requiredScopes: [],
  },
]

function deps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    listTools: async () => TOOLS,
    callTool: async () => ({ content: [{ type: 'text', text: 'ok' }] }),
    ...overrides,
  }
}

async function rpc(method: string, params?: Record<string, unknown>, d: AppDeps = deps()) {
  return (await handleAppRpc({ jsonrpc: '2.0', id: 1, method, params }, d)) as AppRpcResponse
}

function toolsFrom(response: AppRpcResponse): any[] {
  return (response.result as { tools: any[] }).tools
}

function metaOf(tool: any): Record<string, any> {
  return tool._meta
}

describe('initialize', () => {
  it('advertises the widget resources the underlying server lacks', async () => {
    const result = (await rpc('initialize')).result as any
    expect(result.capabilities.tools).toBeTruthy()
    expect(result.capabilities.resources).toBeTruthy()
    expect(result.instructions).toMatch(/NewsJack/)
  })

  it('omits any plan tier from the instructions', async () => {
    const result = (await rpc('initialize')).result as any
    expect(result.instructions).not.toMatch(/\b(Pro|Premium|Agency|Creator|upgrade|£)\b/)
  })
})

describe('tools/list decoration', () => {
  it('derives per-tool scopes from the tool itself', async () => {
    const tools = toolsFrom(await rpc('tools/list'))
    const stories = tools.find((t) => t.name === 'list_stories')
    expect(metaOf(stories).securitySchemes).toEqual([{ type: 'oauth2', scopes: ['read:stories'] }])
    const health = tools.find((t) => t.name === 'get_service_health')
    expect(metaOf(health).securitySchemes).toEqual([{ type: 'noauth' }])
  })

  it('points card tools at their widget, with a CSP and the legacy field', async () => {
    const tools = toolsFrom(await rpc('tools/list'))
    const stories = tools.find((t) => t.name === 'list_stories')
    const uri = widgetUri(TOOL_UI.list_stories.widget)
    expect(metaOf(stories).ui.resourceUri).toBe(uri)
    expect(metaOf(stories).ui.csp).toEqual(CSP)
    expect(metaOf(stories)['openai/outputTemplate']).toBe(uri)
    expect(metaOf(stories)['openai/widgetAccessible']).toBe(true)
  })

  it('leaves scheduling card-less on purpose', async () => {
    const tools = toolsFrom(await rpc('tools/list'))
    const scheduled = tools.find((t) => t.name === 'schedule_post')
    expect(metaOf(scheduled).ui).toBeUndefined()
    expect(metaOf(scheduled)['openai/outputTemplate']).toBeUndefined()
  })

  it('reports metered tools as state-changing even when the registry says otherwise', async () => {
    const roast = decorateTool(TOOLS.find((t) => t.name === 'roast_post')!)
    expect((roast.annotations as any).readOnlyHint).toBe(false)
    const stories = decorateTool(TOOLS.find((t) => t.name === 'list_stories')!)
    expect((stories.annotations as any).readOnlyHint).toBe(true)
  })

  it('never declares a plan or a price in a tool description', async () => {
    for (const tool of toolsFrom(await rpc('tools/list'))) {
      expect(`${tool.name} ${tool.description}`).not.toMatch(
        /\b(Pro|Premium|Agency|Creator|upgrade|subscri\w*|checkout|pricing)\b/i
      )
    }
  })
})

describe('resources', () => {
  it('serves every widget it advertises', async () => {
    const listed = listWidgetResources().resources as any[]
    expect(listed.length).toBeGreaterThan(0)
    for (const resource of listed) {
      const read = readWidgetResource(resource.uri)
      expect(read, resource.uri).not.toBeNull()
      expect((read!.contents[0] as any).mimeType).toBe('text/html;profile=mcp-app')
    }
  })

  it('inlines the shared stylesheet and bridge, leaving no placeholder behind', async () => {
    const read = readWidgetResource(widgetUri(TOOL_UI.list_stories.widget))!
    const html = (read.contents[0] as any).text as string
    expect(html).not.toMatch(/__BASE__|__BRIDGE__/)
    expect(html).toMatch(/ui\/notifications\/tool-result/)
  })

  it('refuses an unknown resource', async () => {
    const response = await rpc('resources/read', { uri: 'ui://widget/nope.html' })
    expect(response.error?.code).toBe(-32602)
  })

  it('keeps plan and price language out of everything a host renders', async () => {
    for (const resource of listWidgetResources().resources as any[]) {
      const html = (readWidgetResource(resource.uri)!.contents[0] as any).text as string
      // Strip comments first: our own explanatory prose would otherwise trip.
      const served = html.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
      const banned = served.match(
        /\b(Pro|Premium|Agency|Creator|upgrade|subscri\w*|checkout|pricing)\b/gi
      )
      expect(banned, `${resource.uri}: ${banned}`).toBeNull()
      expect(served).not.toMatch(/£/)
    }
  })
})

describe('tools/call', () => {
  it('preserves an upstream structuredContent rather than rebuilding it', async () => {
    const rich = { story: { id: 'abc', title: 'Label news' }, score: 91 }
    const response = await rpc(
      'tools/call',
      { name: 'get_story', arguments: {} },
      deps({
        callTool: async () => ({
          content: [{ type: 'text', text: 'opaque' }],
          structuredContent: rich,
        }),
      })
    )
    const result = response.result as AppToolResult
    expect(result.structuredContent).toEqual(rich)
  })

  it('derives structuredContent from JSON text when the tool supplies none', async () => {
    const response = await rpc(
      'tools/call',
      { name: 'list_stories', arguments: {} },
      deps({ callTool: async () => ({ content: [{ type: 'text', text: '{"stories":[]}' }] }) })
    )
    expect((response.result as AppToolResult).structuredContent).toEqual({ stories: [] })
  })

  it('leaves non-JSON text alone', async () => {
    const response = await rpc(
      'tools/call',
      { name: 'list_stories', arguments: {} },
      deps({ callTool: async () => ({ content: [{ type: 'text', text: 'No stories yet.' }] }) })
    )
    const result = response.result as AppToolResult
    expect(result.structuredContent).toBeUndefined()
    expect(result.content![0].text).toBe('No stories yet.')
  })

  it('carries the OAuth challenge in both places on an auth failure', async () => {
    const response = await rpc(
      'tools/call',
      { name: 'list_stories', arguments: {} },
      deps({
        callTool: async () => {
          throw { code: -32001, message: 'Unauthorized: Missing or invalid API key' }
        },
      })
    )
    const result = response.result as AppToolResult
    expect(result.isError).toBe(true)
    const challenge = (result._meta as any)['mcp/www_authenticate'][0] as string
    expect(challenge).toContain(RESOURCE_METADATA_URL)
    expect(challenge).toContain('insufficient_scope')
    expect(result.content![0].text).toMatch(/connect their NewsJack account/i)
  })

  it('does not pretend a plain failure is an auth failure', async () => {
    const response = await rpc(
      'tools/call',
      { name: 'list_stories', arguments: {} },
      deps({
        callTool: async () => {
          throw { code: -32603, message: 'Upstream timed out' }
        },
      })
    )
    const result = response.result as AppToolResult
    expect(result.isError).toBe(true)
    expect((result._meta as any)?.['mcp/www_authenticate']).toBeUndefined()
  })

  it('rejects a call with no tool name', async () => {
    const response = await rpc('tools/call', { arguments: {} })
    expect(response.error?.code).toBe(-32602)
  })

  it('passes arguments through untouched', async () => {
    const callTool = vi.fn<(name: string, args: Record<string, unknown>) => Promise<AppToolResult>>(
      async () => ({ content: [{ type: 'text', text: 'ok' }] })
    )
    await rpc(
      'tools/call',
      { name: 'get_story', arguments: { storyId: 'xyz', depth: 2 } },
      deps({ callTool })
    )
    expect(callTool).toHaveBeenCalledWith('get_story', { storyId: 'xyz', depth: 2 })
  })
})

describe('protocol housekeeping', () => {
  it('answers an unknown method with method-not-found', async () => {
    expect((await rpc('does/not/exist')).error?.code).toBe(-32601)
  })

  it('returns nothing for the initialized notification', async () => {
    const response = await handleAppRpc(
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      deps()
    )
    expect(response).toBeNull()
  })

  it('builds a well-formed challenge string', () => {
    expect(authChallenge('Connect your NewsJack account.')).toMatch(
      /^Bearer resource_metadata="https:\/\/newsjack\.cc\/\.well-known\/oauth-protected-resource", error="insufficient_scope", error_description="/
    )
  })
})
