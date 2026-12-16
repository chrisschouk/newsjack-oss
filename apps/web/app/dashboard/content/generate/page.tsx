'use client'

import { ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { OutputControlsPanel } from '@/components/ControlDials'
import { StatusAnnouncer } from '@/components/StatusAnnouncer'
import { resolveFormat } from '@/lib/formats'
import { LinkedInConnectionNotice } from '../LinkedInConnectionNotice'
import { CreateJackButton } from './CreateJackButton'
import { GeneratedJackPanel } from './GeneratedJackPanel'
import { FormatPicker, PlatformPicker } from './JackChoices'
import { StorySummary } from './StorySummary'
import { WriterNotes } from './WriterNotes'
import { useGenerationSession } from './useGenerationSession'

function MissingStory({ message }: { message: string }) {
  return (
    <div className="text-center py-12">
      <p className="text-slate-300 mb-4">{message}</p>
      <Link
        href="/dashboard/stories"
        className="inline-flex items-center gap-2 text-brand-400 hover:text-brand-300"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Stories
      </Link>
    </div>
  )
}

export default function GeneratePage() {
  const session = useGenerationSession()
  const workspace = session.workspace

  if (session.loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
      </div>
    )
  }
  if (!session.story) return <MissingStory message={session.error ?? 'Story not found'} />

  return (
    <div className="max-w-3xl">
      <Link
        href="/dashboard/stories"
        className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Stories
      </Link>

      <StorySummary story={session.story} />
      <WriterNotes value={session.notes} onChange={session.setNotes} />
      <PlatformPicker
        selected={workspace.platform}
        onSelect={(platform) => session.choose({ type: 'choose_platform', platform })}
      />
      <FormatPicker
        platform={workspace.platform}
        selected={workspace.format}
        onSelect={(format) => session.choose({ type: 'choose_format', format })}
      />
      <OutputControlsPanel
        value={workspace.controls}
        onChange={session.updateControls}
        defaults={workspace.savedDefaults}
        format={resolveFormat(workspace.platform, workspace.format)}
      />

      <StatusAnnouncer message={session.status} />
      <LinkedInConnectionNotice platform={workspace.platform} />
      <CreateJackButton
        platform={workspace.platform}
        loading={session.isGenerating}
        onCreate={session.generate}
      />

      {session.error && (
        <div
          role="alert"
          className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400"
        >
          {session.error}
        </div>
      )}

      <GeneratedJackPanel
        workspace={workspace}
        copied={session.copied}
        loading={session.isGenerating}
        resultRef={session.resultRef}
        headingRef={session.resultHeadingRef}
        onCopy={session.copyJack}
        onRegenerate={session.generate}
        onChanged={session.changePost}
        onStatus={session.setStatus}
      />
    </div>
  )
}
