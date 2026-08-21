import type { IncomingMessage, Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { getSessionUser, type AuthUser } from '../auth/sessions'
import { config } from '../config'
import { parseCookies } from '../middleware/cookies'
import type { ClientMessage, WireEvent } from '../../shared/events/index'
import { getMemberRole } from './access'

interface AuthedSocket extends WebSocket {
  user?: AuthUser
  rooms?: Set<string>
}

/**
 * WebSocket hub. Each Kanban room maps to a set of connected sockets. The hub
 * only distributes committed changes — broadcasting is always performed by
 * route handlers after their database transaction has committed.
 */
class WsManager {
  private wss: WebSocketServer | null = null
  private rooms = new Map<string, Set<WebSocket>>()
  private users = new Map<string, Set<WebSocket>>()
  private admins = new Set<WebSocket>()

  init(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' })
    this.wss.on('connection', (socket, req) => {
      this.onConnection(socket as AuthedSocket, req)
    })
  }

  /**
   * Attaches the message listener synchronously so no early client message is
   * lost, then authenticates asynchronously. Messages received before auth
   * completes are buffered and replayed.
   */
  private onConnection(socket: AuthedSocket, req: IncomingMessage): void {
    socket.rooms = new Set()
    const pending: string[] = []
    let authed = false

    socket.on('message', (data) => {
      const raw = data.toString()
      if (!authed) {
        pending.push(raw)
        return
      }
      void this.onMessage(socket, raw)
    })
    socket.on('close', () => this.onClose(socket))
    socket.on('error', () => undefined)

    void (async () => {
      const cookies = parseCookies(req.headers.cookie)
      const sessionId = cookies[config.sessionCookieName]
      const user = sessionId ? await getSessionUser(sessionId) : null
      if (!user) {
        socket.close(4401, 'Unauthorized')
        return
      }
      socket.user = user
      if (user.role === 'admin') this.admins.add(socket)

      let userSet = this.users.get(user.id)
      if (!userSet) {
        userSet = new Set()
        this.users.set(user.id, userSet)
      }
      userSet.add(socket)

      authed = true
      for (const raw of pending) {
        void this.onMessage(socket, raw)
      }
      pending.length = 0
    })()
  }

  private async onMessage(socket: AuthedSocket, raw: string): Promise<void> {
    let msg: ClientMessage
    try {
      msg = JSON.parse(raw) as ClientMessage
    } catch {
      return
    }
    if (!socket.user) return

    if (msg.type === 'join-room') {
      const role = await getMemberRole(msg.roomId, socket.user.id)
      if (!role) {
        this.send(socket, { type: 'room-denied', payload: { roomId: msg.roomId } })
        return
      }
      let set = this.rooms.get(msg.roomId)
      if (!set) {
        set = new Set()
        this.rooms.set(msg.roomId, set)
      }
      set.add(socket)
      socket.rooms!.add(msg.roomId)
      this.send(socket, { type: 'room-joined', payload: { roomId: msg.roomId, role } })
    } else if (msg.type === 'leave-room') {
      this.removeFromRoom(socket, msg.roomId)
    }
  }

  private onClose(socket: AuthedSocket): void {
    if (socket.rooms) {
      for (const roomId of socket.rooms) {
        this.removeFromRoom(socket, roomId)
      }
    }
    if (socket.user) {
      const userSet = this.users.get(socket.user.id)
      if (userSet) {
        userSet.delete(socket)
        if (userSet.size === 0) this.users.delete(socket.user.id)
      }
    }
    this.admins.delete(socket)
  }

  private removeFromRoom(socket: AuthedSocket, roomId: string): void {
    const set = this.rooms.get(roomId)
    if (set) {
      set.delete(socket)
      if (set.size === 0) this.rooms.delete(roomId)
    }
    socket.rooms?.delete(roomId)
  }

  private send(socket: WebSocket, event: WireEvent): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(event))
    }
  }

  broadcastToRoom(roomId: string, event: WireEvent): void {
    const set = this.rooms.get(roomId)
    if (!set) return
    const data = JSON.stringify(event)
    for (const socket of set) {
      if (socket.readyState === WebSocket.OPEN) socket.send(data)
    }
  }

  broadcastToUser(userId: string, event: WireEvent): void {
    const set = this.users.get(userId)
    if (!set) return
    const data = JSON.stringify(event)
    for (const socket of set) {
      if (socket.readyState === WebSocket.OPEN) socket.send(data)
    }
  }

  broadcastToAdmins(event: WireEvent): void {
    const data = JSON.stringify(event)
    for (const socket of this.admins) {
      if (socket.readyState === WebSocket.OPEN) socket.send(data)
    }
  }
}

export const ws = new WsManager()
