import type { Metadata } from 'next'
import Link from 'next/link'
import { Zap } from 'lucide-react'
import { Footer } from '@/components/Footer'
import { AmbientGlow } from '@/components/AmbientGlow'
import { pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  title: 'Privacy policy',
  description:
    'How NewsJack collects, uses and protects your data, which third parties process it, and the rights you have over it.',
  path: '/privacy',
})

export default function PrivacyPage() {
  return (
    <div className="relative min-h-screen bg-slate-950 bg-mesh">
      <AmbientGlow />

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center">
                <Zap className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-xl text-white">NewsJack</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/signin" className="text-slate-300 hover:text-white transition-colors">
                Sign In
              </Link>
              <Link href="/signup" className="btn-gradient px-4 py-2 text-sm">
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="pt-32 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-4xl font-bold gradient-text-white mb-8">Privacy Policy</h1>

          <div className="glass-card p-8 space-y-8">
            <section>
              <p className="text-slate-400 mb-6">
                Last updated:{' '}
                {new Date().toLocaleDateString('en-GB', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
              <p className="text-slate-300">
                At NewsJack, we take your privacy seriously. This policy describes how we collect,
                use, and protect your personal information when you use our service.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Information We Collect</h2>
              <div className="space-y-4 text-slate-300">
                <p>We collect information you provide directly to us, including:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Account information (email address, name)</li>
                  <li>Industry preferences and keywords you configure</li>
                  <li>Content you generate and save using our platform</li>
                  <li>Payment information (processed securely by Stripe)</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">How We Use Your Information</h2>
              <div className="space-y-4 text-slate-300">
                <p>We use the information we collect to:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Provide, maintain, and improve our services</li>
                  <li>Personalise your experience and content recommendations</li>
                  <li>Process transactions and send related information</li>
                  <li>Send you technical notices and support messages</li>
                  <li>Respond to your comments and questions</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Data Security</h2>
              <p className="text-slate-300">
                We implement appropriate security measures to protect your personal information. All
                data is encrypted in transit using TLS and at rest using industry-standard
                encryption. Payment processing is handled by Stripe, a PCI-compliant payment
                processor.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Data Retention</h2>
              <p className="text-slate-300">
                We retain your information for as long as your account is active or as needed to
                provide you services. You can request deletion of your account and associated data
                at any time by contacting us.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Third-Party Services</h2>
              <div className="space-y-4 text-slate-300">
                <p>We use the following third-party services:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Supabase for authentication and data storage</li>
                  <li>Stripe for payment processing</li>
                  <li>
                    OpenRouter for AI-powered Jack creation, which routes prompts to the model
                    provider serving the request (currently DeepSeek)
                  </li>
                </ul>
                <p>
                  Each of these services has its own privacy policy governing the use of your
                  information.
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Your Rights</h2>
              <div className="space-y-4 text-slate-300">
                <p>You have the right to:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Access the personal information we hold about you</li>
                  <li>Request correction of inaccurate information</li>
                  <li>Request deletion of your personal information</li>
                  <li>Object to processing of your personal information</li>
                  <li>Request data portability</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Cookies</h2>
              <p className="text-slate-300">
                We use essential cookies to maintain your session and remember your preferences. We
                do not use third-party tracking cookies or sell your data to advertisers.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Changes to This Policy</h2>
              <p className="text-slate-300">
                We may update this privacy policy from time to time. We will notify you of any
                changes by posting the new policy on this page and updating the &ldquo;Last
                updated&rdquo; date.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">Contact Us</h2>
              <p className="text-slate-300">
                If you have any questions about this Privacy Policy, please contact us at{' '}
                <a
                  href="mailto:info@totalaudiopromo.com"
                  className="text-red-400 hover:text-red-300 transition-colors"
                >
                  info@totalaudiopromo.com
                </a>
              </p>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  )
}
