import { useCallback, useEffect, useRef, useState } from 'react'
import type { Card, CardBlock, ColumnType, RoomMemberView, RoomState } from '../../shared/types/index'
import type { ServerEvent } from '../../shared/events/index'
import { api } from '../api/client'
import { RoomSocket } from '../websocket/client'

export interface RoomActions {
  createCard: (title: string, columnId: ColumnType) => Promise<void>
  updateCardTitle: (cardId: string, title: string, urgency: Card['urgency'], notes: string | null) => Promise<void>
  deleteCard: (cardId: string) => Promise<void>
  moveCard: (cardId: string, columnId: ColumnType, beforeCardId?: string | null) => Promise<void>
  blockCard: (cardId: string, input: { blockingCardId: string | null; reason: string | null }) => Promise<void>
  inviteMember: (invitedUserId: string, role: 'editor' | 'viewer') => Promise<void>
  changeMemberRole: (userId: string, role: 'editor' | 'viewer') => Promise<void>
  removeMember: (userId: string) => Promise<void>
  deleteRoom: () => Promise<boolean>
}

function upsertCard(cards: Card[], card: Card): Card[] {
  const idx = cards.findIndex((c) => c.id === card.id)
  if (idx === -1) return [...cards, card]
  const next = cards.slice()
  next[idx] = card
  return next
}

function removeCard(cards: Card[], cardId: string): Card[] {
  return cards.filter((c) => c.id !== cardId)
}

function applyBlockingChange(blocks: CardBlock[], cardId: string, block: CardBlock | null): CardBlock[] {
  const without = blocks.filter((b) => b.blockedCardId !== cardId)
  if (block === null) return without
  return [...without, block]
}

function applyEvent(state: RoomState, event: ServerEvent): RoomState {
  switch (event.type) {
    case 'card:created':
      return { ...state, cards: upsertCard(state.cards, event.payload.card) }
    case 'card:updated':
      return { ...state, cards: upsertCard(state.cards, event.payload.card) }
    case 'card:moved':
      return { ...state, cards: upsertCard(state.cards, event.payload.card) }
    case 'card:deleted': {
      const cardId = event.payload.cardId
      return {
        ...state,
        cards: removeCard(state.cards, cardId),
        blocks: state.blocks.filter((b) => b.blockedCardId !== cardId && b.blockingCardId !== cardId),
      }
    }
    case 'card:blocking-changed':
      return {
        ...state,
        blocks: applyBlockingChange(state.blocks, event.payload.cardId, event.payload.block),
      }
    case 'member:added': {
      const m = event.payload.member
      const view: RoomMemberView = {
        roomId: event.payload.roomId,
        userId: m.userId,
        role: m.role,
        createdAt: '',
        name: m.name,
        email: m.email,
      }
      return { ...state, members: [...state.members.filter((x) => x.userId !== m.userId), view] }
    }
    case 'member:updated':
      return {
        ...state,
        members: state.members.map((x) =>
          x.userId === event.payload.member.userId ? { ...x, role: event.payload.member.role } : x,
        ),
      }
    case 'member:removed':
      return { ...state, members: state.members.filter((m) => m.userId !== event.payload.userId) }
    case 'invitation:received':
    case 'invitation:accepted':
    case 'invitation:rejected':
    case 'site-invitation:created':
    case 'site-invitation:revoked':
      return state
  }
}

export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const socketRef = useRef<RoomSocket | null>(null)
  const roomIdRef = useRef(roomId)
  roomIdRef.current = roomId

  const load = useCallback(async () => {
    try {
      const data = await api<RoomState>(`/api/rooms/${roomIdRef.current}`)
      setState(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar a sala.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    setState(null)
    setError(null)
    void load()

    const socket = new RoomSocket(roomId, () => {
      void load()
    })
    socket.onServerEvent((event) => {
      setState((prev) => (prev ? applyEvent(prev, event) : prev))
    })
    socket.connect()
    socketRef.current = socket

    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [roomId, load])

  const action = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        await fn()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha na ação.')
      }
    },
    [],
  )

  const actions: RoomActions = {
    createCard: (title, columnId) => action(() => api(`/api/rooms/${roomId}/cards`, { method: 'POST', body: { title, columnId } })),
    updateCardTitle: (cardId, title, urgency, notes) =>
      action(() => api(`/api/rooms/${roomId}/cards/${cardId}`, { method: 'PATCH', body: { title, urgency, notes } })),
    deleteCard: (cardId) => action(() => api(`/api/rooms/${roomId}/cards/${cardId}`, { method: 'DELETE' })),
    moveCard: (cardId, columnId, beforeCardId = null) =>
      action(() =>
        api(`/api/rooms/${roomId}/cards/${cardId}/move`, { method: 'POST', body: { columnId, beforeCardId } }),
      ),
    blockCard: (cardId, input) =>
      action(() => api(`/api/rooms/${roomId}/cards/${cardId}/block`, { method: 'POST', body: input })),
    inviteMember: (invitedUserId, role) =>
      action(() => api(`/api/rooms/${roomId}/invitations`, { method: 'POST', body: { invitedUserId, role } })),
    changeMemberRole: (userId, role) =>
      action(() => api(`/api/rooms/${roomId}/members/${userId}`, { method: 'PATCH', body: { role } })),
    removeMember: (userId) => action(() => api(`/api/rooms/${roomId}/members/${userId}`, { method: 'DELETE' })),
    deleteRoom: async () => {
      try {
        await api(`/api/rooms/${roomId}`, { method: 'DELETE' })
        return true
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao excluir a sala.')
        return false
      }
    },
  }

  return { state, loading, error, actions, reload: load }
}
