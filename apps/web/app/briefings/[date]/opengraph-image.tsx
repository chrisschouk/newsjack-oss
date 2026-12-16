import { OG_CONTENT_TYPE, OG_SIZE, cardSubtitle, ogCard } from '@/lib/og/card'
import { getBriefingByDate } from '@/lib/briefings-server'

// Reads the briefing through supabase-js, like the roast share card does.
export const runtime = 'nodejs'
export const alt = 'NewsJack daily briefing: music industry news, scored'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const revalidate = 3600

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export default async function BriefingOGImage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params
  const briefing = await getBriefingByDate(date)
  if (!briefing) {
    return ogCard({
      eyebrow: 'Daily briefing',
      title: 'The stories worth posting about today',
      footer: 'newsjack.cc/briefings',
    })
  }
  return ogCard({
    eyebrow: `Daily briefing · ${formatDate(briefing.date)}`,
    title: briefing.headline,
    // Two lines at most: a three-line headline and a three-line intro overrun the card.
    subtitle: cardSubtitle(briefing.intro, 110),
    footer: `newsjack.cc/briefings/${briefing.date}`,
    note: `${briefing.stories.length} stories · scored 0-100`,
  })
}
