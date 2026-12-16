/**
 * The consent cookie's name and version, without `'use client'`, so the root
 * layout can read them too. lib/consent.ts owns reading and writing the choice.
 */

/** Bump when the categories or the wording of the banner change. */
export const CONSENT_VERSION = 'v1'

export const CONSENT_COOKIE_NAME = 'nj_consent'

/**
 * Runs in <head> before first paint. It marks <html> when a current choice
 * exists, so CSS can hide the server-rendered banner without a flash.
 *
 * Why the banner is server-rendered at all: on 8 November 2026 a mobile trace
 * of the homepage and /roast showed the banner, mounted after hydration, as the
 * Largest Contentful Paint element at 2.1s against 1.4s for the hero copy. A
 * banner already in the HTML paints with the page.
 */
export const CONSENT_MARKER_SCRIPT = `try{if(/(?:^|; )${CONSENT_COOKIE_NAME}=${CONSENT_VERSION}\\.(accepted|rejected)(?:;|$)/.test(document.cookie))document.documentElement.setAttribute('data-consent','set')}catch(e){}`
