'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { safeRedirect } from '@/lib/safe-redirect'
import { identify, track } from '@/lib/analytics'
import {
  BRIEFING_INTENT_KEY,
  intentRedirect,
  readSignupIntent,
  signupHeading,
  type SignupIntent,
} from '@/lib/signup-intent'
import { AuthFormView, type AuthMessage } from './AuthFormView'

type Mode = 'signin' | 'signup'
type Step = 'email' | 'code'
const RESEND_COOLDOWN_SECONDS = 30

const NO_INTENT: SignupIntent = {
  plan: null,
  cycle: 'monthly',
  briefing: false,
  industry: null,
  source: null,
}

function getRedirectTo(intent: SignupIntent): string {
  if (typeof window === 'undefined') return '/dashboard'
  const requested = new URLSearchParams(window.location.search).get('redirect')
  return safeRedirect(requested ?? intentRedirect(intent))
}

/** First run reads this to opt the new account into the morning email. */
function rememberBriefingIntent(intent: SignupIntent) {
  if (!intent.briefing) return
  try {
    window.sessionStorage.setItem(BRIEFING_INTENT_KEY, '1')
  } catch {
    // Without storage the visitor can still opt in on the last first-run step.
  }
}

function intentProps(intent: SignupIntent): Record<string, unknown> {
  return {
    plan: intent.plan,
    billing: intent.plan ? intent.cycle : null,
    intent: intent.briefing ? 'briefing' : null,
    answer_engine: intent.source,
  }
}

function friendlyError(raw: string): string {
  const message = raw.toLowerCase()
  if (message.includes('expired') || message.includes('invalid')) {
    return "That code didn't work. Double-check it or request a new one."
  }
  if (message.includes('rate limit') || message.includes('too many') || message.includes('after')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (message.includes('email')) return 'Please enter a valid email address.'
  return raw
}

export default function AuthForm({ mode, search = '' }: { mode: Mode; search?: string }) {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<AuthMessage>(null)
  const [resendIn, setResendIn] = useState(0)
  const router = useRouter()
  const supabase = createClient()
  const [intent] = useState(() => (search ? readSignupIntent(search) : NO_INTENT))
  const redirectTo = getRedirectTo(intent)
  const codeInputRef = useRef<HTMLInputElement>(null)
  const isSignup = mode === 'signup'

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  useEffect(() => {
    if (step === 'code') codeInputRef.current?.focus()
  }, [step])

  async function sendCode(isResend = false) {
    setLoading(true)
    setMessage(null)
    if (!isResend && isSignup) track('signup_started', intentProps(intent))
    rememberBriefingIntent(intent)

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    })
    setLoading(false)
    if (error) return setMessage({ type: 'error', text: friendlyError(error.message) })

    setStep('code')
    setResendIn(RESEND_COOLDOWN_SECONDS)
    if (isResend) setMessage({ type: 'success', text: 'New code sent. Check your email.' })
  }

  async function verifyCode(token = code) {
    setLoading(true)
    setMessage(null)
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
    if (error) {
      setLoading(false)
      setCode('')
      setMessage({ type: 'error', text: friendlyError(error.message) })
      codeInputRef.current?.focus()
      return
    }
    if (data.user) {
      identify(data.user.id, { email: data.user.email })
      if (isSignup) track('signup_completed', intentProps(intent))
    }
    router.push(redirectTo)
  }

  async function signInWithGoogle() {
    setLoading(true)
    setMessage(null)
    rememberBriefingIntent(intent)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      },
    })
    if (error) {
      setMessage({ type: 'error', text: friendlyError(error.message) })
      setLoading(false)
    }
  }

  function handleCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    if (digits.length === 6 && !loading) void verifyCode(digits)
  }

  function backToEmail() {
    setStep('email')
    setCode('')
    setMessage(null)
  }

  return (
    <AuthFormView
      step={step}
      isSignup={isSignup}
      email={email}
      heading={isSignup ? signupHeading(intent) : null}
      code={code}
      loading={loading}
      message={message}
      resendIn={resendIn}
      codeInputRef={codeInputRef}
      setEmail={setEmail}
      onCodeChange={handleCodeChange}
      onGoogle={signInWithGoogle}
      onSendCode={sendCode}
      onVerify={verifyCode}
      onBack={backToEmail}
    />
  )
}
