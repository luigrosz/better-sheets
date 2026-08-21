import { and, eq, gt } from 'drizzle-orm'
import { db } from '../db/index'
import { sessions, users } from '../db/schema/index'
import type { PublicUser } from '../../shared/types/index'
import { config } from '../config'
import { generateSessionId } from './tokens'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: string
  createdAt: Date
}

export function toPublicUser(user: AuthUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as PublicUser['role'],
    createdAt: user.createdAt.toISOString(),
  }
}

export async function createSession(userId: string): Promise<string> {
  const id = generateSessionId()
  const expiresAt = new Date(Date.now() + config.sessionTtlMs)
  await db.insert(sessions).values({ id, userId, expiresAt })
  return id
}

export async function getSessionUser(sessionId: string): Promise<AuthUser | null> {
  const now = new Date()
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .limit(1)
  return rows[0] ?? null
}

export async function destroySession(sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId))
}
