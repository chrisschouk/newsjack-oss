import type { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'
import type { CommunitySignal, EngineScanParams, EngineScanResult } from '../types'

function unsupported(): never {
  throw new NewsjackApiError({
    status: 501,
    code: 'UNSUPPORTED_OPERATION',
    message: 'Engine controls are not exposed as hosted Agent Operations.',
    isRetryable: false,
  })
}

export class EngineResource {
  constructor(_client: NewsjackClient) {}

  /**
   * Trigger news scanning and relevance scoring across RSS/Web sources.
   */
  async scan(params?: EngineScanParams): Promise<EngineScanResult> {
    void params
    return unsupported()
  }

  /**
   * Fetch trending community signals from Reddit, Hacker News, and GitHub.
   */
  async getCommunitySignals(): Promise<CommunitySignal[]> {
    return unsupported()
  }
}
