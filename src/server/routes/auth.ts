import { eq } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../db/index'
import { siteInvitations, users } from '../db/schema/index'
import { config } from '../config'
import { createSession, destroySession, toPublicUser } from '../auth/sessions'
import { hashToken } from '../auth/tokens'
import { preparePassword, verifyPassword } from '../auth/password'
import { clearSessionCookie, readCookie, setSessionCookie } from '../middleware/cookies'
import { currentUser, requireAuth } from '../middleware/auth'
import { HttpError } from '../middleware/error'
import {
  validateEmail,
  validateInvitationToken,
  validateName,
  validatePassword,
} from '../services/validation'

// Arbitrary but stable key serializing concurrent registrations so the
// "first user becomes admin" decision is made atomically with no race.
const FIRST_USER_LOCK_KEY = 20260820

export const authRouter = Router()

authRouter.post('/register', async (req, res, next) => {
  try {
    const email = validateEmail(req.body?.email)
    const name = validateName(req.body?.name)
    const password = validatePassword(req.body?.password)
    const inviteToken = validateInvitationToken(req.body?.inviteToken)

    const tokenHash = hashToken(inviteToken)

    const user = await db.transaction(async (tx) => {
      // Serialize registrations so the first-user check cannot race.
      await tx.execute(`select pg_advisory_xact_lock(${FIRST_USER_LOCK_KEY})`)

      const inviteRows = await tx
        .select()
        .from(siteInvitations)
        .where(eq(siteInvitations.tokenHash, tokenHash))
        .limit(1)
      const invitation = inviteRows[0]
      if (!invitation) {
        throw new HttpError(400, 'Invalid or already used invitation.')
      }
      if (invitation.usedBy) {
        throw new HttpError(400, 'This invitation has already been used.')
      }
      if (invitation.expiresAt <= new Date()) {
        throw new HttpError(410, 'This invitation has expired.')
      }

      const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
      if (existing[0]) {
        throw new HttpError(409, 'An account with that email already exists.')
      }

      const userCount = await tx.$count(users)
      const role = userCount === 0 ? 'admin' : 'user'

      const preparedPassword = await preparePassword(password)
      const created = await tx
        .insert(users)
        .values({ email, name, password: preparedPassword, role })
        .returning()

      await tx
        .update(siteInvitations)
        .set({ usedBy: created[0].id, usedAt: new Date() })
        .where(eq(siteInvitations.id, invitation.id))

      return created[0]
    })

    const sessionId = await createSession(user.id)
    setSessionCookie(res, sessionId)
    res.status(201).json({ user: toPublicUser(user) })
  } catch (err) {
    next(err)
  }
})

authRouter.post('/login', async (req, res, next) => {
  try {
    const email = validateEmail(req.body?.email)
    const password = validatePassword(req.body?.password)

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1)
    const user = rows[0]
    if (!user || !(await verifyPassword(password, user.password))) {
      throw new HttpError(401, 'Invalid email or password.')
    }

    const sessionId = await createSession(user.id)
    setSessionCookie(res, sessionId)
    res.json({ user: toPublicUser(user) })
  } catch (err) {
    next(err)
  }
})

authRouter.post('/logout', async (req, res, next) => {
  try {
    const sessionId = readCookie(req, config.sessionCookieName)
    if (sessionId) {
      await destroySession(sessionId)
    }
    clearSessionCookie(res)
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: toPublicUser(currentUser(req)) })
})
