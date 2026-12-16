import { OG_CONTENT_TYPE, OG_SIZE, ogCard } from '@/lib/og/card'

export const alt = 'Newsjacking guides for the music industry'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function NewsjackingOGImage() {
  return ogCard({
    eyebrow: 'Guides',
    title: 'Newsjacking for the music industry',
    subtitle:
      'Artists, labels, PR agencies, managers, pluggers and marketers: how each turns breaking news into a timely post.',
    footer: 'newsjack.cc/newsjacking',
  })
}
