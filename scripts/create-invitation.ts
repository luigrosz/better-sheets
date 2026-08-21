/**
 * Operator bootstrap: mint the first website invitation.
 *
 * Registration is invite-only, but the first administrator must itself register
 * via a valid invitation (§6, §12). This script creates that first invitation
 * directly in the database (server-side only — never through a public route),
 * prints the one-time invitation URL, and exits.
 *
 *   npm run invite:create
 *   DATABASE_URL=... npx tsx scripts/create-invitation.ts
 */

import { db, runMigrations } from '../src/server/db/index'
import { siteInvitations } from '../src/server/db/schema/index'
import { generateToken, hashToken } from '../src/server/auth/tokens'
import { config } from '../src/server/config'

async function main(): Promise<void> {
  await runMigrations()

  const token = generateToken()
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + config.siteInviteTtlMs)

  await db.insert(siteInvitations).values({ tokenHash, createdBy: null, expiresAt })

  const baseUrl = process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000'
  const url = `${baseUrl.replace(/\/$/, '')}/register?invite=${token}`
  console.log('Invitation created. Share this one-time URL with the first administrator:')
  console.log('')
  console.log(`  ${url}`)
  console.log('')
  console.log(`Expires: ${expiresAt.toISOString()}`)
  process.exit(0)
}

main().catch((err) => {
  console.error('Failed to create invitation:', err)
  process.exit(1)
})
