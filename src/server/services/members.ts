import { and, asc, eq } from 'drizzle-orm'
import { db } from '../db/index'
import { roomMembers, users } from '../db/schema/index'
import type { MemberRole, RoomMemberView } from '../../shared/types/index'
import { HttpError } from '../middleware/error'

export async function listMembers(roomId: string): Promise<RoomMemberView[]> {
  const rows = await db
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
    .orderBy(asc(roomMembers.createdAt))
  return rows.map(
    (m): RoomMemberView => ({
      roomId: m.roomId,
      userId: m.userId,
      role: m.role as MemberRole,
      createdAt: m.createdAt.toISOString(),
      name: m.name,
      email: m.email,
    }),
  )
}

export async function getMember(roomId: string, userId: string): Promise<RoomMemberView | null> {
  const rows = await db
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
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)
  const m = rows[0]
  if (!m) return null
  return {
    roomId: m.roomId,
    userId: m.userId,
    role: m.role as MemberRole,
    createdAt: m.createdAt.toISOString(),
    name: m.name,
    email: m.email,
  }
}

export async function changeMemberRole(roomId: string, targetUserId: string, role: MemberRole): Promise<RoomMemberView> {
  const member = await getMember(roomId, targetUserId)
  if (!member) {
    throw new HttpError(404, 'Member not found in this room.')
  }
  if (member.role === 'owner') {
    throw new HttpError(400, "The room owner's role cannot be changed.")
  }
  await db
    .update(roomMembers)
    .set({ role })
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetUserId)))
  return { ...member, role }
}

export async function removeMember(roomId: string, targetUserId: string): Promise<void> {
  const member = await getMember(roomId, targetUserId)
  if (!member) {
    throw new HttpError(404, 'Member not found in this room.')
  }
  if (member.role === 'owner') {
    throw new HttpError(400, 'The room owner cannot be removed.')
  }
  await db
    .delete(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, targetUserId)))
}
