import { Router } from 'express'
import { currentUser, requireAuth } from '../middleware/auth'
import { validateId, validateMemberRole } from '../services/validation'
import { requireMember, requireOwner } from '../services/access'
import { changeMemberRole, listMembers, removeMember } from '../services/members'
import { ws } from '../services/ws'

export const membersRouter = Router()

membersRouter.use(requireAuth)

membersRouter.get('/:roomId/members', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    await requireMember(roomId, user.id)
    const members = await listMembers(roomId)
    res.json({ members })
  } catch (err) {
    next(err)
  }
})

membersRouter.patch('/:roomId/members/:userId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const targetUserId = validateId(req.params.userId, 'user ID')
    const user = currentUser(req)
    await requireOwner(roomId, user.id)
    const role = validateMemberRole(req.body?.role)
    const member = await changeMemberRole(roomId, targetUserId, role)
    ws.broadcastToRoom(roomId, {
      type: 'member:updated',
      payload: { roomId, member: { userId: member.userId, role: member.role, name: member.name, email: member.email } },
    })
    res.json({ member })
  } catch (err) {
    next(err)
  }
})

membersRouter.delete('/:roomId/members/:userId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const targetUserId = validateId(req.params.userId, 'user ID')
    const user = currentUser(req)
    await requireOwner(roomId, user.id)
    await removeMember(roomId, targetUserId)
    ws.broadcastToRoom(roomId, { type: 'member:removed', payload: { roomId, userId: targetUserId } })
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})
