'use client'

import { useEffect, useState } from 'react'
import type { AnalyticsData, ApiKeyItem, LogItem, McpManagementTab } from './types'

async function responseJson<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || fallback)
  return data as T
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

async function fetchKeys(): Promise<ApiKeyItem[]> {
  const response = await fetch('/api/auth/agent-register')
  const data = await responseJson<{ keys?: ApiKeyItem[] }>(response, 'Failed to load API keys')
  return data.keys ?? []
}

async function fetchLogs(tool: string, status: string): Promise<LogItem[]> {
  const url = new URL('/api/mcp/logs', window.location.origin)
  if (tool !== 'all') url.searchParams.set('toolName', tool)
  if (status !== 'all') url.searchParams.set('status', status)
  const response = await fetch(url.toString())
  const data = await responseJson<{ logs?: LogItem[] }>(response, 'Failed to load execution logs')
  return data.logs ?? []
}

async function fetchAnalytics(): Promise<AnalyticsData> {
  const response = await fetch('/api/mcp/analytics')
  const data = await responseJson<{ analytics: AnalyticsData }>(
    response,
    'Failed to load analytics'
  )
  return data.analytics
}

export function useMcpManagement() {
  const [activeTab, setActiveTab] = useState<McpManagementTab>('keys')
  const [keys, setKeys] = useState<ApiKeyItem[]>([])
  const [newKeyName, setNewKeyName] = useState('')
  const [generatedRawKey, setGeneratedRawKey] = useState<string | null>(null)
  const [isCreatingKey, setIsCreatingKey] = useState(false)
  const [logs, setLogs] = useState<LogItem[]>([])
  const [logFilterTool, setLogFilterTool] = useState('all')
  const [logFilterStatus, setLogFilterStatus] = useState('all')
  const [isLoadingLogs, setIsLoadingLogs] = useState(false)
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(id)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to copy the API key'))
    }
  }

  async function loadKeys() {
    try {
      setKeys(await fetchKeys())
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to load API keys'))
    }
  }

  async function createKey() {
    const name = newKeyName.trim()
    if (!name) return
    setIsCreatingKey(true)
    setRequestError(null)
    try {
      const response = await fetch('/api/auth/agent-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const data = await responseJson<{ key: ApiKeyItem; api_key: string }>(
        response,
        'Failed to create API key'
      )
      setKeys((current) => [data.key, ...current])
      setGeneratedRawKey(data.api_key)
      setNewKeyName('')
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to create API key'))
    } finally {
      setIsCreatingKey(false)
    }
  }

  async function revokeKey(keyId: string) {
    setRequestError(null)
    try {
      const response = await fetch('/api/auth/agent-register', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key_id: keyId }),
      })
      await responseJson(response, 'Failed to revoke API key')
      setKeys((current) => current.filter((item) => item.id !== keyId))
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to revoke API key'))
    }
  }

  async function loadLogs() {
    setIsLoadingLogs(true)
    try {
      setLogs(await fetchLogs(logFilterTool, logFilterStatus))
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to load execution logs'))
    } finally {
      setIsLoadingLogs(false)
    }
  }

  async function loadAnalytics() {
    setIsLoadingAnalytics(true)
    try {
      setAnalytics(await fetchAnalytics())
    } catch (error) {
      setRequestError(errorMessage(error, 'Failed to load analytics'))
    } finally {
      setIsLoadingAnalytics(false)
    }
  }

  function selectTab(tab: McpManagementTab) {
    setActiveTab(tab)
    if (tab === 'logs') void loadLogs()
    if (tab === 'analytics') void loadAnalytics()
  }

  useEffect(() => {
    let current = true
    setIsLoadingLogs(true)
    setIsLoadingAnalytics(true)
    void Promise.all([fetchKeys(), fetchLogs('all', 'all'), fetchAnalytics()])
      .then(([initialKeys, initialLogs, initialAnalytics]) => {
        if (!current) return
        setKeys(initialKeys)
        setLogs(initialLogs)
        setAnalytics(initialAnalytics)
      })
      .catch((error) => {
        if (current) setRequestError(errorMessage(error, 'Failed to load Agent Operations'))
      })
      .finally(() => {
        if (!current) return
        setIsLoadingLogs(false)
        setIsLoadingAnalytics(false)
      })
    return () => {
      current = false
    }
  }, [])

  return {
    activeTab,
    selectTab,
    keys,
    newKeyName,
    setNewKeyName,
    generatedRawKey,
    dismissGeneratedKey: () => setGeneratedRawKey(null),
    isCreatingKey,
    createKey,
    revokeKey,
    logs,
    logFilterTool,
    setLogFilterTool,
    logFilterStatus,
    setLogFilterStatus,
    isLoadingLogs,
    loadLogs,
    analytics,
    isLoadingAnalytics,
    copiedKey,
    copy,
    requestError,
  }
}
