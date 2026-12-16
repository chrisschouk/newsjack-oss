/**
 * MCP Protocol Core Types & Annotations
 * Compliant with Model Context Protocol specification & Anthropic/OpenAI directory standards.
 */

import { z } from 'zod'
import type { AgentOperationName } from '@/lib/agent-operations/contract'

export type ToolAnnotation = {
  title: string
  readOnlyHint: boolean
  destructiveHint: boolean
  idempotentHint: boolean
  openWorldHint: boolean
}

export type McpAuthContext = {
  userId: string
  authType: 'oauth' | 'api_key' | 'legacy' | 'anonymous'
  clientId?: string
  keyId?: string
  scopes: string[]
}

export type ToolResult = {
  content: Array<{
    type: 'text' | 'image' | 'resource'
    text?: string
    data?: string
    mimeType?: string
  }>
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

export type McpToolDefinition = {
  name: AgentOperationName
  title: string
  description: string
  category: 'stories' | 'generation' | 'voice' | 'sources' | 'schedule' | 'analytics' | 'system'
  requiredScopes: string[]
  annotations: ToolAnnotation
  inputSchema: z.ZodObject<any>
  outputSchema?: Record<string, unknown>
  handler: (args: any, context: McpAuthContext) => Promise<ToolResult>
}

export type JsonRpcRequest = {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, any>
}

export type JsonRpcResponse = {
  jsonrpc: '2.0'
  id?: string | number | null
  result?: any
  error?: {
    code: number
    message: string
    data?: any
  }
}

export type McpLogEntry = {
  id?: string
  userId?: string
  clientId?: string
  toolName: string
  authType: 'oauth' | 'api_key' | 'legacy' | 'anonymous'
  durationMs: number
  status: 'success' | 'error'
  errorMessage?: string
  requestId?: string
  createdAt?: string
}
