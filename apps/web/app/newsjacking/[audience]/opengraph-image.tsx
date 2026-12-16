import { OG_CONTENT_TYPE, OG_SIZE, cardSubtitle, ogCard } from '@/lib/og/card'
import { getAudience } from '@/lib/newsjacking-pseo'

export const alt = 'Newsjacking guide for a music industry audience'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function AudienceOGImage({
  params,
}: {
  params: Promise<{ audience: string }>
}) {
  const { audience } = await params
  const a = getAudience(audience)
  return ogCard({
    eyebrow: 'Newsjacking guide',
    title: a?.heading ?? 'Newsjacking for the music industry',
    subtitle: a ? cardSubtitle(a.subhead) : undefined,
    footer: `newsjack.cc/newsjacking/${a?.slug ?? ''}`,
  })
}
