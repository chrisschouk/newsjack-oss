import type { Metadata } from 'next'
import Link from 'next/link'
import { Zap } from 'lucide-react'
import { Footer } from '@/components/Footer'
import { AmbientGlow } from '@/components/AmbientGlow'
import { pageMetadata } from '@/lib/seo'

export const metadata: Metadata = pageMetadata({
  title: 'Terms of service',
  description:
    'The terms for using NewsJack: accounts, subscriptions and payments, acceptable use and who owns the posts you create.',
  path: '/terms',
})

export default function TermsPage() {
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
          <h1 className="text-4xl font-bold gradient-text-white mb-8">Terms of Service</h1>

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
                Welcome to NewsJack. By accessing or using our service, you agree to be bound by
                these Terms of Service. Please read them carefully.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">1. Acceptance of Terms</h2>
              <p className="text-slate-300">
                By creating an account or using NewsJack, you agree to these Terms of Service and
                our Privacy Policy. If you do not agree to these terms, you may not use our service.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">2. Description of Service</h2>
              <p className="text-slate-300">
                NewsJack is an AI-powered content creation platform that monitors news sources and
                helps users generate social media content based on trending stories. We provide
                tools for content discovery, generation, and management.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">3. Account Registration</h2>
              <div className="space-y-4 text-slate-300">
                <p>To use NewsJack, you must:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Be at least 18 years old</li>
                  <li>Provide accurate and complete registration information</li>
                  <li>Maintain the security of your account credentials</li>
                  <li>Notify us immediately of any unauthorised use of your account</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">
                4. Subscription and Payments
              </h2>
              <div className="space-y-4 text-slate-300">
                <p>NewsJack offers free and paid subscription tiers. For paid subscriptions:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Payments are processed securely through Stripe</li>
                  <li>Subscriptions renew automatically unless cancelled</li>
                  <li>You may cancel your subscription at any time</li>
                  <li>Refunds are provided on a case-by-case basis</li>
                  <li>Prices may change with 30 days&rsquo; notice</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">5. Acceptable Use</h2>
              <div className="space-y-4 text-slate-300">
                <p>You agree not to use NewsJack to:</p>
                <ul className="list-disc list-inside space-y-2 text-slate-400">
                  <li>Generate or distribute harmful, abusive, or illegal content</li>
                  <li>Infringe upon intellectual property rights</li>
                  <li>Spread misinformation or fake news</li>
                  <li>Engage in spam or automated bulk posting</li>
                  <li>Attempt to circumvent usage limits or access restrictions</li>
                  <li>Reverse engineer or attempt to extract our source code</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">6. Content Ownership</h2>
              <div className="space-y-4 text-slate-300">
                <p>
                  <strong className="text-white">Your Content:</strong> You retain ownership of
                  content you create using NewsJack. You grant us a limited licence to store and
                  process your content to provide the service.
                </p>
                <p>
                  <strong className="text-white">Jacks:</strong> Commentary created by our AI is
                  provided for your use. You are responsible for ensuring your use of each Jack
                  complies with applicable laws and platform terms of service.
                </p>
                <p>
                  <strong className="text-white">Our Content:</strong> NewsJack and its logos,
                  features, and functionality are owned by us and protected by intellectual property
                  laws.
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">7. Disclaimer of Warranties</h2>
              <p className="text-slate-300">
                NewsJack is provided &ldquo;as is&rdquo; without warranties of any kind. We do not
                guarantee that the service will be uninterrupted, error-free, or that a Jack will be
                suitable for any particular purpose. AI-produced commentary may contain errors and
                should be reviewed before publishing.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">8. Limitation of Liability</h2>
              <p className="text-slate-300">
                To the maximum extent permitted by law, NewsJack shall not be liable for any
                indirect, incidental, special, consequential, or punitive damages, including loss of
                profits, data, or goodwill, arising from your use of the service.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">9. Termination</h2>
              <p className="text-slate-300">
                We may suspend or terminate your account at any time for violation of these terms or
                for any other reason at our discretion. You may terminate your account at any time
                by contacting us. Upon termination, your right to use the service will cease
                immediately.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">10. Changes to Terms</h2>
              <p className="text-slate-300">
                We may modify these terms at any time. We will notify you of material changes by
                email or through the service. Your continued use of NewsJack after changes
                constitutes acceptance of the new terms.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">11. Governing Law</h2>
              <p className="text-slate-300">
                These terms shall be governed by and construed in accordance with the laws of
                England and Wales, without regard to conflict of law principles.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-white mb-4">12. Contact</h2>
              <p className="text-slate-300">
                If you have any questions about these Terms of Service, please contact us at{' '}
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
