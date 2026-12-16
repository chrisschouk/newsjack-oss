import type { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'
import type {
  AgentOperationDescriptor,
  AgentOperationName,
  AgentOperationResult,
  McpJsonRpcResponse,
} from '../types'

export class AgentOperationsResource {
  private requestId = 0

  constructor(private client: NewsjackClient) {}

  async list(): Promise<readonly AgentOperationDescriptor[]> {
    const response = await this.call<{ tools: AgentOperationDescriptor[] }>('tools/list')
    return response.tools
  }

  async invoke<TStructured extends Record<string, unknown> = Record<string, unknown>>(
    name: AgentOperationName | (string & {}),
    input: Record<string, unknown>
  ): Promise<AgentOperationResult<TStructured>> {
    return this.call<AgentOperationResult<TStructured>>('tools/call', {
      name,
      arguments: input,
    })
  }

  /** Invoke an operation and reject when its domain result is an error. */
  async invokeChecked<TStructured extends Record<string, unknown> = Record<string, unknown>>(
    name: AgentOperationName | (string & {}),
    input: Record<string, unknown>
  ): Promise<AgentOperationResult<TStructured>> {
    const result = await this.invoke<TStructured>(name, input)
    if (!result.isError) return result

    const message = result.content
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .filter(Boolean)
      .join('\n')
    throw new NewsjackApiError({
      status: 422,
      code: 'AGENT_OPERATION_FAILED',
      message: message || `${name} failed without an error message.`,
      isRetryable: false,
      raw: result.structuredContent,
    })
  }

  private async call<TResult>(
    method: 'tools/list' | 'tools/call',
    params?: Record<string, unknown>
  ): Promise<TResult> {
    const response = await this.client.request<McpJsonRpcResponse<TResult>>('/mcp', {
      method: 'POST',
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: ++this.requestId,
        method,
        ...(params ? { params } : {}),
      }),
    })

    if (response.error) {
      throw new NewsjackApiError({
        status: 200,
        code: `MCP_${response.error.code}`,
        message: response.error.message,
        isRetryable: false,
        raw: response.error.data,
      })
    }

    if (response.result === undefined) {
      throw new NewsjackApiError({
        status: 200,
        code: 'MCP_INVALID_RESPONSE',
        message: 'NewsJack returned an Agent Operation response without a result.',
        isRetryable: true,
        raw: response,
      })
    }

    return response.result
  }
}
