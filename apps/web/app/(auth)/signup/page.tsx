import type { Metadata } from 'next'
import AuthForm from '@/components/AuthForm'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Start free',
  description: 'Create a free NewsJack account: one Jack a day, no card, no end date.',
  robots: {
    index: false,
  },
  alternates: {
    canonical: 'https://newsjack.cc/signup',
  },
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.set(key, value)
  }
  return <AuthForm mode="signup" search={params.toString()} />
}
