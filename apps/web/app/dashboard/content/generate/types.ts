import type { GeneratedJackResponse } from '@/lib/post-workspace'

export interface Story {
  id: string
  title: string
  summary: string | null
  source_name: string | null
  url: string | null
}

export interface GenerateResponse extends GeneratedJackResponse {
  success: boolean
  platform: string
  format?: string
  error?: string
}
