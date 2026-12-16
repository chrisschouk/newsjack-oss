/**
 * Where a draft goes once you approve it, and what else can drive NewsJack.
 *
 * Publishing sits at the top because it is the one thing on this page a user
 * has to do to finish the loop. The extension and the MCP server are folded
 * away underneath: between them they were more than a third of the old settings
 * page, above the fold, for something most visits never touch.
 */

import { Chrome } from 'lucide-react'
import { PageHeader } from '@totalaudiopromo/ui/app'
import { SettingsGroup } from '../SettingsGroup'
import { ConnectedAccounts } from '../ConnectedAccounts'
import McpManagementSection from '../McpManagementSection'
import { BackToSettings } from '../BackToSettings'
import { CHROME_STORE_URL, EXTENSION_CONNECT_PATH } from '@/lib/links'

export default function DestinationsSettingsPage() {
  return (
    <div>
      <BackToSettings />
      <PageHeader
        title="Destinations"
        description="Where an approved draft goes when you press Publish, and what else can reach NewsJack."
      />

      <ConnectedAccounts />

      <SettingsGroup
        title="Advanced"
        description="The browser extension, and connecting Claude or another AI tool."
        collapsible
        defaultOpen={false}
      >
        <div className="glass-card p-6 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-red-500/20 flex items-center justify-center">
              <Chrome className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Browser extension</h2>
              <p className="text-sm text-slate-400">
                Newsjack any article you&apos;re reading in one click.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={CHROME_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-gradient px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            >
              Get the Chrome extension
            </a>
            <a
              href={EXTENSION_CONNECT_PATH}
              className="px-4 py-2 rounded-lg border border-white/10 bg-white/5 text-sm text-slate-100 hover:border-white/20 transition-colors"
            >
              Connect this browser
            </a>
          </div>
        </div>

        <McpManagementSection />
      </SettingsGroup>
    </div>
  )
}
