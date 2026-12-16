/**
 * MCP Telemetry & Execution Logger
 * Records tool usage, latencies, and error patterns for analytics and debugging.
 */

import { createClient as createServerClient } from '@/lib/supabase/server'
import { McpLogEntry } from './types'
import type { Database } from '@/lib/database.types'

// In-memory buffer for fast retrieval and offline/test environments
const inMemoryLogs: McpLogEntry[] = []
const MAX_IN_MEMORY_LOGS = 500

// Supabase's generated function types do not represent SQL's ability to pass
// NULL to parameters without defaults. This RPC deliberately accepts NULL for
// unauthenticated calls, matching the nullable mcp_logs columns it writes.
function nullableRpcText(value: string | undefined): string {
  return (value ?? null) as unknown as string
}

export async function logMcpExecution(entry: McpLogEntry): Promise<void> {
  const logWithTime: McpLogEntry = {
    ...entry,
    id: entry.id || `log_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    createdAt: entry.createdAt || new Date().toISOString(),
  }

  inMemoryLogs.unshift(logWithTime)
  if (inMemoryLogs.length > MAX_IN_MEMORY_LOGS) {
    inMemoryLogs.pop()
  }

  try {
    const supabase = await createServerClient()
    await supabase.rpc('record_mcp_log', {
      p_user_id: nullableRpcText(entry.userId),
      p_client_id: nullableRpcText(entry.clientId),
      p_tool_name: entry.toolName,
      p_auth_type: entry.authType,
      p_duration_ms: Math.round(entry.durationMs),
      p_status: entry.status,
      p_error_message: nullableRpcText(entry.errorMessage),
      p_request_id: nullableRpcText(entry.requestId),
    })
  } catch {
    // Fallback direct insert
    try {
      const supabase = await createServerClient()
      await supabase.from('mcp_logs').insert({
        user_id: entry.userId || null,
        client_id: entry.clientId || null,
        tool_name: entry.toolName,
        auth_type: entry.authType,
        duration_ms: Math.round(entry.durationMs),
        status: entry.status,
        error_message: entry.errorMessage || null,
        request_id: entry.requestId || null,
      })
    } catch {
      // Ignore database logging failure to avoid breaking tool response
    }
  }
}

/**
 * Retrieve execution logs for a user or client
 */
export async function getMcpLogs(params: {
  userId?: string
  limit?: number
  toolName?: string
  status?: string
}): Promise<McpLogEntry[]> {
  const limit = params.limit || 50

  try {
    const stored = await loadStoredLogs(params, limit)
    if (stored.length > 0) return stored
  } catch {
    // Fallback to in-memory
  }

  return inMemoryLogs.filter((log) => logMatches(log, params)).slice(0, limit)
}

type LogParams = Parameters<typeof getMcpLogs>[0]
type McpLogRow = Database['public']['Tables']['mcp_logs']['Row']

function logMatches(log: McpLogEntry, params: LogParams): boolean {
  if (params.userId && log.userId !== params.userId) return false
  if (params.toolName && params.toolName !== 'all' && log.toolName !== params.toolName) return false
  if (params.status && params.status !== 'all' && log.status !== params.status) return false
  return true
}

function toLogEntry(row: McpLogRow): McpLogEntry {
  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    clientId: row.client_id ?? undefined,
    toolName: row.tool_name,
    authType: row.auth_type as McpLogEntry['authType'],
    durationMs: row.duration_ms,
    status: row.status as McpLogEntry['status'],
    errorMessage: row.error_message ?? undefined,
    requestId: row.request_id ?? undefined,
    createdAt: row.created_at ?? undefined,
  }
}

async function loadStoredLogs(params: LogParams, limit: number): Promise<McpLogEntry[]> {
  const supabase = await createServerClient()
  let query = supabase
    .from('mcp_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (params.userId) query = query.eq('user_id', params.userId)
  if (params.toolName && params.toolName !== 'all') query = query.eq('tool_name', params.toolName)
  if (params.status && params.status !== 'all') query = query.eq('status', params.status)

  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map(toLogEntry)
}

/**
 * Compute analytics for MCP usage
 */
export async function getMcpAnalytics(userId?: string): Promise<{
  totalCalls: number
  successRate: number
  avgLatencyMs: number
  topTools: Array<{ name: string; count: number; errorCount: number }>
  recentErrors: number
}> {
  const logs = await getMcpLogs({ userId, limit: 200 })

  if (logs.length === 0) {
    return {
      totalCalls: 0,
      successRate: 100,
      avgLatencyMs: 0,
      topTools: [],
      recentErrors: 0,
    }
  }

  const total = logs.length
  const successCount = logs.filter((l) => l.status === 'success').length
  const errorCount = total - successCount
  const totalDuration = logs.reduce((acc, l) => acc + (l.durationMs || 0), 0)

  const toolCounts: Record<string, { count: number; errorCount: number }> = {}
  for (const log of logs) {
    if (!toolCounts[log.toolName]) {
      toolCounts[log.toolName] = { count: 0, errorCount: 0 }
    }
    toolCounts[log.toolName].count++
    if (log.status === 'error') {
      toolCounts[log.toolName].errorCount++
    }
  }

  const topTools = Object.entries(toolCounts)
    .map(([name, stats]) => ({
      name,
      count: stats.count,
      errorCount: stats.errorCount,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  return {
    totalCalls: total,
    successRate: Math.round((successCount / total) * 100),
    avgLatencyMs: Math.round(totalDuration / total),
    topTools,
    recentErrors: errorCount,
  }
}
