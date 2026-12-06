import { and, asc, eq } from 'drizzle-orm'
import { db } from '../db/index'
import { cardBlocks, cards } from '../db/schema/index'
import type { CardBlock } from '../db/schema/index'
import type { ColumnType, Urgency } from '../../shared/types/index'
import { HttpError } from '../middleware/error'

type DB = Parameters<Parameters<typeof db.transaction>[0]>[0]
type AnyDb = typeof db | DB

const REBALANCE_GAP = 1e-9
const REBALANCE_STEP = 1024

interface MovedCard {
  id: string
  columnId: string
  title: string
  notes: string | null
  urgency: Urgency | null
  position: number
  createdBy: string
  roomId: string
  createdAt: Date
  updatedAt: Date
}

function midpoint(prev: number | null, next: number | null): number {
  if (prev === null && next === null) return 1
  if (prev === null) return next! - 1
  if (next === null) return prev + 1
  return (prev + next) / 2
}

async function orderedPositions(
  d: AnyDb,
  roomId: string,
  columnId: string,
): Promise<{ id: string; position: number }[]> {
  return d
    .select({ id: cards.id, position: cards.position })
    .from(cards)
    .where(and(eq(cards.roomId, roomId), eq(cards.columnId, columnId)))
    .orderBy(asc(cards.position), asc(cards.createdAt))
}

async function rebalance(d: AnyDb, roomId: string, columnId: string, excludeCardId: string): Promise<void> {
  const ordered = await orderedPositions(d, roomId, columnId)
  const targets = ordered.filter((c) => c.id !== excludeCardId)
  for (let i = 0; i < targets.length; i++) {
    await d
      .update(cards)
      .set({ position: (i + 1) * REBALANCE_STEP, updatedAt: new Date() })
      .where(eq(cards.id, targets[i].id))
  }
}

async function computeInsertPosition(
  d: AnyDb,
  roomId: string,
  columnId: string,
  excludeCardId: string,
  beforeCardId: string | null,
): Promise<number> {
  const ordered = (await orderedPositions(d, roomId, columnId)).filter((c) => c.id !== excludeCardId)
  if (beforeCardId === null) {
    const last = ordered[ordered.length - 1]
    return last ? last.position + 1 : 1
  }
  const idx = ordered.findIndex((c) => c.id === beforeCardId)
  if (idx === -1) {
    const last = ordered[ordered.length - 1]
    return last ? last.position + 1 : 1
  }
  const prev = idx > 0 ? ordered[idx - 1].position : null
  const next = ordered[idx].position
  if (prev !== null && next - prev < REBALANCE_GAP) {
    await rebalance(d, roomId, columnId, excludeCardId)
    return computeInsertPosition(d, roomId, columnId, excludeCardId, beforeCardId)
  }
  return midpoint(prev, next)
}

export interface CreateCardResult {
  card: MovedCard
}

export async function createCard(
  roomId: string,
  userId: string,
  input: { title: string; columnId: ColumnType; urgency: Urgency | null; notes?: string | null },
): Promise<CreateCardResult> {
  return db.transaction(async (tx) => {
    if (input.columnId === 'blocked') {
      throw new HttpError(400, 'Cards cannot be created directly in "Blocked By"; use the block action.')
    }
    const position = await computeInsertPosition(tx, roomId, input.columnId, '', null)
    const rows = await tx
      .insert(cards)
      .values({
        roomId,
        columnId: input.columnId,
        title: input.title,
        notes: input.notes ?? null,
        urgency: input.urgency,
        position,
        createdBy: userId,
      })
      .returning()
    return { card: rows[0] as MovedCard }
  })
}

export interface UpdateCardResult {
  card: MovedCard
}

export async function updateCardTitle(
  roomId: string,
  cardId: string,
  input: { title: string; urgency?: Urgency | null; notes?: string | null },
): Promise<UpdateCardResult> {
  const existing = await db
    .select()
    .from(cards)
    .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
    .limit(1)
  if (!existing[0]) {
    throw new HttpError(404, 'Card not found.')
  }
  const rows = await db
    .update(cards)
    .set({
      title: input.title,
      ...(input.urgency !== undefined ? { urgency: input.urgency } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
    .returning()
  return { card: rows[0] as MovedCard }
}

export interface MoveCardResult {
  card: MovedCard
  blockRemoved: boolean
}

export async function moveCard(
  roomId: string,
  cardId: string,
  input: { columnId: ColumnType; beforeCardId: string | null },
): Promise<MoveCardResult> {
  return db.transaction(async (tx) => {
    if (input.columnId === 'blocked') {
      throw new HttpError(400, 'Use the block action to move a card into "Blocked By".')
    }
    const existing = await tx
      .select()
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
      .limit(1)
    if (!existing[0]) {
      throw new HttpError(404, 'Card not found.')
    }
    const card = existing[0]

    let blockRemoved = false
    if (card.columnId === 'blocked') {
      await tx.delete(cardBlocks).where(eq(cardBlocks.blockedCardId, cardId))
      blockRemoved = true
    }

    const position = await computeInsertPosition(tx, roomId, input.columnId, cardId, input.beforeCardId)
    const rows = await tx
      .update(cards)
      .set({ columnId: input.columnId, position, updatedAt: new Date() })
      .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
      .returning()
    return { card: rows[0] as MovedCard, blockRemoved }
  })
}

export interface BlockCardResult {
  card: MovedCard
  block: CardBlock
}

export async function blockCard(
  roomId: string,
  cardId: string,
  input: { blockingCardId: string | null; reason: string | null },
): Promise<BlockCardResult> {
  return db.transaction(async (tx) => {
    if (!input.blockingCardId && !input.reason) {
      throw new HttpError(400, 'Provide a block reason or a blocking card.')
    }

    const blocked = await tx
      .select()
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
      .limit(1)
    if (!blocked[0]) {
      throw new HttpError(404, 'Blocked card not found.')
    }

    if (input.blockingCardId) {
      const blocking = await tx
        .select()
        .from(cards)
        .where(and(eq(cards.id, input.blockingCardId), eq(cards.roomId, roomId)))
        .limit(1)
      if (!blocking[0]) {
        throw new HttpError(404, 'Blocking card not found.')
      }
      if (cardId === input.blockingCardId) {
        throw new HttpError(400, 'A card cannot block itself.')
      }
    }

    const position = await computeInsertPosition(tx, roomId, 'blocked', cardId, null)

    // A blocked card has exactly one active block entry: replace any existing block.
    await tx.delete(cardBlocks).where(eq(cardBlocks.blockedCardId, cardId))
    const blockRows = await tx
      .insert(cardBlocks)
      .values({
        blockedCardId: cardId,
        blockingCardId: input.blockingCardId,
        reason: input.reason,
      })
      .returning()

    const rows = await tx
      .update(cards)
      .set({ columnId: 'blocked', position, updatedAt: new Date() })
      .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
      .returning()

    return { card: rows[0] as MovedCard, block: blockRows[0] }
  })
}

export interface DeleteCardResult {
  cardId: string
  /** Cards that were blocked by the deleted card and moved out of "Blocked By". */
  releasedCards: MovedCard[]
}

export async function deleteCard(roomId: string, cardId: string): Promise<DeleteCardResult> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))
      .limit(1)
    if (!existing[0]) {
      throw new HttpError(404, 'Card not found.')
    }

    const blockedByThis = await tx
      .select({ blockedCardId: cardBlocks.blockedCardId })
      .from(cardBlocks)
      .where(eq(cardBlocks.blockingCardId, cardId))

    // Deleting the card cascades its block relationships in both directions.
    await tx.delete(cards).where(and(eq(cards.id, cardId), eq(cards.roomId, roomId)))

    const releasedCards: MovedCard[] = []
    for (const row of blockedByThis) {
      const blockedId = row.blockedCardId
      const stillBlocked = await tx
        .select({ id: cardBlocks.id })
        .from(cardBlocks)
        .where(eq(cardBlocks.blockedCardId, blockedId))
        .limit(1)
      if (stillBlocked.length > 0) continue
      const pos = await computeInsertPosition(tx, roomId, 'todo', blockedId, null)
      const updated = await tx
        .update(cards)
        .set({ columnId: 'todo', position: pos, updatedAt: new Date() })
        .where(and(eq(cards.id, blockedId), eq(cards.roomId, roomId), eq(cards.columnId, 'blocked')))
        .returning()
      if (updated[0]) releasedCards.push(updated[0] as MovedCard)
    }

    return { cardId, releasedCards }
  })
}
