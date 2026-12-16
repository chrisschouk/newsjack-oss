import { Activity, Clock, Key, Terminal } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { McpManagementTab } from './types'

const TABS: Array<{ id: McpManagementTab; label: string; Icon: LucideIcon }> = [
  { id: 'keys', label: 'API Keys & OAuth', Icon: Key },
  { id: 'logs', label: 'Execution Logs', Icon: Clock },
  { id: 'analytics', label: 'Analytics', Icon: Activity },
  { id: 'quickstart', label: 'Quick Connect', Icon: Terminal },
]

export function McpTabs({
  active,
  onSelect,
}: {
  active: McpManagementTab
  onSelect: (tab: McpManagementTab) => void
}) {
  return (
    <div className="flex gap-2 border-b border-white/5 pb-3">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => onSelect(id)}
          className={`flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl transition ${
            active === id
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}
