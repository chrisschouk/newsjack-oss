'use client'

/**
 * One post in the library. Client-side for two reasons: long posts collapse
 * behind "Show more" (a full LinkedIn deep-dive rendered in full is most of
 * what made the library feel like one endless scroll), and deleting a post
 * needs an interactive confirm.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { FileText, Twitter, Linkedin, Mail, Instagram, Trash2, Loader2 } from 'lucide-react'
import { CopyButton } from './CopyButton'
import { PublishButton } from './PublishButton'
import { RefineControls, type RefineOutcome } from '@/components/RefineControls'
import { PostEditor, type EditOutcome } from '@/components/PostEditor'
import { PostStatusBadge } from '@/components/PostStatusBadge'
import { ScheduleControl, type ScheduleOutcome } from '@/components/ScheduleControl'
import { FORMATS, type Platform } from '@/lib/formats'
import { HEAT_OPTIONS, type ControlsOverride } from '@/lib/controls'
import type { Database } from '@/lib/database.types'

export interface LibraryPost {
  id: string
  story_id: string | null
  platform: 'twitter' | 'linkedin' | 'newsletter' | 'instagram'
  content: string
  format: string | null
  controls: ControlsOverride | null
  is_published: boolean
  status: string | null
  scheduled_for: string | null
  published_at: string | null
  published_url: string | null
  created_at: string
  refine_count: number | null
  original_content: string | null
  story?: {
    title: string
    source_name: string | null
  } | null
}

const platformIcons: Record<string, typeof Twitter> = {
  twitter: Twitter,
  linkedin: Linkedin,
  newsletter: Mail,
  instagram: Instagram,
}

const platformColors: Record<string, string> = {
  twitter: 'bg-sky-500',
  linkedin: 'bg-blue-600',
  newsletter: 'bg-purple-500',
  instagram: 'bg-pink-500',
}

/** Longer than this and the card collapses. Roughly a full tweet plus a line. */
const COLLAPSE_ABOVE = 320

function formatLabel(post: LibraryPost): string | null {
  if (!post.format) return null
  const list = FORMATS[post.platform as Platform]
  return list?.find((f) => f.id === post.format)?.label ?? null
}

function heatLabel(controls: ControlsOverride | null): string | null {
  if (!controls || typeof controls.heat !== 'number') return null
  return HEAT_OPTIONS.find((o) => o.value === controls.heat)?.label ?? null
}

/**
 * The post as text, collapsed past COLLAPSE_ABOVE. The expanded flag is the
 * card's rather than this component's because a refine expands it from outside.
 */
function CollapsibleBody({
  content,
  expanded,
  onToggle,
}: {
  content: string
  expanded: boolean
  onToggle: () => void
}) {
  const isLong = content.length > COLLAPSE_ABOVE
  const shown = isLong && !expanded ? `${content.slice(0, COLLAPSE_ABOVE).trimEnd()}…` : content

  return (
    <>
      <p className="text-slate-200 whitespace-pre-wrap mb-2">{shown}</p>
      {isLong && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="text-sm text-brand-400 hover:text-brand-300 transition-colors mb-2"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </>
  )
}

function PostHeader({
  post,
  status,
  scheduledFor,
}: {
  post: LibraryPost
  status: string | null
  scheduledFor: string | null
}) {
  const Icon = platformIcons[post.platform] || FileText
  const colour = platformColors[post.platform] || 'bg-gray-500'
  const format = formatLabel(post)
  const heat = heatLabel(post.controls)
  return (
    <div className="flex items-start gap-3 sm:gap-4">
      <div className={`shrink-0 w-10 h-10 rounded-lg ${colour} flex items-center justify-center`}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div className="flex items-center gap-2 mb-2 flex-wrap pt-2">
        <span className="text-sm font-medium text-slate-100 capitalize">{post.platform}</span>
        {format && <PostTag>{format}</PostTag>}
        {heat && <PostTag>{heat}</PostTag>}
        <PostStatusBadge status={status} scheduledFor={scheduledFor} />
      </div>
    </div>
  )
}

function PostTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-slate-300">{children}</span>
  )
}

function EditableBody({
  post,
  content,
  expanded,
  editing,
  onContent,
  onExpand,
}: {
  post: LibraryPost
  content: string
  expanded: boolean
  editing: boolean
  onContent: (result: EditOutcome) => void
  onExpand: () => void
}) {
  if (!editing) {
    return <CollapsibleBody content={content} expanded={expanded} onToggle={onExpand} />
  }
  return (
    <PostEditor
      className="mb-2"
      contentId={post.id}
      content={content}
      platform={post.platform}
      format={post.format}
      onSaved={onContent}
    />
  )
}

function EditorToggles({
  editing,
  refining,
  onEdit,
  onRefine,
}: {
  editing: boolean
  refining: boolean
  onEdit: () => void
  onRefine: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 mb-2">
      <button
        type="button"
        onClick={onEdit}
        aria-expanded={editing}
        className="text-sm text-brand-400 hover:text-brand-300"
      >
        {editing ? 'Done editing' : 'Edit text'}
      </button>
      <button
        type="button"
        onClick={onRefine}
        aria-expanded={refining}
        className="text-sm text-brand-400 hover:text-brand-300"
      >
        {refining ? 'Done adjusting' : 'Adjust this post'}
      </button>
    </div>
  )
}

function RefinementPanel({
  shown,
  postId,
  refineCount,
  canRevert,
  onRefined,
}: {
  shown: boolean
  postId: string
  refineCount: number
  canRevert: boolean
  onRefined: (result: RefineOutcome) => void
}) {
  if (!shown) return null
  return (
    <RefineControls
      className="mb-3"
      contentId={postId}
      refineCount={refineCount}
      canRevert={canRevert}
      onRefined={onRefined}
    />
  )
}

function PostMetadata({ post, error }: { post: LibraryPost; error: string | null }) {
  return (
    <>
      <div className="flex items-center gap-4 text-sm text-slate-400">
        {post.story && <span className="truncate max-w-xs">From: {post.story.title}</span>}
        <span>
          {new Date(post.created_at).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Europe/London',
          })}
        </span>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-400">
          {error}
        </p>
      )}
    </>
  )
}

function DeleteControl({
  confirming,
  deleting,
  onConfirm,
  onDelete,
  onCancel,
}: {
  confirming: boolean
  deleting: boolean
  onConfirm: () => void
  onDelete: () => void
  onCancel: () => void
}) {
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={onConfirm}
        aria-label="Delete this post"
        title="Delete this post"
        className="shrink-0 inline-flex items-center justify-center w-10 h-10 border border-white/10 rounded-lg text-slate-400 hover:text-red-300 hover:border-red-500/25 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    )
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={onDelete}
        disabled={deleting}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25 disabled:opacity-50"
      >
        {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
        Delete
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={deleting}
        className="px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200"
      >
        Cancel
      </button>
    </span>
  )
}

export function ContentCard({ post }: { post: LibraryPost }) {
  const router = useRouter()
  const [expanded, setExpanded] = useState(false)
  // Refining rewrites the row, so the card holds the live copy rather than
  // re-reading the server component's props. router.refresh() would work but
  // would re-render the whole list for one edited card.
  const [content, setContent] = useState(post.content)
  const [refineCount, setRefineCount] = useState(post.refine_count ?? 0)
  const [canRevert, setCanRevert] = useState(Boolean(post.original_content))
  const [refining, setRefining] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // Scheduling rewrites the row the same way refining does, so the badge and
  // the control read the card's copy rather than waiting for a server refresh.
  const [status, setStatus] = useState<string | null>(post.status)
  const [scheduledFor, setScheduledFor] = useState<string | null>(post.scheduled_for)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    const supabase = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
    // The "manage own content" RLS policy already scopes this to the signed-in
    // user, so no API route is needed.
    const { error: deleteError } = await supabase
      .from('generated_content')
      .delete()
      .eq('id', post.id)
    if (deleteError) {
      setError('Could not delete that post. Try again.')
      setDeleting(false)
      setConfirming(false)
      return
    }
    router.refresh()
  }

  return (
    <div className="glass-card p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <PostHeader post={post} status={status} scheduledFor={scheduledFor} />
          <EditableBody
            post={post}
            content={content}
            expanded={expanded}
            editing={editing}
            onExpand={() => setExpanded((value) => !value)}
            onContent={(result) => {
              setContent(result.content)
              setRefineCount(result.refineCount)
              setCanRevert(result.canRevert)
            }}
          />
          <EditorToggles
            editing={editing}
            refining={refining}
            onEdit={() => setEditing((value) => !value)}
            onRefine={() => setRefining((value) => !value)}
          />
          <ScheduleControl
            className="mb-3"
            contentId={post.id}
            status={status}
            scheduledFor={scheduledFor}
            onScheduled={(result: ScheduleOutcome) => {
              setStatus(result.status)
              setScheduledFor(result.scheduledFor)
            }}
          />
          <RefinementPanel
            shown={refining}
            postId={post.id}
            refineCount={refineCount}
            canRevert={canRevert}
            onRefined={(result) => {
              setContent(result.content)
              setRefineCount(result.refineCount)
              setCanRevert(result.canRevert)
              setExpanded(true)
            }}
          />
          <PostMetadata post={post} error={error} />
        </div>
        <div className="flex flex-row flex-wrap items-start gap-2 sm:shrink-0">
          <CopyButton content={content} />
          <PublishButton
            contentId={post.id}
            platform={post.platform}
            publishedUrl={post.published_url}
          />
          <DeleteControl
            confirming={confirming}
            deleting={deleting}
            onConfirm={() => setConfirming(true)}
            onDelete={handleDelete}
            onCancel={() => setConfirming(false)}
          />
        </div>
      </div>
    </div>
  )
}
