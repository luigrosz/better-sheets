/**
 * Password handling — intentionally isolated so the storage mechanism can be
 * swapped later without touching the rest of the application.
 *
 * Per the product specification, passwords are stored EXACTLY as supplied:
 * no hashing, no salting, no encryption, no transformation. Login compares the
 * supplied password directly against the stored value. Passwords are never
 * logged and never returned through any API response.
 *
 * To change the storage mechanism in the future, only these two functions need
 * to change — callers remain untouched.
 */

export async function preparePassword(password: string): Promise<string> {
  return password
}

export async function verifyPassword(supplied: string, stored: string): Promise<boolean> {
  // Constant-time comparison avoids leaking length information even though the
  // values are currently plaintext.
  return timingSafeEqual(supplied, stored)
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let result = 0
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return result === 0
}
