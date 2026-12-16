import { useCallback, useEffect, useState } from 'react'
import { extractAndDetect } from '../content/extractor'
import { api, SESSION_ENDED_STATUS } from '../lib/api'
import { storage } from '../lib/storage'
import type { ExtractedArticle, GenerationUsage, User } from '../lib/types'

export type Platform = 'twitter' | 'linkedin'

interface PageArticle {
  article: ExtractedArticle | null
  isArticle: boolean
}

async function extractCurrentArticle(): Promise<PageArticle | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) return null

  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractAndDetect,
    })
    return injection?.result ?? null
  } catch (error) {
    console.warn('[NewsJack] Could not inspect this page:', error)
    return null
  }
}

interface SessionState {
  user: User | null
  usage: GenerationUsage | null
}

// A stored user whose session cannot be renewed is signed out, so the popup shows Connect.
async function loadSession(): Promise<SessionState> {
  const user = await storage.getUser()
  if (!user) return { user: null, usage: null }
  const response = await api.getUsage()
  if (response.status === SESSION_ENDED_STATUS) return { user: null, usage: null }
  return { user, usage: response.data ?? null }
}

function openNewsJack(path: string): void {
  chrome.tabs.create({ url: `https://newsjack.cc${path}` })
}

export function usePopupController() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [article, setArticle] = useState<ExtractedArticle | null>(null)
  const [isArticlePage, setIsArticlePage] = useState(false)
  const [platform, setPlatform] = useState<Platform>('twitter')
  const [jack, setJack] = useState('')
  const [generating, setGenerating] = useState(false)
  const [usage, setUsage] = useState<GenerationUsage | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function initialise() {
      try {
        const [session, page] = await Promise.all([loadSession(), extractCurrentArticle()])
        setUser(session.user)
        setUsage(session.usage)
        setArticle(page?.article ?? null)
        setIsArticlePage(page?.isArticle ?? false)
      } catch (initialiseError) {
        console.error('[NewsJack] Initialisation error:', initialiseError)
      } finally {
        setLoading(false)
      }
    }

    void initialise()
  }, [])

  const generate = useCallback(async () => {
    if (!article || !user) return
    setGenerating(true)
    setError('')
    setJack('')

    try {
      const response = await api.generate({ source: 'extension', article, platform })
      if (response.status === SESSION_ENDED_STATUS) {
        setUser(null)
        setUsage(null)
        return
      }
      if (response.error) return setError(response.error)
      if (!response.data) return setError('NewsJack did not return a Jack. Try again.')

      setJack(response.data.content)
      setUsage(response.data.usage)
      await storage.addRecentGeneration({
        content: response.data.content,
        platform,
        articleUrl: article.url,
      })
      chrome.runtime.sendMessage({
        type: 'UPDATE_BADGE',
        payload: { remaining: response.data.usage.limit - response.data.usage.used },
      })
    } catch (generationError) {
      setError('Could not create a Jack. Please try again.')
      console.error('[NewsJack] Jack error:', generationError)
    } finally {
      setGenerating(false)
    }
  }, [article, platform, user])

  const copy = useCallback(async () => {
    if (!jack) return
    try {
      await navigator.clipboard.writeText(jack)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy the Jack to your clipboard.')
    }
  }, [jack])

  const logout = useCallback(async () => {
    await storage.clearAll()
    setUser(null)
    setUsage(null)
    setJack('')
  }, [])

  return {
    user,
    loading,
    article,
    isArticlePage,
    platform,
    setPlatform,
    jack,
    generating,
    usage,
    error,
    copied,
    generate,
    copy,
    logout,
    signIn: () => openNewsJack('/auth/extension'),
    openApp: () => openNewsJack('/dashboard'),
  }
}
