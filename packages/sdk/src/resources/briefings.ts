import type { NewsjackClient } from '../client'
import { NewsjackApiError } from '../errors'
import type { Briefing, BriefingListParams } from '../types'

function unsupported(): never {
  throw new NewsjackApiError({
    status: 501,
    code: 'UNSUPPORTED_OPERATION',
    message: 'Briefings are not exposed as hosted Agent Operations.',
    isRetryable: false,
  })
}

export class BriefingsResource {
  constructor(_client: NewsjackClient) {}

  /**
   * Get the latest daily briefing.
   */
  async getToday(): Promise<Briefing> {
    return unsupported()
  }

  /**
   * List historical briefings.
   */
  async list(_params?: BriefingListParams): Promise<Briefing[]> {
    return unsupported()
  }

  /**
   * Get a specific briefing by date (YYYY-MM-DD).
   */
  async getByDate(date: string): Promise<Briefing> {
    void date
    return unsupported()
  }
}
