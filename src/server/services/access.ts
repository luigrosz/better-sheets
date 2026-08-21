import { and, eq } from 'drizzle-orm'
import { db } from '../db/index'
import { roomMembers, rooms } from '../db/schema/index'
import type { MemberRole } from '../../shared/types/index'
import { HttpError } from '../middleware/error'

export async function getMemberRole(roomId: string, userId: string): Promise<MemberRole | null> {
  const rows = await db
    .select({ role: roomMembers.role })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)
  return (rows[0]?.role as MemberRole | undefined) ?? null
}

export async function requireMember(roomId: string, userId: string): Promise<MemberRole> {
  const role = await getMemberRole(roomId, userId)
  if (!role) {
    throw new HttpError(403, 'You do not have access to this room.')
  }
  return role
}

/** Owner or editor can modify the board. */
export async function requireEditor(roomId: string, userId: string): Promise<MemberRole> {
  const role = await requireMember(roomId, userId)
  if (role === 'viewer') {
    throw new HttpError(403, 'Viewers cannot modify this board.')
  }
  return role
}

export async function requireOwner(roomId: string, userId: string): Promise<void> {
  const role = await requireMember(roomId, userId)
  if (role !== 'owner') {
    throw new HttpError(403, 'Only the room owner can perform this action.')
  }
}

export async function getRoomOrThrow(roomId: string): Promise<typeof rooms.$inferSelect> {
  const rows = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1)
  const room = rows[0]
  if (!room) {
    throw new HttpError(404, 'Room not found.')
  }
  return room
}
