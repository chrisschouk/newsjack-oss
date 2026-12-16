/**
 * NewsJack's look on the Stripe Checkout page.
 *
 * The Stripe account is shared with Total Audio Promo, whose account branding
 * (cream and cyan, "Total Audio Promo") is what Checkout shows by default. Each
 * NewsJack session overrides it with `branding_settings`.
 *
 * Logo and icon: a Stripe File (purpose business_logo / business_icon) when
 * STRIPE_NEWSJACK_LOGO_FILE / STRIPE_NEWSJACK_ICON_FILE are set, otherwise the
 * PNG marks served from newsjack.cc. `scripts/stripe-newsjack-setup.mjs`
 * uploads the files and prints the env values.
 */

/** The red of the original NewsJack buttons (Tailwind red-500). */
export const NEWSJACK_RED = '#ef4444'

const SITE = 'https://newsjack.cc'

type Mark = { type: 'file'; file: string } | { type: 'url'; url: string }

export interface CheckoutBranding {
  display_name: string
  button_color: string
  font_family: string
  border_style: string
  logo: Mark
  icon: Mark
}

function mark(fileId: string | undefined, path: string): Mark {
  return fileId ? { type: 'file', file: fileId } : { type: 'url', url: `${SITE}${path}` }
}

export function checkoutBranding(env: Record<string, string | undefined>): CheckoutBranding {
  return {
    display_name: 'NewsJack',
    button_color: NEWSJACK_RED,
    // The site's body face is Inter, which Checkout offers.
    font_family: 'inter',
    // The site's cards and buttons are rounded, not pill or square.
    border_style: 'rounded',
    logo: mark(env.STRIPE_NEWSJACK_LOGO_FILE, '/brand/newsjack-logo.png'),
    icon: mark(env.STRIPE_NEWSJACK_ICON_FILE, '/brand/newsjack-icon.png'),
  }
}

/** True when Stripe rejected the request because of the branding block itself. */
export function isBrandingRejection(error: unknown): boolean {
  const e = error as { type?: string; param?: string; message?: string } | null
  if (!e || e.type !== 'StripeInvalidRequestError') return false
  return Boolean(
    e.param?.startsWith('branding_settings') || e.message?.includes('branding_settings')
  )
}
