/**
 * The settings hub.
 *
 * Settings used to be one scroll of seven cards: industries, focus, keywords,
 * voice, publishing, the browser extension and the MCP server. They are now
 * three pages, one per question a user actually arrives with, and this is the
 * front door to them.
 *
 * It stays a page rather than becoming a redirect. LinkedIn's OAuth callback
 * hard-codes `/dashboard/settings` as the place it sends people back to
 * (`app/api/social/linkedin/callback/route.ts`), and `PublishButton` links here
 * when a connection needs remaking, so a successful round trip has to land on
 * something real. The callback's message is rendered at the top.
 */

import Link from 'next/link'
import { Rss, Mic, Send, ChevronRight } from 'lucide-react'
import { PageHeader } from '@totalaudiopromo/ui/app'
import { LinkedInCallbackNotice } from './LinkedInCallbackNotice'

type SearchParams = Record<string, string | string[] | undefined>

/** One value from a query string that may legitimately arrive repeated. */
function firstValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

const SECTIONS = [
  {
    href: '/dashboard/settings/sources',
    icon: Rss,
    title: 'Sources',
    description:
      'The industries we read for you, the beat you cover inside them, and your custom keywords.',
  },
  {
    href: '/dashboard/settings/voice',
    icon: Mic,
    title: 'Your voice',
    description:
      'Tone, your real posts, words to avoid and the output dials. Draft a sample and read it before you save.',
  },
  {
    href: '/dashboard/settings/destinations',
    icon: Send,
    title: 'Destinations',
    description:
      'Your LinkedIn connection, the browser extension, and the MCP server other AI tools connect to.',
  },
]

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams

  return (
    <div>
      <PageHeader title="Settings" description="Configure your newsjacking preferences." />

      <LinkedInCallbackNotice
        status={firstValue(params.linkedin)}
        message={firstValue(params.message)}
        className="mb-6"
      />

      <div className="space-y-4">
        {SECTIONS.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="glass-card p-6 flex items-center gap-4 hover:border-white/20 transition-colors"
          >
            <div className="w-10 h-10 bg-brand-500/20 rounded-lg flex items-center justify-center shrink-0">
              <section.icon className="w-5 h-5 text-brand-400" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-slate-100">{section.title}</h2>
              <p className="text-sm text-slate-400 mt-0.5">{section.description}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
          </Link>
        ))}
      </div>
    </div>
  )
}
