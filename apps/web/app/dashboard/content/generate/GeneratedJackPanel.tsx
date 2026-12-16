import type { RefObject } from 'react'
import { BookOpen, Check, Copy, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { PostEditor, type EditOutcome } from '@/components/PostEditor'
import { RefineControls, type RefineOutcome } from '@/components/RefineControls'
import type { PostWorkspaceState } from '@/lib/post-workspace'

const UNLIMITED_FROM = 999

function CopyButton({ copied, onCopy }: { copied: boolean; onCopy: () => void }) {
  return (
    <button
      onClick={onCopy}
      className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors text-sm"
    >
      {copied ? (
        <>
          <Check className="w-4 h-4 text-emerald-400" />
          <span className="text-emerald-400">Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-4 h-4" />
          Copy
        </>
      )}
    </button>
  )
}

function VoiceGuidance({ voice }: { voice: PostWorkspaceState['voice'] }) {
  if (!voice) return null
  if (voice.used) {
    return (
      <p className="mt-2 text-xs text-emerald-400 flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5" />
        Written in your voice
      </p>
    )
  }

  let message = "This is NewsJack's house voice. Train your own voice so each Jack sounds like you."
  if (voice.status === 'no-signal') {
    message =
      "Your voice profile is saved but empty, so this used NewsJack's house voice. Add a tone, a sample post or some words to avoid."
  } else if (voice.canUse) {
    message =
      "This used NewsJack's house voice. Add your tone and a few real posts so the next Jack sounds like you."
  }

  return (
    <p className="mt-2 text-xs text-slate-400">
      {message}{' '}
      <a
        href={voice.canUse ? '/dashboard/settings' : '/dashboard/billing'}
        className="text-brand-400 hover:text-brand-300"
      >
        {voice.canUse ? 'Set up your voice' : 'Upgrade for your voice'}
      </a>
    </p>
  )
}

function JackQualityNotes({
  voice,
  slop,
  controlsChanged,
}: {
  voice: PostWorkspaceState['voice']
  slop: PostWorkspaceState['slop']
  controlsChanged: boolean
}) {
  return (
    <>
      <VoiceGuidance voice={voice} />
      {slop?.stillDirty && (
        <p className="mt-2 text-xs text-amber-300">
          This Jack still has AI-sounding patterns after cleanup. Edit it before publishing, or
          create another.
        </p>
      )}
      {controlsChanged && (
        <p className="mt-3 text-xs text-amber-300">
          Output controls changed. Create another Jack to apply them.
        </p>
      )}
    </>
  )
}

function EditablePost({
  workspace,
  onChanged,
  onSaved,
}: {
  workspace: PostWorkspaceState
  onChanged: (result: EditOutcome | RefineOutcome) => void
  onSaved: (result: EditOutcome) => void
}) {
  const post = workspace.post
  const jack = workspace.jack
  if (!jack) return null
  if (!post) {
    return (
      <div className="glass-card p-6">
        <pre className="whitespace-pre-wrap font-sans text-slate-200">{jack}</pre>
      </div>
    )
  }

  return (
    <>
      <PostEditor
        contentId={post.id}
        content={jack}
        platform={workspace.platform}
        format={workspace.format}
        onSaved={onSaved}
      />
      <RefineControls
        className="mt-3"
        contentId={post.id}
        refineCount={post.refineCount}
        canRevert={post.canRevert}
        onRefined={onChanged}
      />
    </>
  )
}

export function GeneratedJackPanel({
  workspace,
  copied,
  loading,
  resultRef,
  headingRef,
  onCopy,
  onRegenerate,
  onChanged,
  onStatus,
}: {
  workspace: PostWorkspaceState
  copied: boolean
  loading: boolean
  resultRef: RefObject<HTMLDivElement | null>
  headingRef: RefObject<HTMLHeadingElement | null>
  onCopy: () => void
  onRegenerate: () => void
  onChanged: (result: EditOutcome | RefineOutcome) => void
  onStatus: (message: string) => void
}) {
  if (!workspace.jack) return null

  function saved(result: EditOutcome) {
    onChanged(result)
    onStatus(`Saved, ${result.content.length} characters.`)
  }

  return (
    <div ref={resultRef} className="mt-6 scroll-mt-20">
      <div className="flex items-center justify-between mb-3">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-medium text-slate-100 focus:outline-none"
        >
          Your Jack
        </h2>
        <div className="flex items-center gap-2">
          {workspace.usage && Number(workspace.usage.limit) < UNLIMITED_FROM && (
            <span className="text-sm text-slate-400">
              {workspace.usage.used} / {workspace.usage.limit} today
            </span>
          )}
          <CopyButton copied={copied} onCopy={onCopy} />
        </div>
      </div>

      <EditablePost workspace={workspace} onChanged={onChanged} onSaved={saved} />
      <JackQualityNotes
        voice={workspace.voice}
        slop={workspace.slop}
        controlsChanged={workspace.dialsChanged}
      />

      <div className="mt-4 flex items-center gap-5 text-sm text-slate-400">
        <button
          onClick={onRegenerate}
          disabled={loading}
          className="inline-flex items-center gap-2 hover:text-slate-200 transition-colors disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          Create another
        </button>
        <Link
          href="/dashboard/content"
          className="inline-flex items-center gap-2 hover:text-slate-200 transition-colors"
        >
          <BookOpen className="w-4 h-4" />
          Post Library
        </Link>
      </div>
    </div>
  )
}
