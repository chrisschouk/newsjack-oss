'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { ShieldCheck, CheckCircle2, Lock, ArrowRight, Loader2 } from 'lucide-react'
import { LogoMark } from '@/components/LogoMark'

const SCOPE_DESCRIPTIONS: Record<string, { title: string; desc: string }> = {
  'read:stories': {
    title: 'Read News Feed',
    desc: 'Access your scored music industry story feed and trends.',
  },
  'generate:posts': {
    title: 'Create Jacks',
    desc: 'Create social Posts and newsletter snippets from your Stories.',
  },
  'roast:posts': {
    title: 'Editorial Roasts',
    desc: 'Critique and rewrite draft posts against live news.',
  },
  'manage:sources': {
    title: 'Manage Sources',
    desc: 'Add, toggle, or mute RSS feeds and news monitoring.',
  },
  'manage:schedule': {
    title: 'Schedule Posts',
    desc: 'Queue and manage scheduled publishing times.',
  },
  'read:voice': {
    title: 'Read Voice Profile',
    desc: 'Access your brand voice and tone guidelines.',
  },
  'manage:voice': {
    title: 'Update Voice Profile',
    desc: 'Modify your brand voice settings and examples.',
  },
}

function AuthorizeContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const supabase = createClient()

  const clientId = searchParams.get('client_id') || 'AI Agent'
  const redirectUri = searchParams.get('redirect_uri') || ''
  const scope = searchParams.get('scope') || 'read:stories generate:posts roast:posts'
  const state = searchParams.get('state') || ''
  const codeChallenge = searchParams.get('code_challenge') || ''
  const codeChallengeMethod = searchParams.get('code_challenge_method') || 'S256'

  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function checkUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        const currentUrl = window.location.pathname + window.location.search
        router.push(`/signin?redirect=${encodeURIComponent(currentUrl)}`)
        return
      }
      setUser(user)
      setLoading(false)
    }
    checkUser()
  }, [router, supabase])

  const scopesList = scope.split(' ').filter(Boolean)

  async function handleDecision(decision: 'allow' | 'deny') {
    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch('/api/auth/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          scope,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          action: decision,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error_description || data.error || 'Authorization failed')
      }

      if (data.redirect_url) {
        window.location.href = data.redirect_url
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authorization failed')
      setSubmitting(false)
    }
  }

  if (loading) return <AuthorizationLoading detailed />
  return (
    <AuthorizationCard
      clientId={clientId}
      userEmail={user?.email ?? ''}
      scopes={scopesList}
      error={error}
      submitting={submitting}
      onDecision={handleDecision}
    />
  )
}

function AuthorizationCard({
  clientId,
  userEmail,
  scopes,
  error,
  submitting,
  onDecision,
}: {
  clientId: string
  userEmail: string
  scopes: string[]
  error: string | null
  submitting: boolean
  onDecision: (decision: 'allow' | 'deny') => Promise<void>
}) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-900/80 border border-slate-800 backdrop-blur-xl rounded-2xl p-6 md:p-8 shadow-2xl">
        <div className="flex items-center justify-center gap-4 mb-6">
          <div className="w-12 h-12 rounded-xl bg-cyan-950 border border-cyan-500/30 flex items-center justify-center shadow-inner">
            <LogoMark className="w-9 h-9" />
          </div>
          <div className="text-slate-600 font-bold">➔</div>
          <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shadow-inner">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
          </div>
        </div>

        <div className="text-center mb-6">
          <h1 className="text-xl font-bold text-slate-100">Authorize Connection</h1>
          <p className="text-sm text-slate-400 mt-1">
            <span className="font-semibold text-slate-200">{clientId}</span> is requesting access to
            your NewsJack account ({userEmail}).
          </p>
        </div>
        {error && (
          <div className="mb-4 p-3 bg-red-950/40 border border-red-800/50 rounded-xl text-red-300 text-xs">
            {error}
          </div>
        )}
        <PermissionList scopes={scopes} />
        <div className="flex items-center gap-2 mb-6 text-xs text-slate-400 bg-slate-950/30 p-2.5 rounded-lg border border-slate-800/50">
          <Lock className="w-4 h-4 text-slate-400 shrink-0" />
          <span>OAuth 2.1 PKCE connection. You can revoke access at any time in Settings.</span>
        </div>
        <DecisionButtons submitting={submitting} onDecision={onDecision} />
      </div>
    </div>
  )
}

function PermissionList({ scopes }: { scopes: string[] }) {
  return (
    <div className="mb-6 space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
        Requested Permissions
      </p>
      <div className="space-y-2 bg-slate-950/50 border border-slate-800/80 rounded-xl p-3">
        {scopes.map((scope) => {
          const info = SCOPE_DESCRIPTIONS[scope] || {
            title: scope,
            desc: 'Permission granted for tool access.',
          }
          return (
            <div key={scope} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-medium text-slate-200">{info.title}</p>
                <p className="text-[11px] text-slate-400">{info.desc}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function DecisionButtons({
  submitting,
  onDecision,
}: {
  submitting: boolean
  onDecision: (decision: 'allow' | 'deny') => Promise<void>
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <button
        onClick={() => onDecision('allow')}
        disabled={submitting}
        className="w-full flex items-center justify-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold py-2.5 px-4 rounded-xl transition shadow-lg shadow-cyan-950 disabled:opacity-50"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Allow Access'}
        {!submitting && <ArrowRight className="w-4 h-4" />}
      </button>
      <button
        onClick={() => onDecision('deny')}
        disabled={submitting}
        className="w-full py-2.5 px-4 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition border border-transparent"
      >
        Cancel and deny
      </button>
    </div>
  )
}

function AuthorizationLoading({ detailed = false }: { detailed?: boolean }) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
        {detailed && <p className="text-slate-400 text-sm">Verifying authorisation request...</p>}
      </div>
    </div>
  )
}

export default function AuthorizePage() {
  return (
    <Suspense fallback={<AuthorizationLoading />}>
      <AuthorizeContent />
    </Suspense>
  )
}
