'use client'

import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { getMyOutputDefaults } from '@/app/dashboard/settings/voice-actions'
import { track } from '@/lib/analytics'
import { resolveControls, type OutputControls } from '@/lib/controls'
import { createClient } from '@/lib/supabase/client'
import {
  initialPostWorkspace,
  postWorkspaceReducer,
  type PostWorkspaceAction,
} from '@/lib/post-workspace'
import type { EditOutcome } from '@/components/PostEditor'
import type { RefineOutcome } from '@/components/RefineControls'
import type { GenerateResponse, Story } from './types'

const CONTROLS_STORAGE_KEY = 'newsjack:output-controls'

interface SearchParamsLike {
  get(name: string): string | null
}

function linkedStory(params: SearchParamsLike, storyId: string | null): Story | null {
  if (storyId) return null
  const title = params.get('title')
  const url = params.get('url')
  if (!title || !url) return null
  return {
    id: '',
    title,
    summary: params.get('summary'),
    source_name: params.get('src'),
    url,
  }
}

async function loadStory(
  supabase: ReturnType<typeof createClient>,
  storyId: string | null,
  inlineStory: Story | null
): Promise<Story> {
  if (!storyId) {
    if (inlineStory) return inlineStory
    throw new Error('No Story selected')
  }

  const { data, error } = await supabase
    .from('stories')
    .select('id, title, summary, source_name, url')
    .eq('id', storyId)
    .single()
  if (error || !data) throw new Error('Story not found')
  return data
}

function readStoredControls(): OutputControls | null {
  try {
    const raw = window.localStorage.getItem(CONTROLS_STORAGE_KEY)
    return raw ? resolveControls(null, JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function generationPayload(
  story: Story,
  platform: string,
  format: string,
  controls: OutputControls,
  notes: string
) {
  const writerNotes = notes.trim() ? { notes: notes.trim() } : {}
  if (story.id) return { storyId: story.id, platform, format, controls, ...writerNotes }
  return {
    platform,
    format,
    controls,
    ...writerNotes,
    article: {
      title: story.title,
      description: story.summary ?? '',
      source: story.source_name ?? '',
      url: story.url ?? '',
    },
  }
}

async function requestJack(
  story: Story,
  platform: string,
  format: string,
  controls: OutputControls,
  notes: string
): Promise<GenerateResponse> {
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(generationPayload(story, platform, format, controls, notes)),
  })
  const data: GenerateResponse = await response.json()
  if (!response.ok) throw new Error(data.error || 'Failed to create a Jack')
  return data
}

function useStorySelection() {
  const searchParams = useSearchParams()
  const storyId = searchParams.get('story')
  const inlineStory = useMemo(() => linkedStory(searchParams, storyId), [searchParams, storyId])
  const supabase = useMemo(createClient, [])
  const [story, setStory] = useState<Story | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    void loadStory(supabase, storyId, inlineStory)
      .then((selected) => {
        if (current) setStory(selected)
      })
      .catch((reason) => {
        if (current) setError(reason instanceof Error ? reason.message : 'Story not found')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [inlineStory, storyId, supabase])

  return { story, loading, error }
}

export function useGenerationSession() {
  const selection = useStorySelection()
  const [workspace, dispatch] = useReducer(postWorkspaceReducer, initialPostWorkspace())
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState('')
  const [notes, setNotes] = useState('')
  const resultRef = useRef<HTMLDivElement>(null)
  const resultHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let current = true
    void getMyOutputDefaults()
      .then(({ defaults }) => {
        if (!current) return
        dispatch({
          type: 'load_defaults',
          defaults: defaults ? resolveControls(defaults) : null,
          stored: readStoredControls(),
        })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    if (!workspace.generationSequence || !resultRef.current) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    resultRef.current.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
    resultHeadingRef.current?.focus({ preventScroll: true })
  }, [workspace.generationSequence])

  function updateControls(next: OutputControls) {
    dispatch({ type: 'change_controls', controls: next })
    try {
      window.localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // The controls still apply to the open workspace.
    }
  }

  async function generate() {
    if (!selection.story) return
    setIsGenerating(true)
    setError(null)
    dispatch({ type: 'start_generation' })
    setStatus('Creating your Jack…')
    const fields = { platform: workspace.platform, format: workspace.format }
    track('generate_started', fields)

    try {
      const result = await requestJack(
        selection.story,
        workspace.platform,
        workspace.format,
        workspace.controls,
        notes
      )
      track('generate_completed', { ...fields, length: result.content.length })
      dispatch({ type: 'complete_generation', result })
      setStatus(`Jack created, ${result.content.length} characters. Post saved to your library.`)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Failed to create a Jack'
      track('generate_failed', { ...fields, error: message })
      setError(message)
      setStatus(`Generation failed. ${message}`)
    } finally {
      setIsGenerating(false)
    }
  }

  async function copyJack() {
    if (!workspace.jack) return
    try {
      await navigator.clipboard.writeText(workspace.jack)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (reason) {
      console.error('Failed to copy:', reason)
    }
  }

  function changePost(result: EditOutcome | RefineOutcome) {
    dispatch({
      type: 'change_post',
      content: result.content,
      refineCount: result.refineCount,
      canRevert: result.canRevert,
    })
  }

  function choose(action: PostWorkspaceAction) {
    dispatch(action)
  }

  return {
    ...selection,
    workspace,
    choose,
    updateControls,
    notes,
    setNotes,
    isGenerating,
    generate,
    error: error ?? selection.error,
    copied,
    copyJack,
    status,
    setStatus,
    changePost,
    resultRef,
    resultHeadingRef,
  }
}
