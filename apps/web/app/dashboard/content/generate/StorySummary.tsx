import type { Story } from './types'

export function StorySummary({ story }: { story: Story }) {
  return (
    <div className="glass-card p-6 mb-6">
      <h1 className="text-xl font-semibold text-slate-100 mb-2">{story.title}</h1>
      {story.summary && <p className="text-slate-300 mb-3">{story.summary}</p>}
      <div className="flex items-center gap-4 text-sm text-slate-400">
        {story.source_name && <span>{story.source_name}</span>}
        {story.url && (
          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-400 hover:text-brand-300"
          >
            View source
          </a>
        )}
      </div>
    </div>
  )
}
