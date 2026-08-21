import http from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket, type RawData } from 'ws'
import { createApp } from '../src/server/app'
import { ws } from '../src/server/services/ws'
import { bootstrapAdmin, truncateAll, type Agent } from './helpers'
import type { WireEvent } from '../src/shared/events/index'

let server: http.Server
let port: number
let admin: Agent
let roomId: string

function connect(cookie: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { Cookie: cookie } })
    socket.once('open', () => resolve(socket))
    socket.once('error', reject)
  })
}

function waitForEvent(socket: WebSocket, type: string, timeoutMs = 5000): Promise<WireEvent> {
  return new Promise((resolve, reject) => {
    const onMessage = (data: RawData) => {
      const event = JSON.parse(data.toString()) as WireEvent
      if (event.type === type) {
        socket.off('message', onMessage)
        resolve(event)
      }
    }
    socket.on('message', onMessage)
    setTimeout(() => {
      socket.off('message', onMessage)
      reject(new Error(`timed out waiting for ${type}`))
    }, timeoutMs)
  })
}

async function joinRoom(socket: WebSocket, id: string): Promise<void> {
  const ack = waitForEvent(socket, 'room-joined')
  socket.send(JSON.stringify({ type: 'join-room', roomId: id }))
  await ack
}

beforeAll(async () => {
  const app = createApp()
  server = http.createServer(app)
  ws.init(server)
  await new Promise<void>((resolve) => server.listen(0, () => resolve()))
  port = (server.address() as { port: number }).port
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

beforeEach(async () => {
  await truncateAll()
  const boot = await bootstrapAdmin(createApp())
  admin = boot.agent
  const room = await admin.request('post', '/api/rooms', { name: 'Board' })
  roomId = room.body.room.id as string
})

describe('realtime collaboration', () => {
  it('propagates card creation to multiple connected clients', async () => {
    const clientA = await connect(admin.cookie())
    const clientB = await connect(admin.cookie())
    await joinRoom(clientA, roomId)
    await joinRoom(clientB, roomId)

    const eventA = waitForEvent(clientA, 'card:created')
    const eventB = waitForEvent(clientB, 'card:created')

    const res = await admin.request('post', `/api/rooms/${roomId}/cards`, { title: 'Realtime card', columnId: 'todo' })
    expect(res.status).toBe(201)

    const [a, b] = await Promise.all([eventA, eventB])
    expect(a.type).toBe('card:created')
    expect(b.type).toBe('card:created')

    clientA.close()
    clientB.close()
  })

  it('propagates card edits and moves', async () => {
    const client = await connect(admin.cookie())
    await joinRoom(client, roomId)

    const created = await admin.request('post', `/api/rooms/${roomId}/cards`, { title: 'Task', columnId: 'todo' })
    const cardId = created.body.card.id as string

    const updatedEvt = waitForEvent(client, 'card:updated')
    await admin.request('patch', `/api/rooms/${roomId}/cards/${cardId}`, { title: 'Renamed' })
    expect((await updatedEvt).type).toBe('card:updated')

    const movedEvt = waitForEvent(client, 'card:moved')
    await admin.request('post', `/api/rooms/${roomId}/cards/${cardId}/move`, { columnId: 'done' })
    expect((await movedEvt).type).toBe('card:moved')

    client.close()
  })

  it('does not broadcast a failed mutation', async () => {
    const client = await connect(admin.cookie())
    await joinRoom(client, roomId)

    let received = false
    const onMessage = (data: RawData) => {
      const event = JSON.parse(data.toString()) as WireEvent
      if (event.type === 'card:created') received = true
    }
    client.on('message', onMessage)

    const res = await admin.request('post', `/api/rooms/${roomId}/cards`, { title: 'Bad', columnId: 'nope' })
    expect(res.status).toBe(400)

    await new Promise((r) => setTimeout(r, 300))
    expect(received).toBe(false)

    client.off('message', onMessage)
    client.close()
  })

  it('reconnecting client can rejoin and receive new events', async () => {
    let client = await connect(admin.cookie())
    await joinRoom(client, roomId)
    client.close()

    client = await connect(admin.cookie())
    await joinRoom(client, roomId)

    const event = waitForEvent(client, 'card:created')
    const res = await admin.request('post', `/api/rooms/${roomId}/cards`, { title: 'After reconnect', columnId: 'todo' })
    expect(res.status).toBe(201)
    await event

    client.close()
  })
})
