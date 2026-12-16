import { emailFrom } from '@/lib/site'
import { Resend } from 'resend'
import { tierDisplayName } from '@/app/api/stripe/webhook/handlers'
import { chargeLine, isPaidTier, type BillingCycle } from '@/lib/billing/plans'

function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null
  return new Resend(process.env.RESEND_API_KEY)
}

function upgradeBenefits(tier: string): string {
  if (tier === 'creator') {
    return '<li>Monitor up to 3 industries</li><li>Create up to 20 Jacks per day</li><li>Create Jacks for every supported platform</li>'
  }
  if (tier === 'pro') {
    return '<li>Monitor up to 10 industries</li><li>Unlimited Jacks</li><li>Custom voice profile</li><li>API access</li>'
  }
  if (tier === 'agency') {
    return '<li>Everything in Pro</li><li>Unlimited industries</li><li>Direct email support from the people who build it</li>'
  }
  return ''
}

export async function sendUpgradeEmail(
  email: string,
  tier: string,
  billing: BillingCycle = 'monthly'
): Promise<void> {
  const resend = getResend()
  if (!resend) return

  const tierName = tierDisplayName(tier)
  try {
    const result = await resend.emails.send({
      from: emailFrom(),
      to: email,
      subject: `Welcome to NewsJack ${tierName}!`,
      html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #1e293b;">Welcome to NewsJack ${tierName}!</h1>
        <p style="color: #475569; font-size: 16px; line-height: 1.6;">
          Your upgrade to the <strong>${tierName}</strong> plan is confirmed.
          You'll be charged <strong>${isPaidTier(tier) ? chargeLine(tier, billing).replace('£', '&pound;') : ''}</strong>.
        </p>
        <p style="color: #475569; font-size: 16px; line-height: 1.6;">
          Here's what you can do now:
        </p>
        <ul style="color: #475569; font-size: 16px; line-height: 1.8;">
          ${upgradeBenefits(tier)}
        </ul>
        <a href="https://newsjack.cc/dashboard" style="display: inline-block; background: linear-gradient(135deg, #ef4444, #f97316); color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 16px;">
          Go to Dashboard
        </a>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 32px;">
          Questions? Reply to this email or visit <a href="https://newsjack.cc" style="color: #ef4444;">newsjack.cc</a>.
        </p>
      </div>
    `,
    })
    if (result.error) console.error('Failed to send upgrade email:', result.error)
  } catch (error) {
    // Billing state is authoritative. A welcome-email outage must not make
    // Stripe retry a subscription update that already succeeded.
    console.error('Failed to send upgrade email:', error)
  }
}
