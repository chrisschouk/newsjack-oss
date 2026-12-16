'use client'

import { useState } from 'react'
import type { McpToolDoc } from '@/lib/mcp/documentation'
import {
  AlertCircle,
  Check,
  ChevronRight,
  Code,
  Copy,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react'

const CATEGORIES = [
  'all',
  'stories',
  'generation',
  'voice',
  'sources',
  'schedule',
  'analytics',
  'system',
]
type CopyText = (text: string, key: string) => void

export default function McpDocsClient({ tools }: { tools: McpToolDoc[] }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [selected, setSelected] = useState(tools[0]?.name || 'list_stories')
  const [copied, setCopied] = useState<string | null>(null)

  const query = search.toLowerCase()
  const filtered = tools.filter((tool) => {
    const inCategory = category === 'all' || tool.category === category
    const matches = [tool.name, tool.title, tool.description].some((value) =>
      value.toLowerCase().includes(query)
    )
    return inCategory && matches
  })
  const active = tools.find((tool) => tool.name === selected) || tools[0]

  function copy(text: string, key: string) {
    void navigator.clipboard.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <ToolSidebar
        tools={filtered}
        search={search}
        category={category}
        selected={selected}
        setSearch={setSearch}
        setCategory={setCategory}
        setSelected={setSelected}
      />
      <div className="lg:col-span-8 space-y-6">
        {active && <ToolDocument doc={active} copied={copied} copy={copy} />}
      </div>
    </div>
  )
}

function ToolSidebar({
  tools,
  search,
  category,
  selected,
  setSearch,
  setCategory,
  setSelected,
}: {
  tools: McpToolDoc[]
  search: string
  category: string
  selected: string
  setSearch: (value: string) => void
  setCategory: (value: string) => void
  setSelected: (value: string) => void
}) {
  return (
    <div className="lg:col-span-4 bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sticky top-24">
      <div className="relative mb-4">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          placeholder="Search tools and parameters..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 transition"
        />
      </div>
      <div className="flex flex-wrap gap-1.5 mb-4 pb-3 border-b border-slate-800/80">
        {CATEGORIES.map((name) => (
          <button
            key={name}
            onClick={() => setCategory(name)}
            className={`text-[11px] font-medium px-2.5 py-1 rounded-lg capitalize transition ${
              category === name
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="space-y-1 max-h-[600px] overflow-y-auto pr-1 custom-scrollbar">
        {tools.map((tool) => (
          <ToolLink
            key={tool.name}
            tool={tool}
            active={selected === tool.name}
            select={setSelected}
          />
        ))}
        {tools.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-6">No tools match your filter.</p>
        )}
      </div>
    </div>
  )
}

function ToolLink({
  tool,
  active,
  select,
}: {
  tool: McpToolDoc
  active: boolean
  select: (name: string) => void
}) {
  const state = active
    ? 'bg-cyan-950/60 text-cyan-200 border border-cyan-500/30 font-medium'
    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
  return (
    <button
      onClick={() => select(tool.name)}
      className={`w-full text-left px-3 py-2.5 rounded-xl transition flex items-center justify-between group ${state}`}
    >
      <div>
        <p className="text-xs font-mono font-semibold text-slate-200 group-hover:text-cyan-300 transition">
          {tool.name}
        </p>
        <p className="text-[11px] text-slate-400 truncate max-w-[220px]">{tool.title}</p>
      </div>
      <ChevronRight
        className={`w-4 h-4 text-slate-600 transition group-hover:text-cyan-400 ${active ? 'rotate-90 text-cyan-400' : ''}`}
      />
    </button>
  )
}

function ToolDocument({
  doc,
  copied,
  copy,
}: {
  doc: McpToolDoc
  copied: string | null
  copy: CopyText
}) {
  const request = { jsonrpc: '2.0', id: 'req_001', ...doc.exampleCall }
  const curl = `curl -X POST https://newsjack.cc/api/mcp \\\n  -H "Authorization: Bearer $NEWSJACK_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ ...request, id: 1 }, null, 2)}'`
  return (
    <div className="bg-slate-900/60 border border-slate-800/90 rounded-2xl p-6 md:p-8 space-y-8">
      <ToolHeader doc={doc} />
      <RequiredScopes scopes={doc.requiredScopes} />
      <Parameters doc={doc} />
      <CodeExample
        title="JSON-RPC request example"
        code={JSON.stringify(request, null, 2)}
        copyLabel="Copy JSON"
        copyKey="rpc-call"
        copied={copied}
        copy={copy}
      />
      <CodeExample
        title="cURL command"
        code={curl}
        copyLabel="Copy cURL"
        copyKey="curl-cmd"
        copied={copied}
        copy={copy}
        accent
      />
      <ErrorScenarios scenarios={doc.errorScenarios} />
    </div>
  )
}

function ToolHeader({ doc }: { doc: McpToolDoc }) {
  const hints = [
    [
      doc.annotations.readOnlyHint,
      'Read only',
      'bg-emerald-950/70 border-emerald-500/30 text-emerald-300',
    ],
    [
      doc.annotations.destructiveHint,
      'Destructive action',
      'bg-red-950/70 border-red-500/30 text-red-300',
    ],
    [
      doc.annotations.openWorldHint,
      'AI / external world',
      'bg-purple-950/70 border-purple-500/30 text-purple-300',
    ],
    [
      doc.annotations.idempotentHint,
      'Idempotent',
      'bg-blue-950/70 border-blue-500/30 text-blue-300',
    ],
  ] as const
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-cyan-950 border border-cyan-500/30 text-cyan-300 uppercase tracking-wider">
          {doc.category}
        </span>
        {hints
          .filter(([shown]) => shown)
          .map(([, label, colour]) => (
            <span
              key={label}
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${colour}`}
            >
              {label}
            </span>
          ))}
      </div>
      <h2 className="text-2xl font-bold font-mono text-slate-100">{doc.name}</h2>
      <p className="text-sm font-medium text-cyan-400 mt-1">{doc.title}</p>
      <p className="text-sm text-slate-300 mt-3 leading-relaxed">{doc.description}</p>
    </div>
  )
}

function RequiredScopes({ scopes }: { scopes: string[] }) {
  return (
    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
        <div>
          <p className="text-xs font-semibold text-slate-200">Required OAuth / API scopes</p>
          <p className="text-xs text-slate-400">
            {scopes.length > 0 ? (
              scopes.map((scope) => (
                <code key={scope} className="mr-2 text-cyan-300 font-mono">
                  {scope}
                </code>
              ))
            ) : (
              <span className="text-emerald-400 font-medium">
                Public / no authorisation required
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}

function Parameters({ doc }: { doc: McpToolDoc }) {
  if (doc.parameters.length === 0) {
    return (
      <section>
        <SectionTitle icon={Code}>Input parameters</SectionTitle>
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 text-xs text-slate-400">
          This tool takes no required input parameters.
        </div>
      </section>
    )
  }
  return (
    <section>
      <SectionTitle icon={Code}>Input parameters</SectionTitle>
      <div className="border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-mono">
            <tr>
              <th className="p-3">Parameter</th>
              <th className="p-3">Type</th>
              <th className="p-3">Requirement</th>
              <th className="p-3">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 bg-slate-950/30">
            {doc.parameters.map((parameter) => (
              <tr key={parameter.name} className="hover:bg-slate-900/40">
                <td className="p-3 font-mono font-semibold text-cyan-300">{parameter.name}</td>
                <td className="p-3 font-mono text-slate-400">{parameter.type}</td>
                <td className="p-3">
                  <ParameterRequirement parameter={parameter} />
                </td>
                <td className="p-3 text-slate-300 leading-relaxed">{parameter.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ParameterRequirement({ parameter }: { parameter: McpToolDoc['parameters'][number] }) {
  if (parameter.required) {
    return (
      <span className="text-amber-400 font-medium font-mono text-[10px] bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-500/20">
        REQUIRED
      </span>
    )
  }
  return (
    <span className="text-slate-400 font-mono text-[10px]">
      optional{parameter.default !== undefined ? ` (default: ${parameter.default})` : ''}
    </span>
  )
}

function SectionTitle({ icon: Icon, children }: { icon: typeof Code; children: React.ReactNode }) {
  return (
    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
      <Icon className="w-4 h-4 text-cyan-400" />
      <span>{children}</span>
    </h3>
  )
}

function CodeExample({
  title,
  code,
  copyLabel,
  copyKey,
  copied,
  copy,
  accent = false,
}: {
  title: string
  code: string
  copyLabel: string
  copyKey: string
  copied: string | null
  copy: CopyText
  accent?: boolean
}) {
  const isCopied = copied === copyKey
  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <SectionTitle icon={Terminal}>{title}</SectionTitle>
        <button
          onClick={() => copy(code, copyKey)}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 transition"
        >
          {isCopied ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{isCopied ? 'Copied' : copyLabel}</span>
        </button>
      </div>
      <div className="relative bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-x-auto">
        <pre className={`font-mono text-xs ${accent ? 'text-cyan-300' : 'text-slate-300'}`}>
          {code}
        </pre>
      </div>
    </section>
  )
}

function ErrorScenarios({ scenarios }: { scenarios: McpToolDoc['errorScenarios'] }) {
  return (
    <section>
      <SectionTitle icon={AlertCircle}>Error handling and recovery</SectionTitle>
      <div className="space-y-2.5">
        {scenarios.map((scenario) => (
          <div
            key={`${scenario.condition}-${scenario.recovery}`}
            className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <span className="text-slate-300 font-medium">{scenario.condition}</span>
            <span className="text-cyan-300 font-mono text-[11px] bg-cyan-950/40 px-2 py-1 rounded border border-cyan-500/20">
              ➔ {scenario.recovery}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
