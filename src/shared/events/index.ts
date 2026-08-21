// Shared WebSocket event definitions. The server broadcasts committed changes;
// clients apply them to their local state. The event type is the message `type`
// field sent over the wire.

import type { Card, CardBlock, MemberRole } from '../types'

export type ServerEventName =
  | 'card:created'
  | 'card:updated'
  | 'card:moved'
  | 'card:deleted'
  | 'card:blocking-changed'
  | 'member:added'
  | 'member:removed'
  | 'member:updated'
  | 'invitation:received'
  | 'invitation:accepted'
  | 'invitation:rejected'
  | 'site-invitation:created'
  | 'site-invitation:revoked'

export interface CardCreatedEvent {
  roomId: string
  card: Card
}

export interface CardUpdatedEvent {
  roomId: string
  card: Card
}

export interface CardMovedEvent {
  roomId: string
  card: Card
}

export interface CardDeletedEvent {
  roomId: string
  cardId: string
}

export interface CardBlockingChangedEvent {
  roomId: string
  /** The card whose blocking relationship changed (the blocked card). */
  cardId: string
  /** The full set of blocks for this room, or null if removed. */
  block: CardBlock | null
}

export interface MemberAddedEvent {
  roomId: string
  member: {
    userId: string
    role: MemberRole
    name: string
    email: string
  }
}

export interface MemberRemovedEvent {
  roomId: string
  userId: string
}

export interface MemberUpdatedEvent {
  roomId: string
  member: {
    userId: string
    role: MemberRole
    name: string
    email: string
  }
}

export interface InvitationEvent {
  roomId: string
  invitationId: string
  invitedUserId: string
  role: MemberRole
}

export interface SiteInvitationEvent {
  invitationId: string
}

/** Messages sent from client to server over the WebSocket. */
export type ClientMessage =
  | { type: 'join-room'; roomId: string }
  | { type: 'leave-room'; roomId: string }

export type ServerEvent =
  | { type: 'card:created'; payload: CardCreatedEvent }
  | { type: 'card:updated'; payload: CardUpdatedEvent }
  | { type: 'card:moved'; payload: CardMovedEvent }
  | { type: 'card:deleted'; payload: CardDeletedEvent }
  | { type: 'card:blocking-changed'; payload: CardBlockingChangedEvent }
  | { type: 'member:added'; payload: MemberAddedEvent }
  | { type: 'member:removed'; payload: MemberRemovedEvent }
  | { type: 'member:updated'; payload: MemberUpdatedEvent }
  | { type: 'invitation:received'; payload: InvitationEvent }
  | { type: 'invitation:accepted'; payload: InvitationEvent }
  | { type: 'invitation:rejected'; payload: InvitationEvent }
  | { type: 'site-invitation:created'; payload: SiteInvitationEvent }
  | { type: 'site-invitation:revoked'; payload: SiteInvitationEvent }

/** Connection-level acknowledgements sent to the client. */
export type ConnectionEvent =
  | { type: 'room-joined'; payload: { roomId: string; role: MemberRole } }
  | { type: 'room-denied'; payload: { roomId: string } }

/** Every message the server sends over the wire. */
export type WireEvent = ServerEvent | ConnectionEvent

export const SERVER_EVENT_NAMES: ServerEventName[] = [
  'card:created',
  'card:updated',
  'card:moved',
  'card:deleted',
  'card:blocking-changed',
  'member:added',
  'member:removed',
  'member:updated',
  'invitation:received',
  'invitation:accepted',
  'invitation:rejected',
  'site-invitation:created',
  'site-invitation:revoked',
]
