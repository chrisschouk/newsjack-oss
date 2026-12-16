/**
 * Encryption for third-party OAuth tokens at rest.
 *
 * `mcp_oauth_tokens` stores a SHA-256 hash because those are tokens NewsJack
 * issues and only ever needs to compare. A LinkedIn access token is the
 * opposite: the platform issued it to us and we have to replay it verbatim on
 * every publish, so it has to be recoverable. Recoverable and plaintext are not
 * the same thing, hence this.
 *
 * AES-256-GCM, so the ciphertext is authenticated: a token tampered with in the
 * database fails to decrypt rather than being replayed as something else.
 * A fresh 12-byte IV per encryption, because reusing an IV with GCM leaks the
 * key stream and is the classic way to get this wrong.
 *
 * Stored as `v1.<iv>.<authTag>.<ciphertext>`, all base64url. The version prefix
 * is there so a future key rotation or algorithm change can be told apart from
 * a corrupt value instead of guessed at.
 */

import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_BYTES = 12
const KEY_BYTES = 32
const VERSION = 'v1'

/** Thrown for anything wrong with the key or the ciphertext. */
export class TokenCryptoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TokenCryptoError'
  }
}

/**
 * Reads SOCIAL_TOKEN_KEY and returns the 32 raw bytes.
 *
 * Accepts base64 or hex, since "generate a key" produces either depending on
 * which one-liner someone reaches for, and a key that is the right length in
 * the wrong encoding is a confusing failure at publish time rather than at
 * boot.
 */
export function loadKey(raw: string | undefined = process.env.SOCIAL_TOKEN_KEY): Buffer {
  if (!raw || !raw.trim()) {
    throw new TokenCryptoError(
      'SOCIAL_TOKEN_KEY is not set. Generate one with: openssl rand -base64 32'
    )
  }

  const trimmed = raw.trim()

  const candidates: Buffer[] = []
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) candidates.push(Buffer.from(trimmed, 'hex'))
  candidates.push(Buffer.from(trimmed, 'base64'))

  const key = candidates.find((buf) => buf.length === KEY_BYTES)
  if (!key) {
    throw new TokenCryptoError(
      `SOCIAL_TOKEN_KEY must decode to ${KEY_BYTES} bytes (base64 or hex). ` +
        'Generate one with: openssl rand -base64 32'
    )
  }

  return key
}

/** Encrypts a token. Returns `v1.<iv>.<tag>.<ciphertext>`, all base64url. */
export function encryptToken(plaintext: string, key: Buffer = loadKey()): string {
  if (!plaintext) throw new TokenCryptoError('Refusing to encrypt an empty token')

  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return [
    VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.')
}

/** Reverses {@link encryptToken}. Throws if the value was tampered with. */
export function decryptToken(payload: string, key: Buffer = loadKey()): string {
  const parts = payload.split('.')
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new TokenCryptoError('Stored token is not in the expected v1 format')
  }

  const [, ivB64, tagB64, dataB64] = parts

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, 'base64url'))
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    // Deliberately vague: the caller cannot act on the difference between a bad
    // key and a modified ciphertext, and neither belongs in a log.
    throw new TokenCryptoError('Stored token could not be decrypted')
  }
}

/**
 * Whether token encryption is usable at all.
 *
 * The connect flow checks this before sending anyone to LinkedIn: finding out
 * the key is missing after the user has authorised means an account granted and
 * then dropped on the floor.
 */
export function tokenCryptoAvailable(): boolean {
  try {
    loadKey()
    return true
  } catch {
    return false
  }
}
