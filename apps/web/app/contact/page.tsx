import type { Metadata } from 'next'
import ContactClient from './ContactClient'
import { pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  title: 'Contact NewsJack',
  description:
    'Contact the NewsJack team for support, billing questions, agency plans or partnerships. NewsJack is built by Total Audio Promo, a UK music PR business.',
  path: '/contact',
})

export default function ContactPage() {
  return <ContactClient />
}
