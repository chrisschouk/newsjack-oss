import type { Metadata } from 'next'
import AuthForm from '@/components/AuthForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your NewsJack account to manage your music news monitoring dashboard.',
  robots: {
    index: false,
  },
  alternates: {
    canonical: 'https://newsjack.cc/signin',
  },
}

export default function SignInPage() {
  return <AuthForm mode="signin" />
}
