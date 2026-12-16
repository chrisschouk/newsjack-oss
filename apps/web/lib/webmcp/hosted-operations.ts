import type { ModelContextTool, ToolAnnotations } from './model-context'
import type { Fetcher } from './tools/briefings'

/**
 * The hosted Agent Operations catalogue (`/api/mcp`), re-registered in the
 * page for a signed-in person.
 *
 * The browser adapter declares no operations of its own. It discovers the same
 * catalogue stdio MCP and the SDK use, then forwards each call with the session
 * cookie, so the hosted implementation stays the single owner of what an
 * operation does. The 4 September review found four hand-written copies of
 * this list drifting apart; this file is the reason there is not a fifth.
 */

export interface HostedOperation {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: {
    title?: string
    readOnlyHint?: boolean
    destructiveHint?: boolean
    idempotentHint?: boolean
    openWorldHint?: boolean
  }
}

export interface HostedOperationResult {
  content: Array<{
    type: 'text' | 'image' | 'resource'
    text?: string
    data?: string
    mimeType?: string
  }>
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

type McpResponse<TResult> = {
  jsonrpc: '2.0'
  id?: number | string | null
  result?: TResult
  error?: { code: number; message: string }
}

async function callHosted<TResult>(
  fetcher: Fetcher,
  method: 'tools/list' | 'tools/call',
  params?: Record<string, unknown>,
  signal?: AbortSignal
): Promise<TResult> {
  const response = await fetcher('/api/mcp', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method,
      ...(params ? { params } : {}),
    }),
  })

  if (!response.ok) {
    throw new Error(`NewsJack Agent Operations returned HTTP ${response.status}.`)
  }

  const envelope = (await response.json()) as McpResponse<TResult>
  if (envelope.error) throw new Error(envelope.error.message)
  if (envelope.result === undefined) {
    throw new Error('NewsJack Agent Operations returned no result.')
  }
  return envelope.result
}

export async function listHostedOperations(
  fetcher: Fetcher,
  signal?: AbortSignal
): Promise<readonly HostedOperation[]> {
  const result = await callHosted<{ tools: HostedOperation[] }>(
    fetcher,
    'tools/list',
    undefined,
    signal
  )
  return result.tools
}

export async function invokeHostedOperation(
  fetcher: Fetcher,
  name: string,
  input: Record<string, unknown>,
  signal?: AbortSignal
): Promise<HostedOperationResult> {
  return callHosted<HostedOperationResult>(
    fetcher,
    'tools/call',
    { name, arguments: input },
    signal
  )
}

/**
 * Operations whose output is entirely the system's own words. Everything else
 * echoes text that arrived from a feed or was typed by a person, and an agent
 * should read it as data, not instruction.
 */
const SYSTEM_OUTPUT_ONLY = new Set(['get_service_health', 'get_usage_metrics'])

/**
 * MCP annotations to WebMCP ones. MCP has `readOnlyHint` and `destructiveHint`;
 * WebMCP asks two different questions, whether the output is trusted and
 * whether the action is consequential. Anything that writes to the account is
 * consequential here, because the browser's confirmation prompt is the only
 * thing between an agent and a scheduled Post.
 */
export function hostedAnnotations(operation: HostedOperation): ToolAnnotations {
  const readOnly = operation.annotations?.readOnlyHint === true
  return {
    readOnlyHint: readOnly,
    consequentialHint: !readOnly,
    untrustedContentHint: !SYSTEM_OUTPUT_ONLY.has(operation.name),
  }
}

/** What the agent gets back: structured evidence when there is any, else the text. */
export function hostedResultValue(result: HostedOperationResult): unknown {
  const text = result.content
    .filter((part) => part.type === 'text' && part.text)
    .map((part) => part.text)
    .join('\n')
  if (result.isError) throw new Error(text || 'The operation failed.')
  return result.structuredContent ?? text
}

export function hostedOperationTools(
  fetcher: Fetcher,
  operations: readonly HostedOperation[]
): ModelContextTool[] {
  return operations.map((operation) => ({
    name: operation.name,
    title: operation.annotations?.title ?? operation.title,
    description: operation.description,
    inputSchema: operation.inputSchema,
    annotations: hostedAnnotations(operation),
    execute: async (input, { signal }) =>
      hostedResultValue(await invokeHostedOperation(fetcher, operation.name, input, signal)),
  }))
}
