import type { Express } from 'express'
import request, { type Response } from 'supertest'
import { pool } from '../src/server/db/index'
import { hashToken } from '../src/server/auth/tokens'

export async function truncateAll(): Promise<void> {
  await pool.query(
    'TRUNCATE card_blocks, cards, room_invitations, room_members, rooms, site_invitations, sessions, users CASCADE',
  )
}

export async function seedSiteInvitation(token: string, opts?: { expiresAt?: Date }): Promise<void> {
  const expiresAt = opts?.expiresAt ?? new Date(Date.now() + 7 * 86_400_000)
  await pool.query(
    'INSERT INTO site_invitations (token_hash, created_by, expires_at) VALUES ($1, NULL, $2)',
    [hashToken(token), expiresAt],
  )
}

export interface Agent {
  request: (method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: Record<string, unknown>) => Promise<Response>
  cookie: () => string
}

export function makeAgent(app: Express): Agent {
  let cookie = ''
  return {
    cookie: () => cookie,
    async request(method, path, body) {
      const req = request(app)[method](path)
      if (cookie) req.set('Cookie', cookie)
      if (body !== undefined) req.send(body)
      const res = await req
      const setCookie = res.headers['set-cookie']
      if (setCookie && setCookie.length > 0) {
        cookie = (setCookie[0] as string).split(';')[0]
      }
      return res
    },
  }
}

export interface RegisteredUser {
  agent: Agent
  user: { id: string; email: string; name: string; role: string }
}

export async function registerUser(
  app: Express,
  inviteToken: string,
  user: { email: string; name: string; password: string },
): Promise<RegisteredUser> {
  const agent = makeAgent(app)
  const res = await agent.request('post', '/api/auth/register', {
    email: user.email,
    name: user.name,
    password: user.password,
    inviteToken,
  })
  if (res.status !== 201) {
    throw new Error(`register failed (${res.status}): ${JSON.stringify(res.body)}`)
  }
  return { agent, user: res.body.user }
}

export async function bootstrapAdmin(app: Express): Promise<RegisteredUser & { inviteToken: string }> {
  const inviteToken = 'admin-invite-token-1234567890'
  await seedSiteInvitation(inviteToken)
  const registered = await registerUser(app, inviteToken, {
    email: 'admin@example.com',
    name: 'Admin',
    password: 'password123',
  })
  return { ...registered, inviteToken }
}

export async function adminCreateInvitation(admin: Agent): Promise<{ token: string; url: string }> {
  const res = await admin.request('post', '/api/admin/invitations')
  if (res.status !== 201) {
    throw new Error(`create invitation failed (${res.status}): ${JSON.stringify(res.body)}`)
  }
  const url = res.body.inviteUrl as string
  const token = url.split('invite=')[1]
  return { token, url }
}
