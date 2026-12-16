import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Page not found',
  robots: {
    index: false,
    follow: true,
  },
}

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center">
      <h1 className="text-6xl font-bold text-slate-500">404</h1>
      <p className="mt-4 text-lg text-slate-400">Page not found</p>
      <Link
        href="/"
        className="mt-8 rounded-full bg-red-500 px-6 py-3 text-sm font-bold text-white hover:bg-red-600"
      >
        Back to home
      </Link>
    </div>
  )
}
