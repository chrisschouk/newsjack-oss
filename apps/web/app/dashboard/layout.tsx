import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import DashboardShell from './DashboardShell'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/signin')
  }

  return (
    <DashboardShell
      userEmail={user.email ?? ''}
      userName={user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'}
    >
      {children}
    </DashboardShell>
  )
}
