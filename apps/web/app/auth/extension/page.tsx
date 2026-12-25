'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { LogoMark } from '@/components/LogoMark'

export default function ExtensionAuthPage() {
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'sent'>(
    'loading'
  )
  const [error, setError] = useState<string>('')

  useEffect(() => {
    async function checkAuth() {
      const supabase = createClient()
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser()

      if (error || !user) {
        setStatus('unauthenticated')
        return
      }

      // User is authenticated - send credentials to extension
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session) {
        // Send auth data to extension via postMessage
        window.postMessage(
          {
            type: 'NEWSJACK_AUTH',
            payload: {
              user: {
                id: user.id,
                email: user.email,
                name: user.user_metadata?.full_name || user.user_metadata?.name || null,
              },
              accessToken: session.access_token,
              refreshToken: session.refresh_token,
              // Public values: the extension needs them to renew the session itself.
              supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
              supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            },
          },
          window.location.origin
        )

        setStatus('sent')

        // Listen for confirmation from extension
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'NEWSJACK_AUTH_RECEIVED') {
            setStatus('authenticated')
            window.removeEventListener('message', handleMessage)
          }
        }

        window.addEventListener('message', handleMessage)

        // Timeout - if no response, still show success (extension might not be installed)
        setTimeout(() => {
          setStatus('authenticated')
        }, 2000)
      } else {
        setStatus('unauthenticated')
      }
    }

    checkAuth()
  }, [])

  if (status === 'loading' || status === 'sent') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-500 mx-auto"></div>
          <p className="mt-4 text-slate-300">
            {status === 'sent' ? 'Connecting to extension...' : 'Checking authentication...'}
          </p>
        </div>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="max-w-md w-full mx-auto">
          <div className="glass-card rounded-2xl p-8">
            <div className="text-center mb-8">
              <Link href="/" className="inline-flex items-center gap-2 mb-6">
                <LogoMark className="w-8 h-8" />
                <span className="font-bold text-xl text-slate-100">NewsJack</span>
              </Link>
              <h1 className="text-2xl font-bold text-slate-100">Extension Login</h1>
              <p className="text-slate-300 mt-2">
                Sign in to connect your NewsJack account to the Chrome extension.
              </p>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 mb-6">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              <Link
                href="/signin?redirect=/auth/extension"
                className="btn-gradient block w-full text-center py-3 px-4 rounded-lg font-medium transition-all"
              >
                Sign In
              </Link>

              <Link
                href="/signup?redirect=/auth/extension"
                className="block w-full bg-white/5 border border-white/10 text-slate-100 text-center py-3 px-4 rounded-lg font-medium hover:bg-white/10 transition-colors"
              >
                Create Account
              </Link>
            </div>

            <p className="text-center text-sm text-slate-500 mt-6">
              After signing in, you&apos;ll be automatically connected to the extension.
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Authenticated
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="glass-card rounded-2xl p-8 text-center">
          <div className="w-16 h-16 bg-green-500/10 border border-green-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg
              className="w-8 h-8 text-green-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-slate-100">Connected!</h1>
          <p className="text-slate-300 mt-2">
            Your NewsJack account is now connected to the Chrome extension.
          </p>

          <div className="mt-8 space-y-4">
            <p className="text-sm text-slate-500">
              You can now close this tab and use the extension to create a Jack from any article.
            </p>

            <Link
              href="/dashboard"
              className="btn-gradient inline-block py-2 px-6 rounded-lg font-medium transition-all"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
