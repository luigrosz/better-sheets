import { Router } from 'express'
import { currentUser, requireAuth } from '../middleware/auth'
import { validateId, validateRoomName } from '../services/validation'
import { requireOwner } from '../services/access'
import { createRoom, deleteRoom, getRoomState, listRoomsForUser, renameRoom } from '../services/rooms'

export const roomsRouter = Router()

roomsRouter.use(requireAuth)

roomsRouter.get('/', async (req, res, next) => {
  try {
    const user = currentUser(req)
    const rooms = await listRoomsForUser(user.id)
    res.json({
      rooms: rooms.map((r) => ({
        id: r.id,
        name: r.name,
        ownerId: r.ownerId,
        role: r.role,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    })
  } catch (err) {
    next(err)
  }
})

roomsRouter.post('/', async (req, res, next) => {
  try {
    const user = currentUser(req)
    const name = validateRoomName(req.body?.name)
    const room = await createRoom(user.id, name)
    res.status(201).json({ room: { ...room, createdAt: room.createdAt.toISOString() } })
  } catch (err) {
    next(err)
  }
})

roomsRouter.get('/:roomId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    const state = await getRoomState(roomId, user.id)
    res.json(state)
  } catch (err) {
    next(err)
  }
})

roomsRouter.patch('/:roomId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    await requireOwner(roomId, user.id)
    const name = validateRoomName(req.body?.name)
    await renameRoom(roomId, name)
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
})

roomsRouter.delete('/:roomId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    await requireOwner(roomId, user.id)
    await deleteRoom(roomId)
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})
