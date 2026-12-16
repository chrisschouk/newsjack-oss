import { OG_CONTENT_TYPE, OG_SIZE, ogCard } from '@/lib/og/card'

export const alt = 'NewsJack pricing: free plan, then Creator, Pro and Agency'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function PricingOGImage() {
  return ogCard({
    eyebrow: 'Pricing',
    title: 'Start free. One Jack a day, no card, no end date.',
    subtitle:
      'Creator, Pro and Agency add more stories, more industries and your own voice profile, from £9 a month.',
    footer: 'newsjack.cc/pricing',
    note: 'Free tier · No credit card',
  })
}
