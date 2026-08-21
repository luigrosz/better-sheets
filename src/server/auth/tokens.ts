import { createHash, randomBytes } from 'node:crypto'

/** Cryptographically random token (URL-safe). */
export function generateToken(): string {
  return randomBytes(32).toString('base64url')
}

/** sha256 hex digest of a token. Only hashes are stored for invitation tokens. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Random session identifier placed in the HTTP-only cookie. */
export function generateSessionId(): string {
  return randomBytes(32).toString('base64url')
}
