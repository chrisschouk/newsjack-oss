'use client'

import { AnalyticsTab } from './mcp-management/AnalyticsTab'
import { ApiKeysTab } from './mcp-management/ApiKeysTab'
import { ExecutionLogsTab } from './mcp-management/ExecutionLogsTab'
import { McpHeader } from './mcp-management/McpHeader'
import { McpTabs } from './mcp-management/McpTabs'
import { QuickConnectTab } from './mcp-management/QuickConnectTab'
import { useMcpManagement } from './mcp-management/useMcpManagement'

export default function McpManagementSection() {
  const management = useMcpManagement()

  return (
    <div className="glass-card p-6 md:p-8 space-y-6">
      <McpHeader />
      <McpTabs active={management.activeTab} onSelect={management.selectTab} />

      {management.requestError && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200">
          {management.requestError}
        </div>
      )}

      {management.activeTab === 'keys' && (
        <ApiKeysTab
          keys={management.keys}
          newKeyName={management.newKeyName}
          setNewKeyName={management.setNewKeyName}
          generatedRawKey={management.generatedRawKey}
          dismissGeneratedKey={management.dismissGeneratedKey}
          copiedKey={management.copiedKey}
          copy={management.copy}
          isCreatingKey={management.isCreatingKey}
          createKey={management.createKey}
          revokeKey={management.revokeKey}
        />
      )}
      {management.activeTab === 'logs' && (
        <ExecutionLogsTab
          logs={management.logs}
          tool={management.logFilterTool}
          setTool={management.setLogFilterTool}
          status={management.logFilterStatus}
          setStatus={management.setLogFilterStatus}
          loading={management.isLoadingLogs}
          refresh={management.loadLogs}
        />
      )}
      {management.activeTab === 'analytics' && <AnalyticsTab analytics={management.analytics} />}
      {management.activeTab === 'quickstart' && <QuickConnectTab />}
    </div>
  )
}
