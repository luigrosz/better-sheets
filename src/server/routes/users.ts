import { asc } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../db/index'
import { users } from '../db/schema/index'
import { requireAuth } from '../middleware/auth'

/**
 * A minimal directory so room owners can select an existing account when
 * inviting someone to a room (§18 "selects existing User B"). Only non-sensitive
 * fields are returned.
 */
export const usersRouter = Router()

usersRouter.use(requireAuth)

usersRouter.get('/', async (_req, res, next) => {
  try {
    const rows = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .orderBy(asc(users.name), asc(users.email))
    res.json({ users: rows })
  } catch (err) {
    next(err)
  }
})
