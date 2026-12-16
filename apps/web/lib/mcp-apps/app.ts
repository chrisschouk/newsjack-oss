/**
 * The ChatGPT app surface over NewsJack's existing MCP server.
 *
 * Responsibilities, and nothing else:
 *   - serve the widget resources the product's own MCP server does not have
 *   - decorate the tool list with per-tool security schemes, a CSP, and the
 *     widget template pointers a host needs to render a card
 *   - relay tool calls straight through to the existing executor, so scoring
 *     and tool behaviour keep exactly one source of truth
 *   - carry the auth challenge in both places a host looks for it
 *
 * It deliberately holds no product logic. Everything about what a tool does
 * lives in lib/mcp/executor.ts.
 */

import {
  APP_PROTOCOL_VERSION,
  APP_SERVER_NAME,
  APP_SERVER_VERSION,
  AUTH_HINT,
  CARD_LESS_TOOLS,
  CSP,
  DROP_RESULT_META_KEYS,
  ERROR_HINT,
  FORCE_NOT_READ_ONLY,
  INSTRUCTIONS,
  RESOURCE_METADATA_URL,
  TOOL_SECURITY,
  TOOL_UI,
} from './config'
import { BASE_CSS, BRIDGE_JS, WIDGETS } from './widgets'

export const WIDGET_MIME_TYPE = 'text/html;profile=mcp-app'

export interface AppContentBlock {
  type: 'text' | 'image' | 'resource'
  text?: string
  data?: string
  mimeType?: string
}

export interface AppToolResult {
  content?: AppContentBlock[]
  structuredContent?: Record<string, unknown>
  isError?: boolean
  _meta?: Record<string, unknown>
}

export interface AppTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  requiredScopes?: string[]
}

export interface AppRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

export interface AppRpcResponse {
  jsonrpc: '2.0'
  id?: string | number | null
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

export interface AppDeps {
  listTools: () => Promise<AppTool[]>
  callTool: (name: string, args: Record<string, unknown>) => Promise<AppToolResult>
}

export function widgetUri(file: string): string {
  return `ui://widget/${file}`
}

/**
 * Inline the shared stylesheet and bridge so a card is one self-contained
 * document, and so no widget needs an off-origin fetch.
 */
export function renderWidget(file: string): string {
  const markup = WIDGETS[file]
  if (!markup) throw new Error(`Unknown widget: ${file}`)
  return markup.replace(/\/\*__BASE__\*\//g, BASE_CSS).replace(/\/\*__BRIDGE__\*\//g, BRIDGE_JS)
}

export function listWidgetResources(): { resources: unknown[] } {
  const resources = Object.keys(WIDGETS).map((file) => ({
    uri: widgetUri(file),
    name: file.replace(/\.html$/, ''),
    mimeType: WIDGET_MIME_TYPE,
  }))
  return { resources }
}

export function readWidgetResource(uri: string): { contents: unknown[] } | null {
  const prefix = 'ui://widget/'
  if (!uri.startsWith(prefix)) return null
  const file = uri.slice(prefix.length)
  if (!WIDGETS[file]) return null
  return {
    contents: [
      {
        uri,
        mimeType: WIDGET_MIME_TYPE,
        text: renderWidget(file),
      },
    ],
  }
}

/**
 * The OAuth challenge, in the exact shape a host expects. Both this and the
 * matching `_meta` key on a failed tool result are required before ChatGPT
 * shows the account-linking UI: one alone is not enough.
 */
export function authChallenge(errorDescription: string): string {
  return (
    `Bearer resource_metadata="${RESOURCE_METADATA_URL}", ` +
    `error="insufficient_scope", ` +
    `error_description="${errorDescription.replace(/"/g, "'")}"`
  )
}

export function authChallengeMeta(errorDescription: string): Record<string, unknown> {
  return { 'mcp/www_authenticate': [authChallenge(errorDescription)] }
}

function isAuthFailure(code: unknown, message: string): boolean {
  if (code === -32001 || code === 401) return true
  return /unauthor|missing or invalid|no token|not connected/i.test(message)
}

/**
 * Per-tool security schemes, taken from the tool's own declared scopes so the
 * two cannot drift apart. A tool with no scopes is honestly anonymous.
 */
function securitySchemes(tool: AppTool): unknown[] {
  const override = TOOL_SECURITY[tool.name]
  if (override) return override
  const scopes = tool.requiredScopes ?? []
  if (scopes.length === 0) return [{ type: 'noauth' }]
  return [{ type: 'oauth2', scopes }]
}

function annotations(tool: AppTool): Record<string, unknown> | undefined {
  if (!tool.annotations) return undefined
  if (!FORCE_NOT_READ_ONLY.has(tool.name)) return tool.annotations
  return { ...tool.annotations, readOnlyHint: false }
}

/** Add everything the host needs, and leave the product's own fields alone. */
export function decorateTool(tool: AppTool): Record<string, unknown> {
  const decorated: Record<string, unknown> = {
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: annotations(tool),
    _meta: { securitySchemes: securitySchemes(tool) },
  }
  if (tool.outputSchema) decorated.outputSchema = tool.outputSchema

  const ui = TOOL_UI[tool.name]
  if (ui && !CARD_LESS_TOOLS.has(tool.name)) {
    const uri = widgetUri(ui.widget)
    const meta = decorated._meta as Record<string, unknown>
    meta.ui = { resourceUri: uri, csp: CSP }
    // Legacy Apps SDK pointer. Setting both means either host finds the card.
    meta['openai/outputTemplate'] = uri
    meta['openai/toolInvocation/invoking'] = ui.invoking
    meta['openai/toolInvocation/invoked'] = ui.invoked
    meta['openai/widgetAccessible'] = true
  }
  return decorated
}

/**
 * Preserve an upstream structuredContent if the tool provided one: it is
 * richer than the text block. Derive from text only when it is absent, rather
 * than re-parsing and overwriting.
 */
function textOf(result: AppToolResult): string {
  return (result.content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('\n')
    .trim()
}

function parseStructured(text: string): Record<string, unknown> | undefined {
  if (!text.startsWith('{') && !text.startsWith('[')) return undefined
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined
  } catch {
    // Not JSON. The text block is the whole answer.
    return undefined
  }
}

export function structure(tool: string, result: AppToolResult): AppToolResult {
  const out: AppToolResult = { ...result }
  const text = textOf(out)

  if (!out.content || out.content.length === 0) {
    out.content = [{ type: 'text', text: text || JSON.stringify(out.structuredContent ?? {}) }]
  }

  if (!out.structuredContent) {
    const parsed = parseStructured(text)
    if (parsed) out.structuredContent = parsed
  }

  const stamped: Record<string, unknown> = { ...(out._meta ?? {}), tool }
  for (const key of DROP_RESULT_META_KEYS) delete stamped[key]
  out._meta = stamped
  return out
}

function refusal(name: string, code: unknown, message: string): AppToolResult {
  const auth = isAuthFailure(code, message)
  const hint = auth ? AUTH_HINT : ERROR_HINT
  const text = `${message} ${hint}`.trim()
  return {
    content: [{ type: 'text', text }],
    structuredContent: { tool: name, error: { code, message } },
    isError: true,
    ...(auth ? { _meta: authChallengeMeta(message) } : {}),
  }
}

function rpcError(
  id: AppRpcRequest['id'],
  code: number,
  message: string,
  data?: unknown
): AppRpcResponse {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } }
}

export function initialise(id: AppRpcRequest['id']): AppRpcResponse {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    result: {
      protocolVersion: APP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false, subscribe: false },
      },
      serverInfo: { name: APP_SERVER_NAME, version: APP_SERVER_VERSION },
      instructions: INSTRUCTIONS,
    },
  }
}

type RpcHandler = (
  request: AppRpcRequest,
  id: AppRpcRequest['id'],
  deps: AppDeps
) => Promise<AppRpcResponse | null> | AppRpcResponse | null

function ok(id: AppRpcRequest['id'], result: unknown): AppRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

async function handleToolsList(
  _request: AppRpcRequest,
  id: AppRpcRequest['id'],
  deps: AppDeps
): Promise<AppRpcResponse> {
  const tools = await deps.listTools()
  return ok(id, { tools: tools.map(decorateTool) })
}

function handleResourcesRead(request: AppRpcRequest, id: AppRpcRequest['id']): AppRpcResponse {
  const uri = typeof request.params?.uri === 'string' ? request.params.uri : ''
  const resource = readWidgetResource(uri)
  if (!resource) return rpcError(id, -32602, `Unknown resource: ${uri}`)
  return ok(id, resource)
}

function toolCallArgs(request: AppRpcRequest): Record<string, unknown> {
  const raw = request.params?.arguments
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
}

async function handleToolsCall(
  request: AppRpcRequest,
  id: AppRpcRequest['id'],
  deps: AppDeps
): Promise<AppRpcResponse> {
  const name = typeof request.params?.name === 'string' ? request.params.name : ''
  if (!name) return rpcError(id, -32602, 'tools/call requires a tool name')
  try {
    const result = await deps.callTool(name, toolCallArgs(request))
    return ok(id, structure(name, result))
  } catch (err) {
    const shaped = err as { code?: unknown; message?: unknown }
    const code = typeof shaped?.code === 'number' ? shaped.code : -32603
    const message = typeof shaped?.message === 'string' ? shaped.message : String(err)
    return ok(id, refusal(name, code, message))
  }
}

const RPC_HANDLERS: Record<string, RpcHandler> = {
  initialize: (_request, id) => initialise(id),
  'notifications/initialized': (request, id) =>
    request.id === undefined || request.id === null ? null : ok(id, {}),
  ping: (_request, id) => ok(id, {}),
  'tools/list': handleToolsList,
  'resources/list': (_request, id) => ok(id, listWidgetResources()),
  'resources/read': handleResourcesRead,
  'tools/call': handleToolsCall,
}

export async function handleAppRpc(
  request: AppRpcRequest,
  deps: AppDeps
): Promise<AppRpcResponse | null> {
  const id = request.id ?? null
  const handler = Object.hasOwn(RPC_HANDLERS, request.method)
    ? RPC_HANDLERS[request.method]
    : undefined
  if (!handler) return rpcError(id, -32601, `Method '${request.method}' not found.`)
  return handler(request, id, deps)
}
