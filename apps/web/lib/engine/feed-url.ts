import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'

export class UnsafeFeedUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsafeFeedUrlError'
  }
}

type Lookup = (
  hostname: string
) => Promise<Array<{ address: string; family: number }> | { address: string; family: number }>

const BLOCKED_IPV4_RANGES: Array<[number, number]> = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0a80000, 16],
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4],
]

function ipv4Number(address: string): number {
  return address
    .split('.')
    .map(Number)
    .reduce((value, octet) => ((value << 8) | octet) >>> 0, 0)
}

function isInIpv4Range(address: number, base: number, prefix: number): boolean {
  const mask = (0xffffffff << (32 - prefix)) >>> 0
  return (address & mask) === (base & mask)
}

function blockedIpv4(address: string): boolean {
  const value = ipv4Number(address)
  return BLOCKED_IPV4_RANGES.some(([base, prefix]) => isInIpv4Range(value, base, prefix))
}

function blockedIpv6(address: string): boolean {
  const value = address.toLowerCase().replace(/^\[|\]$/g, '')
  if (value.startsWith('::ffff:')) return blockedIpv4(value.slice('::ffff:'.length))
  return (
    value === '::' ||
    value === '::1' ||
    value.startsWith('fc') ||
    value.startsWith('fd') ||
    /^fe[89ab]/.test(value) ||
    value.startsWith('ff') ||
    value.startsWith('2001:db8')
  )
}

export function isPublicAddress(address: string): boolean {
  const value = address.replace(/^\[|\]$/g, '')
  const family = isIP(value)
  if (family === 4) return !blockedIpv4(value)
  if (family === 6) return !blockedIpv6(value)
  return false
}

function blockedHostname(hostname: string): boolean {
  const value = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return (
    value === 'localhost' ||
    value.endsWith('.localhost') ||
    value.endsWith('.local') ||
    value.endsWith('.internal')
  )
}

/** Validate and canonicalise a feed URL before it is persisted. */
export function normaliseFeedUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new UnsafeFeedUrlError('Feed URL is invalid.')
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UnsafeFeedUrlError('Feed URL must use HTTP or HTTPS.')
  }
  if (url.username || url.password) {
    throw new UnsafeFeedUrlError('Feed URL must not contain credentials.')
  }
  if (blockedHostname(url.hostname)) {
    throw new UnsafeFeedUrlError('Feed URL must use a public host.')
  }

  const literal = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(literal) && !isPublicAddress(literal)) {
    throw new UnsafeFeedUrlError('Feed URL must use a public address.')
  }
  url.hash = ''
  return url.toString()
}

/** Resolve the host immediately before fetching and reject any private answer. */
export async function resolvePublicFeedUrl(
  value: string,
  lookup: Lookup = (hostname) => dnsLookup(hostname, { all: true, verbatim: true })
): Promise<string> {
  const normalised = normaliseFeedUrl(value)
  const hostname = new URL(normalised).hostname.replace(/^\[|\]$/g, '')
  if (isIP(hostname)) return normalised

  let result: Awaited<ReturnType<Lookup>>
  try {
    result = await lookup(hostname)
  } catch {
    throw new UnsafeFeedUrlError('Feed host could not be resolved.')
  }
  const answers = Array.isArray(result) ? result : [result]
  if (answers.length === 0 || answers.some(({ address }) => !isPublicAddress(address))) {
    throw new UnsafeFeedUrlError('Feed host did not resolve to public addresses.')
  }
  return normalised
}
