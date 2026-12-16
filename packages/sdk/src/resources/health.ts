import type { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'
import type { AiHealthStatus, HealthStatus } from '../types'

export class HealthResource {
  constructor(private client: NewsjackClient) {}

  /**
   * Last observed model-chain health through the hosted operation.
   */
  async check(): Promise<HealthStatus> {
    const result = await this.client.agentOperations.invokeChecked<
      HealthStatus & { mcp_protocol_version?: string; [key: string]: unknown }
    >('get_service_health', {})
    if (!result.structuredContent) {
      throw new NewsjackApiError({
        status: 502,
        code: 'INVALID_OPERATION_RESULT',
        message: 'NewsJack did not return its observed service health.',
        isRetryable: true,
      })
    }
    const { mcp_protocol_version, ...health } = result.structuredContent
    return { ...health, mcpProtocolVersion: mcp_protocol_version }
  }

  /**
   * AI provider failover status and heartbeat probe.
   */
  async ai(probe = false): Promise<AiHealthStatus> {
    if (probe) {
      throw new NewsjackApiError({
        status: 403,
        code: 'CRON_ONLY_OPERATION',
        message: 'Live model probes are reserved for the authenticated NewsJack health cron.',
        isRetryable: false,
      })
    }
    return this.client.request<AiHealthStatus>('/health/ai', { method: 'GET' })
  }
}
