import { asc, eq, inArray } from 'drizzle-orm'
import { db } from '../db/index'
import { cardBlocks, cards, roomMembers, rooms, users } from '../db/schema/index'
import { COLUMNS, type Card, type CardBlock, type RoomMemberView, type RoomState } from '../../shared/types/index'
import { HttpError } from '../middleware/error'
import { getMemberRole } from './access'

export interface RoomListItem {
  id: string
  name: string
  ownerId: string
  role: string
  createdAt: Date
  updatedAt: Date
}

export async function listRoomsForUser(userId: string): Promise<RoomListItem[]> {
  const rows = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      ownerId: rooms.ownerId,
      role: roomMembers.role,
      createdAt: rooms.createdAt,
      updatedAt: rooms.updatedAt,
    })
    .from(roomMembers)
    .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
    .where(eq(roomMembers.userId, userId))
    .orderBy(asc(rooms.createdAt))
  return rows
}

export async function createRoom(
  userId: string,
  name: string,
): Promise<{ id: string; name: string; ownerId: string; role: string; createdAt: Date }> {
  return db.transaction(async (tx) => {
    const roomRows = await tx.insert(rooms).values({ name, ownerId: userId }).returning()
    const room = roomRows[0]
    await tx.insert(roomMembers).values({ roomId: room.id, userId, role: 'owner' })
    return { id: room.id, name: room.name, ownerId: room.ownerId, role: 'owner', createdAt: room.createdAt }
  })
}

export async function renameRoom(roomId: string, name: string): Promise<void> {
  await db.update(rooms).set({ name, updatedAt: new Date() }).where(eq(rooms.id, roomId))
}

export async function deleteRoom(roomId: string): Promise<void> {
  await db.delete(rooms).where(eq(rooms.id, roomId))
}

export async function getRoomState(roomId: string, userId: string): Promise<RoomState> {
  const room = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1)
  if (!room[0]) {
    throw new HttpError(404, 'Room not found.')
  }
  const role = await getMemberRole(roomId, userId)
  if (!role) {
    throw new HttpError(403, 'You do not have access to this room.')
  }

  const [cardRows, memberRows] = await Promise.all([
    db
      .select()
      .from(cards)
      .where(eq(cards.roomId, roomId))
      .orderBy(asc(cards.position), asc(cards.createdAt)),
    db
      .select({
        roomId: roomMembers.roomId,
        userId: roomMembers.userId,
        role: roomMembers.role,
        createdAt: roomMembers.createdAt,
        name: users.name,
        email: users.email,
      })
      .from(roomMembers)
      .innerJoin(users, eq(roomMembers.userId, users.id))
      .where(eq(roomMembers.roomId, roomId))
      .orderBy(asc(roomMembers.createdAt)),
  ])

  const cardIds = cardRows.map((c) => c.id)
  let blockRows: typeof cardBlocks.$inferSelect[] = []
  if (cardIds.length > 0) {
    blockRows = await db
      .select()
      .from(cardBlocks)
      .where(inArray(cardBlocks.blockedCardId, cardIds))
  }

  return {
    room: {
      id: room[0].id,
      name: room[0].name,
      ownerId: room[0].ownerId,
      createdAt: room[0].createdAt.toISOString(),
      updatedAt: room[0].updatedAt.toISOString(),
    },
    role,
    columns: COLUMNS,
    cards: cardRows.map(
      (c): Card => ({
        id: c.id,
        roomId: c.roomId,
        columnId: c.columnId as Card['columnId'],
        title: c.title,
        notes: c.notes ?? null,
        urgency: c.urgency as Card['urgency'],
        position: c.position,
        createdBy: c.createdBy,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      }),
    ),
    blocks: blockRows.map(
      (b): CardBlock => ({
        id: b.id,
        blockedCardId: b.blockedCardId,
        blockingCardId: b.blockingCardId ?? null,
        reason: b.reason ?? null,
        createdAt: b.createdAt.toISOString(),
      }),
    ),
    members: memberRows.map(
      (m): RoomMemberView => ({
        roomId: m.roomId,
        userId: m.userId,
        role: m.role as RoomMemberView['role'],
        createdAt: m.createdAt.toISOString(),
        name: m.name,
        email: m.email,
      }),
    ),
  }
}
