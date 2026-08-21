import type { NextFunction, Request, Response } from 'express'
import { getSessionUser, type AuthUser } from '../auth/sessions'
import { config } from '../config'
import { readCookie } from './cookies'

export interface AuthedRequest extends Request {
  authUser?: AuthUser
}

export function currentUser(req: Request): AuthUser {
  const user = (req as AuthedRequest).authUser
  if (!user) throw new Error('No authenticated user on request.')
  return user
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sessionId = readCookie(req, config.sessionCookieName)
    if (!sessionId) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }
    const user = await getSessionUser(sessionId)
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }
    ;(req as AuthedRequest).authUser = user
    next()
  } catch (err) {
    next(err)
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sessionId = readCookie(req, config.sessionCookieName)
    if (!sessionId) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }
    const user = await getSessionUser(sessionId)
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' })
      return
    }
    ;(req as AuthedRequest).authUser = user
    next()
  } catch (err) {
    next(err)
  }
}
