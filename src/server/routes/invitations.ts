import { Router } from 'express'
import { currentUser, requireAuth } from '../middleware/auth'
import { validateId, validateMemberRole } from '../services/validation'
import { requireOwner } from '../services/access'
import {
  acceptRoomInvitation,
  createRoomInvitation,
  listIncomingInvitations,
  rejectRoomInvitation,
} from '../services/roomInvitations'
import { getMember } from '../services/members'
import { ws } from '../services/ws'

export const invitationsRouter = Router()

invitationsRouter.use(requireAuth)

// Create a room invitation (owner only).
invitationsRouter.post('/rooms/:roomId/invitations', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    await requireOwner(roomId, user.id)
    const invitedUserId = validateId(req.body?.invitedUserId, 'user ID')
    const role = validateMemberRole(req.body?.role)

    const invitation = await createRoomInvitation(roomId, user.id, invitedUserId, role)

    ws.broadcastToUser(invitedUserId, {
      type: 'invitation:received',
      payload: { roomId, invitationId: invitation.id, invitedUserId, role },
    })

    res.status(201).json({ invitation: { ...invitation, expiresAt: invitation.expiresAt.toISOString() } })
  } catch (err) {
    next(err)
  }
})

// List the current user's pending invitations.
invitationsRouter.get('/invitations', async (req, res, next) => {
  try {
    const user = currentUser(req)
    const invitations = await listIncomingInvitations(user.id)
    res.json({ invitations })
  } catch (err) {
    next(err)
  }
})

invitationsRouter.post('/invitations/:invitationId/accept', async (req, res, next) => {
  try {
    const invitationId = validateId(req.params.invitationId, 'invitation ID')
    const user = currentUser(req)
    const result = await acceptRoomInvitation(invitationId, user.id)

    const member = await getMember(result.roomId, user.id)
    if (member) {
      ws.broadcastToRoom(result.roomId, {
        type: 'member:added',
        payload: { roomId: result.roomId, member: { userId: member.userId, role: member.role, name: member.name, email: member.email } },
      })
    }
    ws.broadcastToRoom(result.roomId, {
      type: 'invitation:accepted',
      payload: { roomId: result.roomId, invitationId, invitedUserId: user.id, role: result.role },
    })

    res.json({ roomId: result.roomId })
  } catch (err) {
    next(err)
  }
})

invitationsRouter.post('/invitations/:invitationId/reject', async (req, res, next) => {
  try {
    const invitationId = validateId(req.params.invitationId, 'invitation ID')
    const user = currentUser(req)
    const result = await rejectRoomInvitation(invitationId, user.id)

    ws.broadcastToRoom(result.roomId, {
      type: 'invitation:rejected',
      payload: { roomId: result.roomId, invitationId, invitedUserId: user.id, role: 'viewer' },
    })

    res.status(204).end()
  } catch (err) {
    next(err)
  }
})
