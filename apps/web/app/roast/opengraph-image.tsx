import { OG_CONTENT_TYPE, OG_SIZE, ogCard } from '@/lib/og/card'

export const alt = 'Roast My Post: is your post riding a dead story?'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function RoastOGImage() {
  return ogCard({
    eyebrow: 'Roast My Post · free',
    title: 'Is your post riding a dead story?',
    subtitle:
      'Paste a draft and get a blunt editorial roast, scored against what is moving in the music news right now.',
    footer: 'newsjack.cc/roast',
    note: 'No signup',
  })
}
