import { Linkedin, Mail, Twitter } from 'lucide-react'
import { FORMATS, type Platform } from '@/lib/formats'

export const PLATFORMS: {
  id: Platform
  name: string
  icon: typeof Twitter
  description: string
}[] = [
  {
    id: 'twitter',
    name: 'Twitter / X',
    icon: Twitter,
    description: 'Short, punchy post under 280 characters',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    icon: Linkedin,
    description: 'Professional thought leadership post',
  },
  {
    id: 'newsletter',
    name: 'Newsletter',
    icon: Mail,
    description: 'Email snippet with subject line',
  },
]

function Pill({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm transition-colors ${
        selected
          ? 'border-brand-500 bg-brand-500/10 text-brand-300'
          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/20'
      }`}
    >
      {children}
    </button>
  )
}

export function PlatformPicker({
  selected,
  onSelect,
}: {
  selected: Platform
  onSelect: (platform: Platform) => void
}) {
  return (
    <div className="mb-5">
      <h2 className="text-sm font-medium text-slate-400 mb-2">Platform</h2>
      <div className="flex flex-wrap gap-2">
        {PLATFORMS.map((platform) => {
          const Icon = platform.icon
          return (
            <Pill
              key={platform.id}
              selected={selected === platform.id}
              onClick={() => onSelect(platform.id)}
            >
              <Icon className="w-4 h-4" />
              {platform.name}
            </Pill>
          )
        })}
      </div>
    </div>
  )
}

export function FormatPicker({
  platform,
  selected,
  onSelect,
}: {
  platform: Platform
  selected: string
  onSelect: (format: string) => void
}) {
  const formats = FORMATS[platform]
  const current = formats.find((format) => format.id === selected)
  return (
    <div className="mb-5">
      <h2 className="text-sm font-medium text-slate-400 mb-2">Format</h2>
      <div className="flex flex-wrap gap-2">
        {formats.map((format) => (
          <Pill
            key={format.id}
            selected={selected === format.id}
            onClick={() => onSelect(format.id)}
          >
            {format.label}
          </Pill>
        ))}
      </div>
      {current && <p className="text-xs text-slate-500 mt-2">{current.description}</p>}
    </div>
  )
}
