import { Router } from 'express'
import { currentUser, requireAuth } from '../middleware/auth'
import {
  validateBlockReason,
  validateCardNotes,
  validateCardTitle,
  validateColumnType,
  validateId,
  validateUrgency,
} from '../services/validation'
import { requireEditor } from '../services/access'
import { blockCard, createCard, deleteCard, moveCard, updateCardTitle } from '../services/cards'
import { ws } from '../services/ws'
import type { Card, CardBlock, ColumnType } from '../../shared/types/index'

export const cardsRouter = Router()

cardsRouter.use(requireAuth)

interface DbCard {
  id: string
  roomId: string
  columnId: string
  title: string
  notes: string | null
  position: number
  createdBy: string
  createdAt: Date
  urgency: string | null
  updatedAt: Date
}

function toCard(card: DbCard): Card {
  return {
    id: card.id,
    roomId: card.roomId,
    columnId: card.columnId as ColumnType,
    title: card.title,
    notes: card.notes ?? null,
    urgency: card.urgency as Card['urgency'],
    position: card.position,
    createdBy: card.createdBy,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  }
}

function toBlock(block: {
  id: string
  blockedCardId: string
  blockingCardId: string | null
  reason: string | null
  createdAt: Date
}): CardBlock {
  return {
    id: block.id,
    blockedCardId: block.blockedCardId,
    blockingCardId: block.blockingCardId ?? null,
    reason: block.reason ?? null,
    createdAt: block.createdAt.toISOString(),
  }
}

cardsRouter.post('/:roomId/cards', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const user = currentUser(req)
    await requireEditor(roomId, user.id)
    const title = validateCardTitle(req.body?.title)
    const columnId = validateColumnType(req.body?.columnId) as ColumnType
    const urgency = validateUrgency(req.body?.urgency)
    const notes = validateCardNotes(req.body?.notes)

    const result = await createCard(roomId, user.id, { title, columnId, urgency, notes })
    ws.broadcastToRoom(roomId, { type: 'card:created', payload: { roomId, card: toCard(result.card) } })
    res.status(201).json({ card: toCard(result.card) })
  } catch (err) {
    next(err)
  }
})

cardsRouter.patch('/:roomId/cards/:cardId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const cardId = validateId(req.params.cardId, 'card ID')
    const user = currentUser(req)
    await requireEditor(roomId, user.id)
    const title = validateCardTitle(req.body?.title)
    const urgency = req.body && Object.prototype.hasOwnProperty.call(req.body, 'urgency')
      ? validateUrgency(req.body.urgency)
      : undefined
    const notes = req.body && Object.prototype.hasOwnProperty.call(req.body, 'notes')
      ? validateCardNotes(req.body.notes)
      : undefined

    const result = await updateCardTitle(roomId, cardId, { title, urgency, notes })
    ws.broadcastToRoom(roomId, { type: 'card:updated', payload: { roomId, card: toCard(result.card) } })
    res.json({ card: toCard(result.card) })
  } catch (err) {
    next(err)
  }
})

cardsRouter.delete('/:roomId/cards/:cardId', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const cardId = validateId(req.params.cardId, 'card ID')
    const user = currentUser(req)
    await requireEditor(roomId, user.id)

    const result = await deleteCard(roomId, cardId)
    ws.broadcastToRoom(roomId, { type: 'card:deleted', payload: { roomId, cardId } })
    for (const released of result.releasedCards) {
      ws.broadcastToRoom(roomId, { type: 'card:moved', payload: { roomId, card: toCard(released) } })
      ws.broadcastToRoom(roomId, {
        type: 'card:blocking-changed',
        payload: { roomId, cardId: released.id, block: null },
      })
    }
    res.status(204).end()
  } catch (err) {
    next(err)
  }
})

cardsRouter.post('/:roomId/cards/:cardId/move', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const cardId = validateId(req.params.cardId, 'card ID')
    const user = currentUser(req)
    await requireEditor(roomId, user.id)
    const columnId = validateColumnType(req.body?.columnId) as ColumnType
    const beforeCardId = req.body?.beforeCardId ? validateId(req.body.beforeCardId, 'card ID') : null

    const result = await moveCard(roomId, cardId, { columnId, beforeCardId })
    ws.broadcastToRoom(roomId, { type: 'card:moved', payload: { roomId, card: toCard(result.card) } })
    if (result.blockRemoved) {
      ws.broadcastToRoom(roomId, { type: 'card:blocking-changed', payload: { roomId, cardId, block: null } })
    }
    res.json({ card: toCard(result.card) })
  } catch (err) {
    next(err)
  }
})

cardsRouter.post('/:roomId/cards/:cardId/block', async (req, res, next) => {
  try {
    const roomId = validateId(req.params.roomId, 'room ID')
    const cardId = validateId(req.params.cardId, 'card ID')
    const user = currentUser(req)
    await requireEditor(roomId, user.id)
    const rawBlockingCardId = req.body?.blockingCardId
    const blockingCardId = rawBlockingCardId ? validateId(rawBlockingCardId, 'blocking card ID') : null
    const reason = validateBlockReason(req.body?.reason)

    const result = await blockCard(roomId, cardId, { blockingCardId, reason })
    ws.broadcastToRoom(roomId, { type: 'card:moved', payload: { roomId, card: toCard(result.card) } })
    ws.broadcastToRoom(roomId, {
      type: 'card:blocking-changed',
      payload: { roomId, cardId, block: toBlock(result.block) },
    })
    res.json({ card: toCard(result.card), block: toBlock(result.block) })
  } catch (err) {
    next(err)
  }
})
