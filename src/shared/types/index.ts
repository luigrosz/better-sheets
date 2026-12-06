// Shared type definitions used by both the client and the server.

/** Site-wide user roles. The first account becomes `admin`, all later ones `user`. */
export type Role = 'admin' | 'user'

/** Per-room membership roles. */
export type MemberRole = 'owner' | 'editor' | 'viewer'

/** Stable internal identifier for the four fixed Kanban columns. */
export type ColumnType = 'todo' | 'doing' | 'blocked' | 'done'

/** Optional urgency level shown on a Kanban card. */
export type Urgency = 'low' | 'medium' | 'high'

export const URGENCY_LEVELS: { id: Urgency; name: string }[] = [
  { id: 'low', name: 'Baixa' },
  { id: 'medium', name: 'Média' },
  { id: 'high', name: 'Alta' },
]

export function isUrgency(value: unknown): value is Urgency {
  return value === 'low' || value === 'medium' || value === 'high'
}

/** Lifecycle status of a room invitation. */
export type InvitationStatus = 'pending' | 'accepted' | 'rejected' | 'expired'

export interface ColumnDef {
  id: ColumnType
  name: string
}

/** The four fixed columns. Display names are decoupled from the stable ids. */
export const COLUMNS: ColumnDef[] = [
  { id: 'todo', name: 'A Fazer' },
  { id: 'doing', name: 'Em Andamento' },
  { id: 'blocked', name: 'Bloqueado Por' },
  { id: 'done', name: 'Concluído' },
]

export const COLUMN_IDS: ColumnType[] = COLUMNS.map((c) => c.id)

export function columnName(id: ColumnType): string {
  return COLUMNS.find((c) => c.id === id)?.name ?? id
}

export function isColumnType(value: unknown): value is ColumnType {
  return typeof value === 'string' && COLUMN_IDS.includes(value as ColumnType)
}

/** A user as returned by the API (password never included). */
export interface PublicUser {
  id: string
  email: string
  name: string
  role: Role
  createdAt: string
}

export interface Card {
  id: string
  roomId: string
  columnId: ColumnType
  title: string
  notes: string | null
  urgency: Urgency | null
  position: number
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface CardBlock {
  id: string
  blockedCardId: string
  blockingCardId: string | null
  reason: string | null
  createdAt: string
}

export interface RoomMember {
  roomId: string
  userId: string
  role: MemberRole
  createdAt: string
}

export interface RoomMemberView extends RoomMember {
  name: string
  email: string
}

export interface Room {
  id: string
  name: string
  ownerId: string
  createdAt: string
  updatedAt: string
}

export interface RoomInvitation {
  id: string
  roomId: string
  invitedBy: string
  invitedUserId: string
  role: MemberRole
  status: InvitationStatus
  expiresAt: string
  createdAt: string
}

export interface SiteInvitation {
  id: string
  createdBy: string
  usedBy: string | null
  expiresAt: string
  usedAt: string | null
  createdAt: string
}

export interface SiteInvitationView extends SiteInvitation {
  status: 'unused' | 'used' | 'expired'
}

export interface RoomState {
  room: Room
  role: MemberRole
  columns: ColumnDef[]
  cards: Card[]
  blocks: CardBlock[]
  members: RoomMemberView[]
}
