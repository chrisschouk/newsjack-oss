import { describe, it, expect } from 'vitest'
import crypto from 'crypto'
import { decryptToken, encryptToken, loadKey, tokenCryptoAvailable, TokenCryptoError } from './crypto'

const KEY_B64 = crypto.randomBytes(32).toString('base64')
const KEY_HEX = crypto.randomBytes(32).toString('hex')

describe('loadKey', () => {
  it('accepts a base64 key, which is what openssl rand -base64 32 gives', () => {
    expect(loadKey(KEY_B64)).toHaveLength(32)
  })

  it('accepts a hex key too, since that is the other obvious one-liner', () => {
    expect(loadKey(KEY_HEX)).toHaveLength(32)
  })

  it('refuses a missing key with a message that says how to make one', () => {
    expect(() => loadKey(undefined)).toThrow(/openssl rand/)
    expect(() => loadKey('   ')).toThrow(TokenCryptoError)
  })

  it('refuses a key of the wrong length rather than padding it', () => {
    // A short key that silently works is worse than a loud failure at boot.
    expect(() => loadKey(Buffer.from('too short').toString('base64'))).toThrow(/32 bytes/)
  })
})

describe('encryptToken / decryptToken', () => {
  const key = loadKey(KEY_B64)
  const token = 'AQV8ExampleLinkedInAccessToken.With.Dots'

  it('round-trips a token', () => {
    expect(decryptToken(encryptToken(token, key), key)).toBe(token)
  })

  it('never leaves the token readable in the stored value', () => {
    const stored = encryptToken(token, key)
    expect(stored).not.toContain(token)
    expect(stored).not.toContain('LinkedIn')
  })

  it('produces a different ciphertext every time for the same token', () => {
    // A fresh IV per encryption. Reusing one with GCM leaks the key stream.
    const a = encryptToken(token, key)
    const b = encryptToken(token, key)
    expect(a).not.toBe(b)
    expect(decryptToken(a, key)).toBe(decryptToken(b, key))
  })

  it('round-trips a token containing dots without the format losing track', () => {
    // The stored format is dot-separated and LinkedIn tokens contain dots, so
    // a naive split would truncate the token.
    expect(decryptToken(encryptToken('a.b.c.d.e', key), key)).toBe('a.b.c.d.e')
  })

  it('rejects a tampered ciphertext instead of returning something else', () => {
    const stored = encryptToken(token, key)
    const parts = stored.split('.')
    const flipped = Buffer.from(parts[3], 'base64url')
    flipped[0] ^= 0xff
    parts[3] = flipped.toString('base64url')
    expect(() => decryptToken(parts.join('.'), key)).toThrow(TokenCryptoError)
  })

  it('rejects a value encrypted under a different key', () => {
    const other = loadKey(KEY_HEX)
    expect(() => decryptToken(encryptToken(token, key), other)).toThrow(TokenCryptoError)
  })

  it('rejects anything that is not the v1 format', () => {
    expect(() => decryptToken('plaintext-token', key)).toThrow(/v1 format/)
    expect(() => decryptToken('v2.a.b.c', key)).toThrow(/v1 format/)
  })

  it('says nothing about why decryption failed', () => {
    // A bad key and a modified ciphertext are not distinguishable to the
    // caller, and neither belongs in a log.
    const other = loadKey(KEY_HEX)
    try {
      decryptToken(encryptToken(token, key), other)
    } catch (err) {
      expect((err as Error).message).toBe('Stored token could not be decrypted')
    }
  })

  it('refuses to encrypt nothing', () => {
    expect(() => encryptToken('', key)).toThrow(/empty token/)
  })
})

describe('tokenCryptoAvailable', () => {
  it('reports false when no key is configured', () => {
    const original = process.env.SOCIAL_TOKEN_KEY
    delete process.env.SOCIAL_TOKEN_KEY
    expect(tokenCryptoAvailable()).toBe(false)
    if (original !== undefined) process.env.SOCIAL_TOKEN_KEY = original
  })

  it('reports true for a usable key', () => {
    const original = process.env.SOCIAL_TOKEN_KEY
    process.env.SOCIAL_TOKEN_KEY = KEY_B64
    expect(tokenCryptoAvailable()).toBe(true)
    if (original === undefined) delete process.env.SOCIAL_TOKEN_KEY
    else process.env.SOCIAL_TOKEN_KEY = original
  })
})
