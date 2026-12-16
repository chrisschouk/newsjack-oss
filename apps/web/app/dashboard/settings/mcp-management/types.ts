export type McpManagementTab = 'keys' | 'logs' | 'analytics' | 'quickstart'

export interface ApiKeyItem {
  id: string
  name: string
  created_at: string
  last_used_at: string | null
}

export interface LogItem {
  id: string
  toolName: string
  authType: string
  durationMs: number
  status: 'success' | 'error'
  errorMessage?: string
  createdAt: string
}

export interface AnalyticsData {
  totalCalls: number
  successRate: number
  avgLatencyMs: number
  topTools: Array<{ name: string; count: number; errorCount: number }>
  recentErrors: number
}
