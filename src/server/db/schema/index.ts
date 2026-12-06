import {
  doublePrecision,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

/**
 * Database schema.
 *
 * Roles, member roles, column types and invitation statuses are stored as
 * `text` with server-side validation. The four Kanban columns are fixed by
 * design and therefore have no dedicated table — they are the enumerated
 * `ColumnType` values in `src/shared/types`.
 */

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    // NOTE: plaintext by explicit product requirement. See auth/password.ts.
    password: text('password').notNull(),
    role: text('role').notNull().default('user'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailUnique: uniqueIndex('users_email_unique').on(t.email),
  }),
)

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index('sessions_user_idx').on(t.userId),
  }),
)

export const siteInvitations = pgTable(
  'site_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // sha256 of the invitation token. The raw token is never stored.
    tokenHash: text('token_hash').notNull(),
    // Null for the operator-bootstrapped first invitation (created before any
    // user exists); otherwise the admin who created it.
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    usedBy: uuid('used_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tokenHashUnique: uniqueIndex('site_invitations_token_hash_unique').on(t.tokenHash),
    createdByIdx: index('site_invitations_created_by_idx').on(t.createdBy),
  }),
)

export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const roomMembers = pgTable(
  'room_members',
  {
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.roomId, t.userId] }),
    userIdx: index('room_members_user_idx').on(t.userId),
  }),
)

export const roomInvitations = pgTable(
  'room_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    invitedBy: uuid('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    invitedUserId: uuid('invited_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    status: text('status').notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    invitedUserIdx: index('room_invitations_invited_user_idx').on(t.invitedUserId),
    roomIdx: index('room_invitations_room_idx').on(t.roomId),
  }),
)

export const cards = pgTable(
  'cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    columnId: text('column_id').notNull(),
    title: text('title').notNull(),
    notes: text('notes'),
    urgency: text('urgency'),
    position: doublePrecision('position').notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    roomIdx: index('cards_room_idx').on(t.roomId),
    roomColumnIdx: index('cards_room_column_idx').on(t.roomId, t.columnId),
  }),
)

export const cardBlocks = pgTable(
  'card_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    blockedCardId: uuid('blocked_card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    blockingCardId: uuid('blocking_card_id').references(() => cards.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    unique: uniqueIndex('card_blocks_blocked_blocking_unique').on(t.blockedCardId, t.blockingCardId),
    blockingIdx: index('card_blocks_blocking_idx').on(t.blockingCardId),
  }),
)

export type User = typeof users.$inferSelect
export type Session = typeof sessions.$inferSelect
export type SiteInvitation = typeof siteInvitations.$inferSelect
export type Room = typeof rooms.$inferSelect
export type RoomMember = typeof roomMembers.$inferSelect
export type RoomInvitation = typeof roomInvitations.$inferSelect
export type Card = typeof cards.$inferSelect
export type CardBlock = typeof cardBlocks.$inferSelect
