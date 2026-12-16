import { Check, CheckCircle2, Copy, Loader2, Plus } from 'lucide-react'
import type { ApiKeyItem } from './types'

function NewKeyBanner({
  rawKey,
  copied,
  onCopy,
  onDismiss,
}: {
  rawKey: string
  copied: boolean
  onCopy: () => void
  onDismiss: () => void
}) {
  return (
    <div className="p-4 bg-emerald-950/60 border border-emerald-500/30 rounded-xl space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          New API key created. Save it now because it won&apos;t be shown again.
        </span>
        <button onClick={onDismiss} className="text-xs text-slate-400 hover:text-slate-200">
          Dismiss
        </button>
      </div>
      <div className="flex items-center justify-between bg-black/50 p-2.5 rounded-lg border border-emerald-500/20">
        <code className="text-xs font-mono text-emerald-200 select-all">{rawKey}</code>
        <button
          onClick={onCopy}
          className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </div>
  )
}

function KeyRow({ item, onRevoke }: { item: ApiKeyItem; onRevoke: () => void }) {
  const lastActive = item.last_used_at
    ? new Date(item.last_used_at).toLocaleTimeString('en-GB')
    : 'Never'

  return (
    <tr className="hover:bg-slate-900/40">
      <td className="p-3 font-semibold text-slate-200">{item.name}</td>
      <td className="p-3 text-slate-500">Hidden after creation</td>
      <td className="p-3 text-slate-400">
        {new Date(item.created_at).toLocaleDateString('en-GB')}
      </td>
      <td className="p-3 text-slate-400">{lastActive}</td>
      <td className="p-3 text-right">
        <button onClick={onRevoke} className="text-xs text-red-400 hover:text-red-300 font-medium">
          Revoke
        </button>
      </td>
    </tr>
  )
}

function KeysTable({ keys, onRevoke }: { keys: ApiKeyItem[]; onRevoke: (id: string) => void }) {
  return (
    <div className="border border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-mono">
          <tr>
            <th className="p-3">Key Label</th>
            <th className="p-3">Secret</th>
            <th className="p-3">Created</th>
            <th className="p-3">Last Active</th>
            <th className="p-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
          {keys.map((item) => (
            <KeyRow key={item.id} item={item} onRevoke={() => onRevoke(item.id)} />
          ))}
          {keys.length === 0 && (
            <tr>
              <td className="p-4 text-slate-500" colSpan={5}>
                No active API keys.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export function ApiKeysTab({
  keys,
  newKeyName,
  setNewKeyName,
  generatedRawKey,
  dismissGeneratedKey,
  copiedKey,
  copy,
  isCreatingKey,
  createKey,
  revokeKey,
}: {
  keys: ApiKeyItem[]
  newKeyName: string
  setNewKeyName: (value: string) => void
  generatedRawKey: string | null
  dismissGeneratedKey: () => void
  copiedKey: string | null
  copy: (text: string, id: string) => void
  isCreatingKey: boolean
  createKey: () => void
  revokeKey: (id: string) => void
}) {
  return (
    <div className="space-y-6">
      {generatedRawKey && (
        <NewKeyBanner
          rawKey={generatedRawKey}
          copied={copiedKey === 'new-key'}
          onCopy={() => copy(generatedRawKey, 'new-key')}
          onDismiss={dismissGeneratedKey}
        />
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          placeholder="Key label, e.g. 'Claude Desktop MacBook' or 'Cursor AI'..."
          value={newKeyName}
          onChange={(event) => setNewKeyName(event.target.value)}
          className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
        />
        <button
          onClick={createKey}
          disabled={isCreatingKey || !newKeyName.trim()}
          className="btn-gradient px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {isCreatingKey ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Plus className="w-3.5 h-3.5" />
          )}
          <span>Generate New API Key</span>
        </button>
      </div>

      <KeysTable keys={keys} onRevoke={revokeKey} />
    </div>
  )
}
