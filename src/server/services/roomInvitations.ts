import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '../db/index'
import { roomInvitations, roomMembers, rooms, users } from '../db/schema/index'
import type { MemberRole } from '../../shared/types/index'
import { config } from '../config'
import { HttpError } from '../middleware/error'

export interface InvitationView {
  id: string
  roomId: string
  roomName: string
  invitedBy: string
  invitedByName: string
  invitedUserId: string
  role: MemberRole
  status: string
  expiresAt: string
  createdAt: string
}

export async function createRoomInvitation(
  roomId: string,
  invitedBy: string,
  invitedUserId: string,
  role: MemberRole,
): Promise<{ id: string; invitedUserId: string; role: MemberRole; expiresAt: Date }> {
  const invitedUser = await db.select({ id: users.id }).from(users).where(eq(users.id, invitedUserId)).limit(1)
  if (!invitedUser[0]) {
    throw new HttpError(404, 'The invited user does not exist.')
  }
  const existingMembership = await db
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, invitedUserId)))
    .limit(1)
  if (existingMembership[0]) {
    throw new HttpError(400, 'That user is already a member of this room.')
  }
  const existingInvite = await db
    .select({ id: roomInvitations.id })
    .from(roomInvitations)
    .where(
      and(
        eq(roomInvitations.roomId, roomId),
        eq(roomInvitations.invitedUserId, invitedUserId),
        eq(roomInvitations.status, 'pending'),
      ),
    )
    .limit(1)
  if (existingInvite[0]) {
    throw new HttpError(400, 'A pending invitation already exists for that user.')
  }

  const expiresAt = new Date(Date.now() + config.roomInviteTtlMs)
  const rows = await db
    .insert(roomInvitations)
    .values({ roomId, invitedBy, invitedUserId, role, status: 'pending', expiresAt })
    .returning()
  const row = rows[0]
  return { id: row.id, invitedUserId: row.invitedUserId, role: row.role as MemberRole, expiresAt: row.expiresAt }
}

export async function listIncomingInvitations(userId: string): Promise<InvitationView[]> {
  const rows = await db
    .select({
      id: roomInvitations.id,
      roomId: roomInvitations.roomId,
      roomName: rooms.name,
      invitedBy: roomInvitations.invitedBy,
      invitedByName: users.name,
      invitedUserId: roomInvitations.invitedUserId,
      role: roomInvitations.role,
      status: roomInvitations.status,
      expiresAt: roomInvitations.expiresAt,
      createdAt: roomInvitations.createdAt,
    })
    .from(roomInvitations)
    .innerJoin(rooms, eq(roomInvitations.roomId, rooms.id))
    .innerJoin(users, eq(roomInvitations.invitedBy, users.id))
    .where(and(eq(roomInvitations.invitedUserId, userId), eq(roomInvitations.status, 'pending')))
    .orderBy(asc(roomInvitations.createdAt))

  const now = new Date()
  const staleIds = rows.filter((r) => r.expiresAt <= now).map((r) => r.id)
  if (staleIds.length > 0) {
    await db.update(roomInvitations).set({ status: 'expired' }).where(inArray(roomInvitations.id, staleIds))
  }

  return rows
    .filter((r) => r.expiresAt > now)
    .map(
      (r): InvitationView => ({
        id: r.id,
        roomId: r.roomId,
        roomName: r.roomName,
        invitedBy: r.invitedBy,
        invitedByName: r.invitedByName,
        invitedUserId: r.invitedUserId,
        role: r.role as MemberRole,
        status: r.status,
        expiresAt: r.expiresAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
      }),
    )
}

export interface AcceptResult {
  roomId: string
  invitedUserId: string
  role: MemberRole
}

export async function acceptRoomInvitation(invitationId: string, userId: string): Promise<AcceptResult> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(roomInvitations)
      .where(eq(roomInvitations.id, invitationId))
      .limit(1)
    const invitation = rows[0]
    if (!invitation) {
      throw new HttpError(404, 'Invitation not found.')
    }
    if (invitation.invitedUserId !== userId) {
      throw new HttpError(403, 'You cannot accept someone else’s invitation.')
    }
    if (invitation.status !== 'pending') {
      throw new HttpError(400, 'This invitation is no longer pending.')
    }
    if (invitation.expiresAt <= new Date()) {
      await tx.update(roomInvitations).set({ status: 'expired' }).where(eq(roomInvitations.id, invitationId))
      throw new HttpError(410, 'This invitation has expired.')
    }

    await tx.update(roomInvitations).set({ status: 'accepted' }).where(eq(roomInvitations.id, invitationId))
    await tx
      .insert(roomMembers)
      .values({ roomId: invitation.roomId, userId, role: invitation.role })
      .onConflictDoNothing()
    return {
      roomId: invitation.roomId,
      invitedUserId: userId,
      role: invitation.role as MemberRole,
    }
  })
}

export async function rejectRoomInvitation(invitationId: string, userId: string): Promise<{ roomId: string; invitedUserId: string }> {
  const rows = await db
    .select()
    .from(roomInvitations)
    .where(eq(roomInvitations.id, invitationId))
    .limit(1)
  const invitation = rows[0]
  if (!invitation) {
    throw new HttpError(404, 'Invitation not found.')
  }
  if (invitation.invitedUserId !== userId) {
    throw new HttpError(403, 'You cannot reject someone else’s invitation.')
  }
  if (invitation.status !== 'pending') {
    throw new HttpError(400, 'This invitation is no longer pending.')
  }
  await db.update(roomInvitations).set({ status: 'rejected' }).where(eq(roomInvitations.id, invitationId))
  return { roomId: invitation.roomId, invitedUserId: userId }
}
