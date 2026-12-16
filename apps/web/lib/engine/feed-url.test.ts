import { describe, expect, it, vi } from 'vitest'
import { isPublicAddress, normaliseFeedUrl, resolvePublicFeedUrl } from './feed-url'

describe('feed URL safety', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '::1',
    'fc00::1',
    'fe80::1',
  ])('rejects the non-public address %s', (address) => {
    expect(isPublicAddress(address)).toBe(false)
  })

  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])(
    'accepts the public address %s',
    (address) => {
      expect(isPublicAddress(address)).toBe(true)
    }
  )

  it('allows only credential-free HTTP feeds on public hosts', () => {
    expect(normaliseFeedUrl('https://example.com/feed.xml#latest')).toBe(
      'https://example.com/feed.xml'
    )
    expect(() => normaliseFeedUrl('file:///etc/passwd')).toThrow(/HTTP or HTTPS/)
    expect(() => normaliseFeedUrl('https://user:pass@example.com/feed')).toThrow(/credentials/)
    expect(() => normaliseFeedUrl('http://localhost/feed')).toThrow(/public host/)
    expect(() => normaliseFeedUrl('http://127.0.0.1/feed')).toThrow(/public address/)
  })

  it('rejects a public-looking hostname when DNS resolves it privately', async () => {
    const lookup = vi.fn().mockResolvedValue([{ address: '10.0.0.8', family: 4 }])
    await expect(resolvePublicFeedUrl('https://feeds.example/rss', lookup)).rejects.toThrow(
      /public addresses/
    )
  })

  it('rejects a mixed public and private DNS answer', async () => {
    const lookup = vi.fn().mockResolvedValue([
      { address: '1.1.1.1', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ])
    await expect(resolvePublicFeedUrl('https://feeds.example/rss', lookup)).rejects.toThrow(
      /public addresses/
    )
  })
})
