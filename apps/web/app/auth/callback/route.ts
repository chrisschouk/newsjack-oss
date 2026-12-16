import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { safeRedirect } from '@/lib/safe-redirect'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // `next` comes back from the OAuth round trip, so re-validate it here rather
  // than trusting whatever made it into the provider redirect.
  const next = safeRedirect(searchParams.get('next'))

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      // Ensure new users have a subscription record
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: existing } = await supabase
          .from('subscriptions')
          .select('id')
          .eq('user_id', user.id)
          .single()

        if (!existing) {
          await supabase.from('subscriptions').insert({
            user_id: user.id,
            tier: 'free',
            status: 'active',
          })
        }
      }

      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/signin?error=auth_failed`)
}
