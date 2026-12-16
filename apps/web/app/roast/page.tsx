import type { Metadata } from 'next'
import Link from 'next/link'
import { RoastClient } from './RoastClient'
import { AnswerEngineBand } from '@/components/site/AnswerEngineBand'
import { FEED_COUNT, SCAN_INTERVAL_MINUTES } from '@/lib/public-facts'
import { FREE_TIER_DAILY_ROASTS, PUBLIC_DAILY_ROASTS_PER_IP } from '@/lib/tiers'
import { faqJsonLd, pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  defaultImage: false,
  title: 'Roast my LinkedIn post: free feedback on your draft',
  description:
    'Free feedback on a LinkedIn or X draft: a score out of 100 for hook, voice, fit and length, a check that its story is still moving, and a rewrite. No signup.',
  path: '/roast',
  socialTitle: 'Roast my post: is your post riding a dead story?',
})

const ROAST_FAQS = [
  {
    question: 'How does the LinkedIn post roast score my draft?',
    answer:
      'It scores five things out of ten and weights them into a mark out of 100: the hook (30%), whether the story is still moving (25%), voice (20%), fit for LinkedIn or X (15%) and length (10%). You get the reason behind each score, a one-line verdict and a rewrite.',
  },
  {
    question: 'Is the roast free?',
    answer: `Yes. Without an account you get ${PUBLIC_DAILY_ROASTS_PER_IP} roasts a day and the start of the rewrite. A free account gives you ${FREE_TIER_DAILY_ROASTS} roasts a day and the full rewrite. Neither needs a card.`,
  },
  {
    question: 'Does it only work for music posts?',
    answer:
      'It works for any LinkedIn or X draft. The timeliness check reads the live music news cycle, so a music industry post gets the most useful answer on whether its story is still current.',
  },
  {
    question: 'Do you post anything or keep my draft?',
    answer:
      'Nothing is posted anywhere. The roast is saved so you can open it again from its share link, and you choose whether to share that link.',
  },
] as const

export default function RoastPage() {
  return (
    <div className="bg-slate-950 bg-mesh">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(ROAST_FAQS)) }}
      />
      <AnswerEngineBand
        page="roast"
        facts={{ feedCount: FEED_COUNT, scanMinutes: SCAN_INTERVAL_MINUTES }}
      />
      <RoastClient />

      <section className="border-t border-white/10 px-4 sm:px-6 py-16">
        <div className="max-w-2xl mx-auto space-y-4 text-slate-300 leading-relaxed">
          <h2 className="text-2xl font-bold text-white">What the roast checks</h2>
          <p>
            Roast my post is free LinkedIn post feedback from an editor who reads the news. Paste a
            draft for LinkedIn or X and the editor reads it against the live music news cycle, then
            answers the questions a good editor would ask before you post: does the hook land in the
            first line, is the post short enough to be read at all, does it sound like a person who
            works in music rather than a press release, and is the story underneath it still moving.
          </p>
          <p>
            That last question is the one most drafts fail. A post riding a story that peaked two
            days ago reads as late no matter how well it is written, and no amount of polish fixes a
            dead news cycle. The roast scores timeliness separately from writing quality, so you can
            see which of the two to fix. You get the verdict, the specific fixes, and a stronger
            rewrite to start from. It is free, needs no signup, and works for any draft, music
            related or not.
          </p>
          <p>
            If you want the habit behind the tool, the{' '}
            <Link
              href="/newsjacking"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              newsjacking guides
            </Link>{' '}
            explain how each music role catches the story in the first place, and the{' '}
            <Link
              href="/free-playbook"
              className="text-red-400 hover:text-red-300 underline underline-offset-4"
            >
              free playbook
            </Link>{' '}
            sets out the four-signal scoring framework NewsJack applies to every story from its{' '}
            {FEED_COUNT} feeds. The roast is the last step of that pipeline; the guides are the
            first.
          </p>

          <h2 className="text-2xl font-bold text-white pt-8">Questions about the roast</h2>
          <dl className="space-y-6">
            {ROAST_FAQS.map((faq) => (
              <div key={faq.question}>
                <dt className="font-semibold text-white">{faq.question}</dt>
                <dd className="mt-2">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  )
}
