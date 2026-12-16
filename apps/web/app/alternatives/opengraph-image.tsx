import { OG_CONTENT_TYPE, OG_SIZE, ogCard } from '@/lib/og/card'

export const alt = 'How NewsJack compares with Google Alerts, BuzzSumo and SubmitHub'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function AlternativesOGImage() {
  return ogCard({
    eyebrow: 'Comparisons',
    title: 'How NewsJack compares',
    subtitle:
      'Google Alerts, BuzzSumo and SubmitHub against a tool built for music PR: monitoring, scoring and a draft in your voice.',
    footer: 'newsjack.cc/alternatives',
  })
}
