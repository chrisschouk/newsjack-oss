'use client'

import { useState } from 'react'
import Link from 'next/link'
import { withSource, type AnswerEngineId } from '@/lib/answer-engine'
import { track } from '@/lib/analytics'
import { BriefingEmailForm } from './BriefingEmailForm'

/**
 * What a roaster can do next, in the order that costs them least: keep the
 * result, get tomorrow's briefing by email with no account, or start the free
 * plan. Before this the page ended at the score, with sign-up mentioned only
 * when the rewrite was cut short.
 */
export function RoastNextSteps({
  shareId,
  source,
}: {
  shareId: string | null
  source: AnswerEngineId | null
}) {
  const [copied, setCopied] = useState(false)
  const shareUrl = shareId ? `https://newsjack.cc/roast/${shareId}` : null

  async function copy() {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      track('homepage_cta_clicked', { cta: 'roast_copy_link', answer_engine: source })
    } catch {
      // Clipboard blocked; the link is on screen to copy by hand.
    }
  }

  return (
    <section aria-labelledby="roast-next" className="pt-4">
      <h2 id="roast-next" className="text-xl font-bold text-white font-heading mb-4">
        What next
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="glass-card p-5 md:col-span-2">
          <BriefingEmailForm surface="roast" answerEngine={source} />
        </div>
        <div className="glass-card p-5 flex flex-col">
          <h3 className="text-base font-semibold text-white">Keep this roast</h3>
          {shareUrl ? (
            <>
              <p className="mt-1 text-sm text-slate-400">
                It is saved at a link you can come back to or send to a colleague.
              </p>
              <p className="mt-3 break-all font-mono text-xs text-slate-300">{shareUrl}</p>
              <button
                type="button"
                onClick={copy}
                className="mt-4 self-start bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold px-5 py-2.5 rounded-full text-sm transition-colors"
              >
                {copied ? 'Link copied' : 'Copy link'}
              </button>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-400">
              This one could not be saved. Copy the rewrite above before you leave the page.
            </p>
          )}
        </div>
        <div className="glass-card p-5 flex flex-col">
          <h3 className="text-base font-semibold text-white">Let it find the story first</h3>
          <p className="mt-1 text-sm text-slate-400">
            The free plan scores the news for you each morning and drafts one Jack a day. No card.
          </p>
          <Link
            href={withSource('/signup', source)}
            onClick={() =>
              track('homepage_cta_clicked', { cta: 'roast_signup', answer_engine: source })
            }
            className="mt-4 self-start bg-red-500 hover:bg-red-600 text-white font-bold px-5 py-2.5 rounded-full text-sm transition-colors"
          >
            Start free
          </Link>
        </div>
      </div>
    </section>
  )
}
