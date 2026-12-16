/**
 * Where this NewsJack instance lives and who its email comes from.
 *
 * Both default to the hosted newsjack.cc values, so the hosted site behaves
 * exactly as before. A self-hosted instance sets NEXT_PUBLIC_SITE_URL and
 * EMAIL_FROM (docs/SELF_HOSTING.md); without EMAIL_FROM, Resend refuses to send
 * from a domain the account has not verified.
 */

export const DEFAULT_SITE_URL = 'https://newsjack.cc'
export const DEFAULT_EMAIL_FROM = 'NewsJack by Total Audio Promo <info@totalaudiopromo.com>'
export const DEFAULT_CONTACT_EMAIL = 'info@totalaudiopromo.com'

type SiteEnvironment = Record<string, string | undefined>

/** The instance's public address, with no trailing slash. */
export function siteUrl(env: SiteEnvironment = process.env): string {
  const value = env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_SITE_URL
  return value.replace(/\/+$/, '')
}

/** The From header for every email the instance sends. */
export function emailFrom(env: SiteEnvironment = process.env): string {
  return env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM
}

/** The inbox that receives contact-form messages. */
export function contactEmail(env: SiteEnvironment = process.env): string {
  return env.CONTACT_EMAIL?.trim() || DEFAULT_CONTACT_EMAIL
}
