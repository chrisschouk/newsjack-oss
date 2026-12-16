import type { Dispatch, SetStateAction } from 'react'
import type { ExtractedArticle, GenerationUsage, User } from '../lib/types'
import { usePopupController, type Platform } from './usePopupController'

const TWITTER_LIMIT = 280

export function Popup() {
  const controller = usePopupController()

  if (controller.loading) return <LoadingState />
  if (!controller.user) return <SignedOut onSignIn={controller.signIn} />
  if (!controller.article) {
    return (
      <NoArticle
        user={controller.user}
        isArticlePage={controller.isArticlePage}
        onLogout={controller.logout}
        onOpenApp={controller.openApp}
      />
    )
  }

  return (
    <ArticleWorkspace
      user={controller.user}
      article={controller.article}
      platform={controller.platform}
      setPlatform={controller.setPlatform}
      jack={controller.jack}
      generating={controller.generating}
      usage={controller.usage}
      error={controller.error}
      copied={controller.copied}
      onGenerate={controller.generate}
      onCopy={controller.copy}
      onLogout={controller.logout}
    />
  )
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-500" />
    </div>
  )
}

function SignedOut({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="p-4">
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-white">NewsJack</h1>
        <p className="text-sm text-slate-400 mt-1">Turn a music-industry story into a Jack</p>
      </div>
      <div className="bg-white/5 border border-white/10 rounded-lg p-4 mb-4">
        <p className="text-sm text-slate-300">
          Sign in, open an article and create a Jack grounded in that story.
        </p>
      </div>
      <button
        onClick={onSignIn}
        className="w-full bg-brand-600 text-white py-2 px-4 rounded-lg font-medium hover:bg-brand-500 transition-colors"
      >
        Sign in to NewsJack
      </button>
    </div>
  )
}

interface NoArticleProps {
  user: User
  isArticlePage: boolean
  onLogout: () => void
  onOpenApp: () => void
}

function NoArticle({ user, isArticlePage, onLogout, onOpenApp }: NoArticleProps) {
  const message = isArticlePage
    ? "NewsJack couldn't read this article. Try opening the original publisher's page."
    : 'Open a music-industry article to create a Jack.'

  return (
    <div className="p-4">
      <Header user={user} onLogout={onLogout} />
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4 mt-4">
        <p className="text-sm text-amber-300">{message}</p>
      </div>
      <NewsSources />
      <button
        onClick={onOpenApp}
        className="w-full mt-4 bg-white/10 text-slate-200 py-2 px-4 rounded-lg font-medium hover:bg-white/20 transition-colors"
      >
        Open NewsJack dashboard
      </button>
    </div>
  )
}

interface ArticleWorkspaceProps {
  user: User
  article: ExtractedArticle
  platform: Platform
  setPlatform: Dispatch<SetStateAction<Platform>>
  jack: string
  generating: boolean
  usage: GenerationUsage | null
  error: string
  copied: boolean
  onGenerate: () => void
  onCopy: () => void
  onLogout: () => void
}

function ArticleWorkspace(props: ArticleWorkspaceProps) {
  const allowanceUsed = props.usage !== null && props.usage.used >= props.usage.limit

  return (
    <div className="p-4">
      <Header user={props.user} onLogout={props.onLogout} />
      <ArticlePreview article={props.article} />
      <PlatformSelector platform={props.platform} setPlatform={props.setPlatform} />
      <button
        onClick={props.onGenerate}
        disabled={props.generating || allowanceUsed}
        className="w-full mt-4 bg-brand-600 text-white py-2.5 px-4 rounded-lg font-medium hover:bg-brand-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {props.generating ? 'Creating Jack...' : 'Create Jack'}
      </button>
      <ErrorNotice message={props.error} />
      <JackResult {...props} />
      <UsageFooter usage={props.usage} />
    </div>
  )
}

function ArticlePreview({ article }: { article: ExtractedArticle }) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-lg p-3 mt-4">
      <h2 className="font-medium text-slate-100 text-sm line-clamp-2">{article.title}</h2>
      <p className="text-xs text-slate-400 mt-1">Source: {article.source}</p>
    </div>
  )
}

function platformButtonClass(active: boolean): string {
  const colour = active ? 'bg-brand-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
  return `flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${colour}`
}

function PlatformSelector({
  platform,
  setPlatform,
}: {
  platform: Platform
  setPlatform: Dispatch<SetStateAction<Platform>>
}) {
  return (
    <div className="flex gap-2 mt-4" role="tablist" aria-label="Jack platform">
      {(['twitter', 'linkedin'] as const).map((value) => (
        <button
          key={value}
          onClick={() => setPlatform(value)}
          role="tab"
          aria-selected={platform === value}
          className={platformButtonClass(platform === value)}
        >
          {value === 'twitter' ? 'X' : 'LinkedIn'}
        </button>
      ))}
    </div>
  )
}

function ErrorNotice({ message }: { message: string }) {
  if (!message) return null
  return (
    <div className="mt-3 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
      <p className="text-sm text-red-400">{message}</p>
    </div>
  )
}

function JackResult(props: ArticleWorkspaceProps) {
  if (!props.jack) return null

  return (
    <div className="mt-4">
      <div className="bg-white/5 border border-white/10 rounded-lg p-3">
        <p className="text-sm text-slate-200 whitespace-pre-wrap">{props.jack}</p>
      </div>
      <CharacterCount platform={props.platform} length={props.jack.length} />
      <div className="flex gap-2 mt-3">
        <button
          onClick={props.onCopy}
          className="flex-1 bg-white/10 text-slate-200 py-2 px-3 rounded-lg text-sm font-medium hover:bg-white/20 transition-colors"
        >
          {props.copied ? 'Copied!' : 'Copy Jack'}
        </button>
        <button
          onClick={props.onGenerate}
          disabled={props.generating}
          className="flex-1 bg-white/10 text-slate-200 py-2 px-3 rounded-lg text-sm font-medium hover:bg-white/20 transition-colors disabled:opacity-40"
        >
          Create another
        </button>
      </div>
    </div>
  )
}

function CharacterCount({ platform, length }: { platform: Platform; length: number }) {
  if (platform !== 'twitter') return null
  const overLimit = length > TWITTER_LIMIT
  const colour = overLimit ? 'text-red-400 font-medium' : 'text-slate-500'
  return (
    <p className={`text-xs mt-1.5 text-right ${colour}`}>
      {length}/{TWITTER_LIMIT}
      {overLimit && ', over the X limit. Create another Jack.'}
    </p>
  )
}

function UsageFooter({ usage }: { usage: GenerationUsage | null }) {
  if (!usage) return null
  return (
    <div className="mt-4 pt-3 border-t border-white/10">
      <p className="text-xs text-slate-400 text-center">
        {usage.used} / {usage.limit} Jacks today ({usage.tier})
      </p>
    </div>
  )
}

function Header({ user, onLogout }: { user: User; onLogout: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-lg font-bold text-white">NewsJack</h1>
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-400">{user.email}</span>
        <button
          onClick={onLogout}
          className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
        >
          Log out
        </button>
      </div>
    </div>
  )
}

const NEWS_SOURCES = [
  { name: 'Music Business Worldwide', url: 'https://musicbusinessworldwide.com' },
  { name: 'Hypebot', url: 'https://hypebot.com' },
  { name: 'Digital Music News', url: 'https://digitalmusicnews.com' },
  { name: 'Music Ally', url: 'https://musically.com' },
  { name: 'Music Week', url: 'https://musicweek.com' },
  { name: 'Record of the Day', url: 'https://recordoftheday.com' },
  { name: 'CMU', url: 'https://completemusicupdate.com' },
  { name: 'The Music Network', url: 'https://themusicnetwork.com' },
] as const

function NewsSources() {
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
        Music-industry sources
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {NEWS_SOURCES.map((source) => (
          <button
            key={source.url}
            onClick={() => chrome.tabs.create({ url: source.url })}
            className="text-left px-2 py-1.5 text-xs bg-white/5 border border-white/10 text-slate-300 rounded hover:bg-white/10 transition-colors truncate"
          >
            {source.name}
          </button>
        ))}
      </div>
    </div>
  )
}
