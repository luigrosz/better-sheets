import type { WireEvent, ServerEvent } from '../../shared/events/index'

type EventHandler = (event: WireEvent) => void

/**
 * Reconnecting WebSocket client for a single room. On reconnect it re-authenticates
 * via the session cookie, rejoins the room, and the caller is expected to refetch
 * authoritative state (see useRoom).
 */
export class RoomSocket {
  private socket: WebSocket | null = null
  private handlers = new Set<EventHandler>()
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private retryMs = 500
  private closed = false

  constructor(private readonly roomId: string, private readonly onReconnect: () => void) {}

  connect(): void {
    if (this.closed) return
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(`${proto}://${window.location.host}/ws`)
    this.socket = socket

    socket.addEventListener('open', () => {
      this.retryMs = 500
      socket.send(JSON.stringify({ type: 'join-room', roomId: this.roomId }))
    })

    socket.addEventListener('message', (ev) => {
      let event: WireEvent
      try {
        event = JSON.parse(ev.data as string) as WireEvent
      } catch {
        return
      }
      if (event.type === 'room-joined') {
        // Recovered after a reconnect: refetch authoritative state.
        this.onReconnect()
      }
      this.handlers.forEach((h) => h(event))
    })

    socket.addEventListener('close', () => {
      this.socket = null
      if (this.closed) return
      this.scheduleReconnect()
    })

    socket.addEventListener('error', () => {
      socket.close()
    })
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.retryMs = Math.min(this.retryMs * 2, 15_000)
      this.connect()
    }, this.retryMs)
  }

  onEvent(handler: EventHandler): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  onServerEvent(handler: (event: ServerEvent) => void): () => void {
    return this.onEvent((event) => {
      if (event.type !== 'room-joined' && event.type !== 'room-denied') {
        handler(event)
      }
    })
  }

  close(): void {
    this.closed = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.socket?.close()
    this.socket = null
  }
}
