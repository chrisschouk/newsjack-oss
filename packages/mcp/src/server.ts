import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import {
  NewsjackClient,
  type AgentOperationDescriptor,
  type AgentOperationResult,
} from '@totalaudiopromo/newsjack-sdk'

export interface ServerOptions {
  apiKey?: string
  baseUrl?: string
}

export async function listHostedAgentOperations(
  client: NewsjackClient
): Promise<readonly AgentOperationDescriptor[]> {
  return client.agentOperations.list()
}

export async function invokeHostedAgentOperation(
  client: NewsjackClient,
  name: string,
  input: Record<string, unknown>
): Promise<AgentOperationResult> {
  return client.agentOperations.invoke(name, input)
}

/**
 * Creates and configures the NewsJack MCP server instance.
 */
export function createNewsjackMcpServer(options: ServerOptions = {}) {
  const client = new NewsjackClient({
    apiKey: options.apiKey,
    baseUrl: options.baseUrl,
  })

  const server = new Server(
    {
      name: 'newsjack-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  )

  // 1. List available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = await listHostedAgentOperations(client)
    return {
      tools: tools.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: tool.annotations,
      })),
    }
  })

  // 2. Call tool execution handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params

    try {
      return (await invokeHostedAgentOperation(client, name, args)) as any
    } catch (err: any) {
      return {
        content: [{ type: 'text', text: `Tool execution error: ${err.message || String(err)}` }],
        isError: true,
      }
    }
  })

  return {
    server,
    client,
    async startStdio() {
      const transport = new StdioServerTransport()
      await server.connect(transport)
    },
  }
}
