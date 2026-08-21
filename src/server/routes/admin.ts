import { asc, eq } from 'drizzle-orm'
import { Router, type Request } from 'express'
import { db } from '../db/index'
import { siteInvitations, users } from '../db/schema/index'
import { config } from '../config'
import { currentUser, requireAdmin } from '../middleware/auth'
import { HttpError } from '../middleware/error'
import { hashToken, generateToken } from '../auth/tokens'
import { validateId } from '../services/validation'
import { ws } from '../services/ws'

export const adminRouter = Router()

adminRouter.use(requireAdmin)

function origin(req: Request): string {
  return `${req.protocol}://${req.get('host')}`
}

adminRouter.post('/invitations', async (req, res, next) => {
  try {
    const admin = currentUser(req)
    const token = generateToken()
    const tokenHash = hashToken(token)
    const expiresAt = new Date(Date.now() + config.siteInviteTtlMs)

    const rows = await db
      .insert(siteInvitations)
      .values({ tokenHash, createdBy: admin.id, expiresAt })
      .returning()
    const invitation = rows[0]

    const inviteUrl = `${origin(req)}/register?invite=${token}`
    ws.broadcastToAdmins({ type: 'site-invitation:created', payload: { invitationId: invitation.id } })

    res.status(201).json({
      id: invitation.id,
      inviteUrl,
      expiresAt: invitation.expiresAt.toISOString(),
      createdAt: invitation.createdAt.toISOString(),
    })
  } catch (err) {
    next(err)
  }
})

adminRouter.get('/invitations', async (_req, res, next) => {
  try {
    const rows = await db.select().from(siteInvitations).orderBy(asc(siteInvitations.createdAt))
    const now = new Date()
    res.json({
      invitations: rows.map((i) => ({
        id: i.id,
        createdBy: i.createdBy,
        usedBy: i.usedBy,
        expiresAt: i.expiresAt.toISOString(),
        usedAt: i.usedAt?.toISOString() ?? null,
        createdAt: i.createdAt.toISOString(),
        status: i.usedBy ? 'used' : i.expiresAt <= now ? 'expired' : 'unused',
      })),
    })
  } catch (err) {
    next(err)
  }
})

adminRouter.delete('/invitations/:invitationId', async (req, res, next) => {
  try {
    const invitationId = validateId(req.params.invitationId, 'invitation ID')
    const rows = await db
      .select()
      .from(siteInvitations)
      .where(eq(siteInvitations.id, invitationId))
      .limit(1)
    const invitation = rows[0]
    if (!invitation) {
      throw new HttpError(404, 'Invitation not found.')
    }
    if (invitation.usedBy) {
      throw new HttpError(400, 'A used invitation cannot be revoked.')
    }
    await db.delete(siteInvitations).where(eq(siteInvitations.id, invitationId))
    ws.broadcastToAdmins({ type: 'site-invitation:revoked', payload: { invitationId } })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

adminRouter.get('/users', async (_req, res, next) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.createdAt))
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        createdAt: u.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    next(err)
  }
})
