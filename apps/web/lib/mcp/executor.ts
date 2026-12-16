/** MCP Protocol request executor and JSON-RPC dispatcher. */

import { MCP_TOOLS, getToolByName } from './tools-registry'
import type { JsonRpcRequest, JsonRpcResponse, McpAuthContext, ToolResult } from './types'
import { logMcpExecution } from './logger'
import type { AgentOperationName } from '@/lib/agent-operations/contract'

const SERVER_NAME = 'newsjack-mcp'
const SERVER_VERSION = '0.2.0'
const PROTOCOL_VERSION = '2024-11-05'

/**
 * High-frequency Agent Operations kept as full schemas when
 * NEWSJACK_MCP_CORE_TOOLS_ONLY=1. Everything else is listed by name with a
 * one-line pointer; tools/call still resolves the full registry.
 */
export const MCP_CORE_TOOL_NAMES: ReadonlySet<AgentOperationName> = new Set([
  'list_stories',
  'get_story',
  'generate_post',
  'generate_post_dry_run',
  'roast_post',
  'get_voice_profile',
  'list_scheduled',
  'schedule_post',
  'cancel_scheduled',
  'get_usage_metrics',
  'get_service_health',
])

export function mcpCoreToolsOnlyEnabled(): boolean {
  return process.env.NEWSJACK_MCP_CORE_TOOLS_ONLY === '1'
}

type ZodInternals = {
  _def: {
    typeName: string
    shape?: () => Record<string, unknown>
    values?: string[]
    innerType?: ZodInternals
    defaultValue?: () => unknown
    description?: string
  }
  description?: string
}

type JsonSchemaProperty = Record<string, unknown> & {
  type?: string
  enum?: string[]
  description?: string
  default?: unknown
}

export type ObjectJsonSchema = {
  type: 'object'
  properties: Record<string, JsonSchemaProperty>
  required?: string[]
}

function fieldSchema(field: ZodInternals, description: string): JsonSchemaProperty {
  switch (field._def.typeName) {
    case 'ZodString':
      return { type: 'string', description }
    case 'ZodNumber':
      return { type: 'number', description }
    case 'ZodBoolean':
      return { type: 'boolean', description }
    case 'ZodEnum':
      return { type: 'string', enum: field._def.values, description }
    case 'ZodArray':
      return { type: 'array', description, items: { type: 'string' } }
    case 'ZodObject':
      return { type: 'object', description }
    default:
      return { type: 'string', description }
  }
}

function describeField(field: ZodInternals): {
  schema: JsonSchemaProperty
  required: boolean
} {
  const description = field.description || field._def.description || ''
  const wrapper = field._def.typeName
  const inner = field._def.innerType
  if (wrapper === 'ZodOptional' && inner) {
    return { schema: fieldSchema(inner, description), required: false }
  }
  if (wrapper === 'ZodDefault' && inner) {
    return {
      schema: { ...fieldSchema(inner, description), default: field._def.defaultValue?.() },
      required: false,
    }
  }
  return { schema: fieldSchema(field, description), required: true }
}

export function zodToJsonSchema(schema: ZodInternals): ObjectJsonSchema {
  const shape = schema._def.shape?.() ?? {}
  const properties: Record<string, JsonSchemaProperty> = {}
  const required: string[] = []

  for (const [key, value] of Object.entries(shape)) {
    const field = describeField(value as ZodInternals)
    properties[key] = field.schema
    if (field.required) required.push(key)
  }
  return { type: 'object', properties, required: required.length > 0 ? required : undefined }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function rpcError(id: JsonRpcRequest['id'], code: number, message: string): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function toolError(text: string): ToolResult {
  return { isError: true, content: [{ type: 'text', text }] }
}

function initialise(id: JsonRpcRequest['id']): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: {
        name: SERVER_NAME,
        version: SERVER_VERSION,
        description: 'Real-time music industry Stories, Jacks, Posts, and account operations.',
      },
    },
  }
}

function listTools(id: JsonRpcRequest['id']): JsonRpcResponse {
  const coreOnly = mcpCoreToolsOnlyEnabled()
  const tools = MCP_TOOLS.map((tool) => {
    const fullSchema = zodToJsonSchema(tool.inputSchema as unknown as ZodInternals)
    if (!coreOnly || MCP_CORE_TOOL_NAMES.has(tool.name)) {
      return {
        name: tool.name,
        description: tool.description,
        inputSchema: fullSchema,
        annotations: tool.annotations,
      }
    }
    const paramNames = Object.keys(fullSchema.properties)
    const paramsNote =
      paramNames.length > 0
        ? ` Params: ${paramNames.join(', ')}. Call with those fields; validation errors name what is missing.`
        : ' No parameters.'
    return {
      name: tool.name,
      description: `${tool.description.split('.')[0]}.${paramsNote}`,
      inputSchema: { type: 'object' as const, properties: {} },
      annotations: tool.annotations,
    }
  })
  return { jsonrpc: '2.0', id, result: { tools } }
}

function authContext(value?: McpAuthContext | null): McpAuthContext {
  return value ?? { userId: '', authType: 'anonymous', scopes: [] }
}

function recordExecution(
  context: McpAuthContext,
  toolName: string,
  startedAt: number,
  output: ToolResult
): void {
  void logMcpExecution({
    userId: context.userId || undefined,
    clientId: context.clientId,
    toolName,
    authType: context.authType,
    durationMs: performance.now() - startedAt,
    status: output.isError ? 'error' : 'success',
    errorMessage: output.isError ? output.content[0]?.text : undefined,
  }).catch(() => undefined)
}

async function callTool(
  request: JsonRpcRequest,
  suppliedContext?: McpAuthContext | null
): Promise<JsonRpcResponse> {
  const toolName = request.params?.name
  const args = request.params?.arguments ?? {}
  if (typeof toolName !== 'string' || !toolName) {
    return rpcError(request.id, -32602, 'Missing tool name in params.name')
  }

  const tool = getToolByName(toolName)
  if (!tool) {
    return rpcError(
      request.id,
      -32601,
      `Tool '${toolName}' not found. Call tools/list to see available tools.`
    )
  }

  const parsed = tool.inputSchema.safeParse(args)
  if (!parsed.success) {
    const details = parsed.error.errors
      .map((error) => `${error.path.join('.')}: ${error.message}`)
      .join(', ')
    return {
      jsonrpc: '2.0',
      id: request.id,
      result: toolError(`Invalid arguments for ${toolName}: ${details}`),
    }
  }

  const context = authContext(suppliedContext)
  const missingScopes = tool.requiredScopes.filter((scope) => !context.scopes.includes(scope))
  if (missingScopes.length > 0) {
    return {
      jsonrpc: '2.0',
      id: request.id,
      result: toolError(`Forbidden: '${toolName}' requires ${missingScopes.join(', ')}.`),
    }
  }

  const startedAt = performance.now()
  try {
    const output = await tool.handler(parsed.data, context)
    recordExecution(context, toolName, startedAt, output)
    return { jsonrpc: '2.0', id: request.id, result: output }
  } catch (error) {
    const message = errorText(error)
    const output = toolError(`Error executing tool '${toolName}': ${message}`)
    recordExecution(context, toolName, startedAt, output)
    return { jsonrpc: '2.0', id: request.id, result: output }
  }
}

export async function executeMcpRequest(
  request: JsonRpcRequest,
  context?: McpAuthContext | null
): Promise<JsonRpcResponse> {
  switch (request.method) {
    case 'initialize':
      return initialise(request.id)
    case 'ping':
      return { jsonrpc: '2.0', id: request.id, result: {} }
    case 'tools/list':
      return listTools(request.id)
    case 'tools/call':
      return callTool(request, context)
    default:
      return rpcError(request.id, -32601, `Method '${request.method}' not found.`)
  }
}
