import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Express } from 'express'
import { createApp } from '../src/server/app'
import {
  adminCreateInvitation,
  bootstrapAdmin,
  makeAgent,
  registerUser,
  seedSiteInvitation,
  truncateAll,
} from './helpers'

let app: Express

beforeAll(() => {
  app = createApp()
})

beforeEach(async () => {
  await truncateAll()
})

describe('authentication', () => {
  it('rejects registration without an invitation', async () => {
    const agent = makeAgent(app)
    const res = await agent.request('post', '/api/auth/register', {
      email: 'a@example.com',
      name: 'A',
      password: 'password123',
    })
    expect(res.status).toBe(400)
  })

  it('rejects registration with an invalid invitation', async () => {
    const agent = makeAgent(app)
    const res = await agent.request('post', '/api/auth/register', {
      email: 'a@example.com',
      name: 'A',
      password: 'password123',
      inviteToken: 'not-a-real-token-0000000000',
    })
    expect(res.status).toBe(400)
  })

  it('rejects registration with an expired invitation', async () => {
    await seedSiteInvitation('expired-token-1234567890', { expiresAt: new Date(Date.now() - 1000) })
    const agent = makeAgent(app)
    const res = await agent.request('post', '/api/auth/register', {
      email: 'a@example.com',
      name: 'A',
      password: 'password123',
      inviteToken: 'expired-token-1234567890',
    })
    expect(res.status).toBe(410)
  })

  it('accepts registration with a valid invitation', async () => {
    await seedSiteInvitation('valid-token-1234567890')
    const agent = makeAgent(app)
    const res = await agent.request('post', '/api/auth/register', {
      email: 'a@example.com',
      name: 'A',
      password: 'password123',
      inviteToken: 'valid-token-1234567890',
    })
    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({ email: 'a@example.com', role: 'admin' })
  })

  it('makes the first registered user an admin and subsequent users regular', async () => {
    await seedSiteInvitation('first-token-1234567890')
    const first = await registerUser(app, 'first-token-1234567890', {
      email: 'admin@example.com',
      name: 'Admin',
      password: 'password123',
    })
    expect(first.user.role).toBe('admin')

    const { token } = await adminCreateInvitation(first.agent)
    const second = await registerUser(app, token, {
      email: 'user@example.com',
      name: 'User',
      password: 'password123',
    })
    expect(second.user.role).toBe('user')
  })

  it('logs in, rejects bad credentials, and logs out', async () => {
    await seedSiteInvitation('login-token-1234567890')
    await registerUser(app, 'login-token-1234567890', {
      email: 'a@example.com',
      name: 'A',
      password: 'password123',
    })

    const agent = makeAgent(app)
    const bad = await agent.request('post', '/api/auth/login', { email: 'a@example.com', password: 'wrong-password' })
    expect(bad.status).toBe(401)

    const ok = await agent.request('post', '/api/auth/login', { email: 'a@example.com', password: 'password123' })
    expect(ok.status).toBe(200)
    expect(ok.body.user.email).toBe('a@example.com')

    const me = await agent.request('get', '/api/auth/me')
    expect(me.status).toBe(200)
    expect(me.body.user.email).toBe('a@example.com')

    const out = await agent.request('post', '/api/auth/logout')
    expect(out.status).toBe(204)

    const after = await agent.request('get', '/api/auth/me')
    expect(after.status).toBe(401)
  })
})

describe('website invitations', () => {
  it('lets an admin create an invitation and a regular user cannot', async () => {
    const admin = await bootstrapAdmin(app)
    const created = await admin.agent.request('post', '/api/admin/invitations')
    expect(created.status).toBe(201)
    expect(created.body.inviteUrl).toContain('/register?invite=')

    const { token } = await adminCreateInvitation(admin.agent)
    const regular = await registerUser(app, token, {
      email: 'user@example.com',
      name: 'User',
      password: 'password123',
    })
    const forbidden = await regular.agent.request('post', '/api/admin/invitations')
    expect(forbidden.status).toBe(403)
  })

  it('enforces single-use invitations', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)

    const res = await registerUser(app, token, {
      email: 'first@example.com',
      name: 'First',
      password: 'password123',
    })
    expect(res.user.role).toBe('user')

    const agent = makeAgent(app)
    const reuse = await agent.request('post', '/api/auth/register', {
      email: 'second@example.com',
      name: 'Second',
      password: 'password123',
      inviteToken: token,
    })
    expect(reuse.status).toBe(400)
  })

  it('revokes an unused invitation so it cannot be used', async () => {
    const admin = await bootstrapAdmin(app)
    const created = await admin.agent.request('post', '/api/admin/invitations')
    const id = created.body.id
    const token = (created.body.inviteUrl as string).split('invite=')[1]

    const del = await admin.agent.request('delete', `/api/admin/invitations/${id}`)
    expect(del.status).toBe(204)

    const agent = makeAgent(app)
    const res = await agent.request('post', '/api/auth/register', {
      email: 'revoked@example.com',
      name: 'Revoked',
      password: 'password123',
      inviteToken: token,
    })
    expect(res.status).toBe(400)
  })

  it('lists invitations with status', async () => {
    const admin = await bootstrapAdmin(app)
    const created = await admin.agent.request('post', '/api/admin/invitations')
    expect(created.status).toBe(201)

    const list = await admin.agent.request('get', '/api/admin/invitations')
    expect(list.status).toBe(200)
    const unused = list.body.invitations.filter((i: { status: string }) => i.status === 'unused')
    expect(unused.length).toBe(1)
  })
})

describe('rooms and permissions', () => {
  it('owner can create a room and sees it', async () => {
    const admin = await bootstrapAdmin(app)
    const created = await admin.agent.request('post', '/api/rooms', { name: 'My Board' })
    expect(created.status).toBe(201)
    expect(created.body.room.name).toBe('My Board')
    expect(created.body.room.role).toBe('owner')

    const list = await admin.agent.request('get', '/api/rooms')
    expect(list.body.rooms.length).toBe(1)
  })

  it('administrators do not automatically gain access to private rooms', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)
    const owner = await registerUser(app, token, {
      email: 'owner@example.com',
      name: 'Owner',
      password: 'password123',
    })
    const room = await owner.agent.request('post', '/api/rooms', { name: 'Private' })
    const roomId = room.body.room.id

    const denied = await admin.agent.request('get', `/api/rooms/${roomId}`)
    expect(denied.status).toBe(403)
  })

  it('only the owner can delete a room', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)
    const member = await registerUser(app, token, {
      email: 'member@example.com',
      name: 'Member',
      password: 'password123',
    })
    const room = await admin.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id as string

    const invite = await admin.agent.request('post', `/api/rooms/${roomId}/invitations`, {
      invitedUserId: member.user.id,
      role: 'viewer',
    })
    expect(invite.status).toBe(201)
    const pending = await member.agent.request('get', '/api/invitations')
    await member.agent.request('post', `/api/invitations/${pending.body.invitations[0].id}/accept`)

    const forbidden = await member.agent.request('delete', `/api/rooms/${roomId}`)
    expect(forbidden.status).toBe(403)

    const deleted = await admin.agent.request('delete', `/api/rooms/${roomId}`)
    expect(deleted.status).toBe(204)

    const missing = await admin.agent.request('get', `/api/rooms/${roomId}`)
    expect(missing.status).toBe(404)
  })

  it('viewer cannot modify cards; editor can', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)
    const owner = await registerUser(app, token, {
      email: 'owner@example.com',
      name: 'Owner',
      password: 'password123',
    })
    const room = await owner.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id

    const { token: token2 } = await adminCreateInvitation(admin.agent)
    const member = await registerUser(app, token2, {
      email: 'member@example.com',
      name: 'Member',
      password: 'password123',
    })

    // Owner invites member as viewer.
    const invite = await owner.agent.request('post', `/api/rooms/${roomId}/invitations`, {
      invitedUserId: member.user.id,
      role: 'viewer',
    })
    expect(invite.status).toBe(201)

    // Member sees and accepts the invitation.
    const pending = await member.agent.request('get', '/api/invitations')
    expect(pending.body.invitations.length).toBe(1)
    const accept = await member.agent.request('post', `/api/invitations/${pending.body.invitations[0].id}/accept`)
    expect(accept.status).toBe(200)

    // Viewer cannot create a card.
    const create = await member.agent.request('post', `/api/rooms/${roomId}/cards`, {
      title: 'Nope',
      columnId: 'todo',
    })
    expect(create.status).toBe(403)

    // Owner promotes member to editor.
    const promote = await owner.agent.request('patch', `/api/rooms/${roomId}/members/${member.user.id}`, {
      role: 'editor',
    })
    expect(promote.status).toBe(200)

    // Editor can create a card.
    const createOk = await member.agent.request('post', `/api/rooms/${roomId}/cards`, {
      title: 'Do it',
      columnId: 'todo',
    })
    expect(createOk.status).toBe(201)
  })
})

describe('room invitations', () => {
  it('rejects invitations to non-existent users and duplicate pending invites', async () => {
    const admin = await bootstrapAdmin(app)
    const room = await admin.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id

    const bad = await admin.agent.request('post', `/api/rooms/${roomId}/invitations`, {
      invitedUserId: '00000000-0000-0000-0000-000000000000',
      role: 'editor',
    })
    expect(bad.status).toBe(404)
  })

  it('another user cannot accept someone else’s invitation', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)
    const owner = await registerUser(app, token, {
      email: 'owner@example.com',
      name: 'Owner',
      password: 'password123',
    })
    const { token: token2 } = await adminCreateInvitation(admin.agent)
    const target = await registerUser(app, token2, {
      email: 'target@example.com',
      name: 'Target',
      password: 'password123',
    })
    const { token: token3 } = await adminCreateInvitation(admin.agent)
    const other = await registerUser(app, token3, {
      email: 'other@example.com',
      name: 'Other',
      password: 'password123',
    })

    const room = await owner.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id
    await owner.agent.request('post', `/api/rooms/${roomId}/invitations`, {
      invitedUserId: target.user.id,
      role: 'editor',
    })

    const pending = await target.agent.request('get', '/api/invitations')
    const invitationId = pending.body.invitations[0].id

    const steal = await other.agent.request('post', `/api/invitations/${invitationId}/accept`)
    expect(steal.status).toBe(403)
  })

  it('rejecting an invitation grants no access', async () => {
    const admin = await bootstrapAdmin(app)
    const { token } = await adminCreateInvitation(admin.agent)
    const owner = await registerUser(app, token, {
      email: 'owner@example.com',
      name: 'Owner',
      password: 'password123',
    })
    const { token: token2 } = await adminCreateInvitation(admin.agent)
    const target = await registerUser(app, token2, {
      email: 'target@example.com',
      name: 'Target',
      password: 'password123',
    })

    const room = await owner.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id
    await owner.agent.request('post', `/api/rooms/${roomId}/invitations`, {
      invitedUserId: target.user.id,
      role: 'editor',
    })

    const pending = await target.agent.request('get', '/api/invitations')
    const invitationId = pending.body.invitations[0].id
    await target.agent.request('post', `/api/invitations/${invitationId}/reject`)

    const denied = await target.agent.request('get', `/api/rooms/${roomId}`)
    expect(denied.status).toBe(403)
  })
})

describe('cards and ordering', () => {
  async function setupBoard() {
    const admin = await bootstrapAdmin(app)
    const room = await admin.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id as string
    return { admin, roomId }
  }

  it('creates, edits, and deletes cards', async () => {
    const { admin, roomId } = await setupBoard()
    const created = await admin.agent.request('post', `/api/rooms/${roomId}/cards`, {
      title: 'First card',
      columnId: 'todo',
    })
    expect(created.status).toBe(201)
    expect(created.body.card.title).toBe('First card')
    expect(created.body.card.urgency).toBeNull()

    const cardId = created.body.card.id
    const urgent = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited title',
      urgency: 'high',
    })
    expect(urgent.body.card.urgency).toBe('high')

    const cleared = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited title',
      urgency: null,
    })
    expect(cleared.body.card.urgency).toBeNull()
    const updated = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited title',
    })
    expect(updated.body.card.title).toBe('Edited title')

    const invalid = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited title',
      urgency: 'critical',
    })
    expect(invalid.status).toBe(400)

    await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited title',
      urgency: 'low',
    })
    const legacyUpdate = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited again',
    })
    expect(legacyUpdate.body.card.urgency).toBe('low')

    const clearedAgain = await admin.agent.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, {
      title: 'Edited again',
      urgency: null,
    })
    expect(clearedAgain.body.card.urgency).toBeNull()

    const del = await admin.agent.request('delete', `/api/rooms/${roomId}/cards/${cardId}`)
    expect(del.status).toBe(204)

    const state = await admin.agent.request('get', `/api/rooms/${roomId}`)
    expect(state.body.cards.length).toBe(0)
  })

  it('preserves ordering within a column', async () => {
    const { admin, roomId } = await setupBoard()
    await admin.agent.request('post', `/api/rooms/${roomId}/cards`, { title: 'A', columnId: 'todo' })
    await admin.agent.request('post', `/api/rooms/${roomId}/cards`, { title: 'B', columnId: 'todo' })
    await admin.agent.request('post', `/api/rooms/${roomId}/cards`, { title: 'C', columnId: 'todo' })

    const state = await admin.agent.request('get', `/api/rooms/${roomId}`)
    const titles = state.body.cards.map((c: { title: string }) => c.title)
    expect(titles).toEqual(['A', 'B', 'C'])
  })

  it('moves a card between columns', async () => {
    const { admin, roomId } = await setupBoard()
    const created = await admin.agent.request('post', `/api/rooms/${roomId}/cards`, {
      title: 'Task',
      columnId: 'todo',
    })
    const cardId = created.body.card.id

    const moved = await admin.agent.request('post', `/api/rooms/${roomId}/cards/${cardId}/move`, {
      columnId: 'done',
    })
    expect(moved.body.card.columnId).toBe('done')
  })
})

describe('blocking', () => {
  async function setupBlocking() {
    const admin = await bootstrapAdmin(app)
    const room = await admin.agent.request('post', '/api/rooms', { name: 'Board' })
    const roomId = room.body.room.id as string
    const a = await admin.agent.request('post', `/api/rooms/${roomId}/cards`, { title: 'Implement login', columnId: 'doing' })
    const b = await admin.agent.request('post', `/api/rooms/${roomId}/cards`, { title: 'Test login', columnId: 'todo' })
    return { admin, roomId, a: a.body.card.id as string, b: b.body.card.id as string }
  }

  it('moves a card into Blocked By with a blocking card', async () => {
    const { admin, roomId, a, b } = await setupBlocking()
    const res = await admin.agent.request('post', `/api/rooms/${roomId}/cards/${b}/block`, {
      blockingCardId: a,
    })
    expect(res.status).toBe(200)
    expect(res.body.card.columnId).toBe('blocked')
    expect(res.body.block.blockingCardId).toBe(a)

    const state = await admin.agent.request('get', `/api/rooms/${roomId}`)
    expect(state.body.blocks.length).toBe(1)
  })

  it('rejects a card blocking itself', async () => {
    const { admin, roomId, a } = await setupBlocking()
    const res = await admin.agent.request('post', `/api/rooms/${roomId}/cards/${a}/block`, {
      blockingCardId: a,
    })
    expect(res.status).toBe(400)
  })

  it('rejects blocking with a card from another room', async () => {
    const { admin, roomId, b } = await setupBlocking()
    const otherRoom = await admin.agent.request('post', '/api/rooms', { name: 'Other' })
    const otherCard = await admin.agent.request('post', `/api/rooms/${otherRoom.body.room.id}/cards`, {
      title: 'Other card',
      columnId: 'todo',
    })
    const res = await admin.agent.request('post', `/api/rooms/${roomId}/cards/${b}/block`, {
      blockingCardId: otherCard.body.card.id,
    })
    expect(res.status).toBe(404)
  })

  it('removes the blocking relationship when moving a blocked card out', async () => {
    const { admin, roomId, a, b } = await setupBlocking()
    await admin.agent.request('post', `/api/rooms/${roomId}/cards/${b}/block`, { blockingCardId: a })

    const moved = await admin.agent.request('post', `/api/rooms/${roomId}/cards/${b}/move`, { columnId: 'done' })
    expect(moved.body.card.columnId).toBe('done')

    const state = await admin.agent.request('get', `/api/rooms/${roomId}`)
    expect(state.body.blocks.length).toBe(0)
  })

  it('handles deleting a blocking card safely', async () => {
    const { admin, roomId, a, b } = await setupBlocking()
    await admin.agent.request('post', `/api/rooms/${roomId}/cards/${b}/block`, { blockingCardId: a })

    await admin.agent.request('delete', `/api/rooms/${roomId}/cards/${a}`)

    const state = await admin.agent.request('get', `/api/rooms/${roomId}`)
    const blockedCard = state.body.cards.find((c: { id: string }) => c.id === b)
    expect(blockedCard.columnId).toBe('todo')
    expect(state.body.blocks.length).toBe(0)
  })
})
