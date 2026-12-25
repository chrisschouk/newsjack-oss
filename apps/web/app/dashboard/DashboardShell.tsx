'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Newspaper,
  FileText,
  Flame,
  Settings,
  CreditCard,
  LogOut,
  Menu,
  X,
  Chrome,
} from 'lucide-react'
import { CHROME_STORE_URL } from '@/lib/links'
import { LogoMark } from '@/components/LogoMark'

const primaryNavigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Stories', href: '/dashboard/stories', icon: Newspaper },
  { name: 'Posts', href: '/dashboard/content', icon: FileText },
  { name: 'Post Roast', href: '/dashboard/roast', icon: Flame },
]

const secondaryNavigation = [
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
  { name: 'Billing', href: '/dashboard/billing', icon: CreditCard },
]

interface DashboardShellProps {
  userEmail: string
  userName: string
  children: React.ReactNode
}

export default function DashboardShell({ userEmail, userName, children }: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const pathname = usePathname()

  // The slide-over used to close only on a nav link's onClick, so a browser
  // back gesture or a link elsewhere on the page left it covering the new screen.
  useEffect(() => {
    setSidebarOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    // The page behind the overlay should not scroll while it is up.
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [sidebarOpen])

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
      isActive ? 'text-white bg-white/10' : 'text-slate-300 hover:text-white hover:bg-white/5'
    }`

  const navIconClass = (isActive: boolean) => `w-5 h-5 ${isActive ? 'text-red-400' : ''}`

  const sidebarContent = (
    <>
      <div className="p-6 border-b border-white/10">
        <Link href="/" className="flex items-center gap-2">
          <LogoMark className="w-8 h-8" />
          <span className="font-bold text-xl text-white">NewsJack</span>
        </Link>
      </div>

      <nav className="flex-1 p-4 flex flex-col justify-between overflow-y-auto space-y-4">
        <div className="space-y-1">
          {primaryNavigation.map((item) => {
            const isActive =
              item.href === '/dashboard' ? pathname === item.href : pathname.startsWith(item.href)
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={navLinkClass(isActive)}
              >
                <item.icon className={navIconClass(isActive)} />
                <span>{item.name}</span>
              </Link>
            )
          })}
        </div>

        <div className="border-t border-white/10 pt-4 space-y-1">
          {secondaryNavigation.map((item) => {
            const isActive = pathname.startsWith(item.href)
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={navLinkClass(isActive)}
              >
                <item.icon className={navIconClass(isActive)} />
                <span>{item.name}</span>
              </Link>
            )
          })}

          <a
            href={CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-4 py-3 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Chrome className="w-5 h-5" />
            <span>Get the extension</span>
          </a>
        </div>
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center">
            <span className="text-red-400 font-semibold text-sm">
              {userEmail.charAt(0).toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-100 truncate">{userName}</p>
            <p className="text-xs text-slate-400 truncate">{userEmail}</p>
          </div>
        </div>
        <form action="/api/auth/signout" method="POST">
          <button
            type="submit"
            className="w-full flex items-center gap-3 px-4 py-3 text-slate-300 rounded-lg hover:text-white hover:bg-white/5 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign out</span>
          </button>
        </form>
        <div className="px-4 pt-3">
          <a
            href="https://totalaudiopromo.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
          >
            Built by Total Audio Promo
          </a>
        </div>
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#060709]">
      {/* Mobile top bar */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between px-4 h-14 bg-slate-900/80 backdrop-blur-xl border-b border-white/10">
        <Link href="/" className="flex items-center gap-2">
          <LogoMark className="w-7 h-7" />
          <span className="font-bold text-lg text-white">NewsJack</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={sidebarOpen}
          className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors"
        >
          <Menu className="w-6 h-6" />
        </button>
      </header>

      {/* Mobile slide-over backdrop */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile slide-over sidebar */}
      <aside
        className={`lg:hidden fixed top-0 bottom-[var(--consent-banner-height,0px)] left-0 z-50 w-64 bg-slate-900 border-r border-white/10 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Dashboard navigation"
      >
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
        {sidebarContent}
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-[var(--consent-banner-height,0px)] w-64 bg-slate-900/50 backdrop-blur-xl border-r border-white/10 flex-col">
        {sidebarContent}
      </aside>

      {/* Main content */}
      <main className="dashboard-main lg:ml-64 pt-14 lg:pt-0 p-4 sm:p-8">{children}</main>
    </div>
  )
}
