import { OG_CONTENT_TYPE, OG_SIZE, cardSubtitle, ogCard } from '@/lib/og/card'
import { getCompetitor } from '@/lib/alternatives-pseo'

export const alt = 'NewsJack compared with an alternative'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function CompetitorOGImage({
  params,
}: {
  params: Promise<{ competitor: string }>
}) {
  const { competitor } = await params
  const c = getCompetitor(competitor)
  return ogCard({
    eyebrow: 'Comparison',
    title: c?.heading ?? 'How NewsJack compares',
    subtitle: c ? cardSubtitle(c.subhead) : undefined,
    footer: `newsjack.cc/alternatives/${c?.slug ?? ''}`,
  })
}
