# Implementation Plan — Private Real-Time Kanban Website

## 1. Goal

Build a private, invitation-only Kanban website using:

- Vite
- React
- TypeScript
- Node.js
- PostgreSQL
- Drizzle ORM
- Docker / Docker Compose
- WebSockets

The application is intended for a private group of users rather than public internet registration.

The system must support:

- Public landing page at `/`
- Multiple frontend routes
- Invitation-only account creation
- Automatic first-user administrator setup
- Admins inviting new users to the website
- User authentication
- Shared Kanban rooms
- Room-specific invitations
- Multiple users editing rooms simultaneously
- Realtime collaboration through WebSockets
- Four fixed Kanban columns
- Very simple cards
- `Blocked By` card relationships
- PostgreSQL persistence
- Automatic compressed PostgreSQL backups
- Configurable backup location and retention

The application should remain simple enough to run on a single server.

---

# 2. Technology Stack

## Frontend

- Vite
- React
- TypeScript
- React Router

## Backend

- Node.js
- TypeScript
- HTTP API
- WebSockets

## Database

- PostgreSQL
- Drizzle ORM
- Drizzle migrations

## Infrastructure

- Docker
- Docker Compose

Initial services:

```text id="w2z8j9"
app
postgres
backup
```

Do not introduce Redis, Kafka, microservices, or other infrastructure initially.

---

# 3. Project Structure

Use a single repository and application.

Suggested structure:

```text id="5vxt7v"
src/
├── client/
│   ├── components/
│   ├── pages/
│   ├── layouts/
│   ├── hooks/
│   ├── router/
│   ├── api/
│   └── websocket/
│
├── server/
│   ├── routes/
│   ├── middleware/
│   ├── auth/
│   ├── websocket/
│   ├── services/
│   └── db/
│       ├── schema/
│       └── migrations/
│
└── shared/
    ├── types/
    └── events/
```

Keep shared WebSocket event definitions and relevant types in `src/shared`.

---

# 4. Frontend Routing

The root `/` is the public website/landing page.

The Kanban application must not occupy `/`.

Initial routes:

```text id="x5ev4x"
/
    Public website

/login
    Login

/register
    Registration

/dashboard
    User dashboard

/rooms
    User's rooms

/rooms/:roomId
    Kanban room

/admin
    Administrator dashboard

/admin/invitations
    Website invitation management
```

The architecture must allow additional routes later.

Examples:

```text id="r5n8de"
/settings
/profile
/help
/admin/users
/admin/rooms
```

Use React Router.

---

# 5. Private / Invitation-Only Website

There must be **no public account registration**.

Anyone can visit the public website at `/`, but they cannot create an account unless they possess a valid invitation.

The registration page must require a valid site invitation.

Without an invitation:

```text id="2st93q"
Registration is invite-only.
Please obtain an invitation from an administrator.
```

Do not provide a "Sign up" flow that works without an invitation.

The backend must enforce this restriction. Checking the invitation only on the frontend is insufficient.

---

# 6. First User / Administrator

The **first account created in the database automatically becomes an administrator**.

Every subsequent account must **not** automatically become an administrator.

The implementation must make this decision server-side and atomically to avoid race conditions if two users somehow attempt initial registration simultaneously.

Conceptually:

```text id="gk9y3b"
No users exist
      │
      ▼
First valid invitation registration
      │
      ▼
User created as ADMIN
```

After that:

```text id="jy1c3q"
Existing users
      │
      ▼
New invitation
      │
      ▼
New user
      │
      ▼
Regular user
```

There must be no public mechanism for a normal user to promote themselves to administrator.

Store the administrator role explicitly on the user.

For example:

```text id="15w5ur"
users
├── id
├── email
├── name
├── password
├── role
├── createdAt
└── updatedAt
```

Possible roles:

```text id="wh7yvl"
admin
user
```

---

# 7. Administrator Capabilities

Administrators are regular users plus site-management privileges.

Administrators can:

- create website invitations
- revoke unused website invitations
- view website users
- disable/remove users if implemented
- access administrator pages

Administrators should **not automatically gain access to every user's private Kanban room** merely because they are administrators.

Room access should still be controlled through room membership.

This keeps site administration and room membership separate.

---

# 8. Website Invitations

Create a dedicated table:

```text id="n8h7q2"
site_invitations
```

Fields:

```text id="g4cr4g"
id
tokenHash
createdBy
usedBy
expiresAt
usedAt
createdAt
```

The actual invitation token should not be stored in plaintext in the database.

The server should generate a cryptographically random token and store only the token's hash.

The original token is placed in the invitation URL and shown to the administrator when the invitation is generated.

---

# 9. Creating Website Invitations

Administrators should be able to create invitations through:

```text id="4quy4a"
/admin/invitations
```

Example UI:

```text id="k0q6sr"
Website Invitations

[ Create Invitation ]

Pending Invitations
──────────────────────────────────
Expires: Aug 27, 2026
Status: Unused
[ Copy Link ] [ Revoke ]
```

When the administrator clicks `Create Invitation`:

1. Backend verifies administrator privileges.
2. Backend generates a cryptographically random token.
3. Backend stores the token hash.
4. Backend creates an expiration date.
5. Backend returns the invitation URL.
6. Administrator can copy the URL and send it to the intended person.

Example:

```text id="9hjg0n"
https://example.com/register?invite=RANDOM_TOKEN
```

The frontend should provide a convenient **Copy Link** button.

---

# 10. Website Invitation Properties

Website invitations should be:

- single-use
- cryptographically random
- expiring
- revocable
- tied to their creator
- invalid after successful registration

A reasonable default expiration is 7 days.

Make the expiration configurable if useful.

Do not allow an invitation to be reused after it has created an account.

---

# 11. Website Invitation API

Implement:

```text id="lj2u7k"
POST   /api/admin/invitations
GET    /api/admin/invitations
DELETE /api/admin/invitations/:invitationId
```

The endpoints must require administrator authentication.

Registration:

```text id="q8wm8v"
POST /api/auth/register
```

must require a valid, unused, non-expired site invitation.

---

# 12. Registration Flow

The complete flow should be:

```text id="sm4m7q"
Administrator
     │
     ▼
Create website invitation
     │
     ▼
Copy invitation URL
     │
     ▼
Send to friend
     │
     ▼
Friend opens /register?invite=...
     │
     ▼
Server validates invitation
     │
     ▼
Friend creates account
     │
     ▼
Invitation marked as used
     │
     ▼
Account created
```

The invitation and user creation should occur inside an appropriate database transaction.

The first valid registration creates the first administrator account.

Every later registration creates a regular user.

---

# 13. Authentication

## users

Fields:

```text id="z5b1a6"
id
email
name
password
role
createdAt
updatedAt
```

## Password storage

**Do not hash passwords.**

Passwords must be stored exactly as supplied.

Specifically:

- Do not hash passwords.
- Do not salt passwords.
- Do not encrypt passwords.
- Do not transform passwords before storing them.
- Compare the supplied password directly against the stored password during login.
- Never log passwords.
- Never return passwords through API responses.
- Keep password handling isolated inside the authentication service.

The architecture should keep password handling isolated so the storage mechanism can be changed in the future without rewriting the rest of the application.

Use secure HTTP-only cookies for authenticated sessions.

---

# 14. Sessions

Create a `sessions` table.

Fields:

```text id="6rj54g"
id
userId
expiresAt
createdAt
```

Use a random session identifier in the HTTP-only cookie.

Do not place sensitive account information directly into the cookie.

---

# 15. Rooms

A room represents a shared Kanban board.

Fields:

```text id="4qjjk8"
id
name
ownerId
createdAt
updatedAt
```

A user can own multiple rooms.

When a room is created, automatically create its four fixed columns:

```text id="jyyg9r"
To Do
Doing
Blocked By
Done
```

Users cannot create or delete columns.

---

# 16. Room Membership

Create:

```text id="x9qeq9"
room_members
```

Fields:

```text id="17t3m9"
roomId
userId
role
createdAt
```

Unique constraint:

```text id="r33kpp"
(roomId, userId)
```

Roles:

```text id="ux0r5k"
owner
editor
viewer
```

## Owner

Can:

- modify the board
- create/edit/delete cards
- move cards
- manage room invitations
- remove members
- change member roles
- delete the room

## Editor

Can:

- create cards
- edit cards
- move cards
- create/change blocking relationships

Cannot:

- manage room members
- manage room invitations
- delete the room

## Viewer

Can:

- view the room
- receive realtime updates

Cannot modify the board.

All permissions must be enforced server-side.

---

# 17. Room Invitations

Room invitations are separate from website invitations.

A website invitation gives someone an account.

A room invitation gives an existing account access to a particular room.

Create:

```text id="z7q9h0"
room_invitations
```

Fields:

```text id="6brp8s"
id
roomId
invitedBy
invitedUserId
role
status
expiresAt
createdAt
```

Possible statuses:

```text id="z3q7z6"
pending
accepted
rejected
expired
```

The invited user must already have an account.

---

# 18. Room Invitation Flow

```text id="3mbwxy"
User A
   │
   │ selects existing User B
   ▼
Create room invitation
   │
   ▼
User B sees pending invitation
   │
   ├── Accept
   │      ↓
   │   room_members
   │      ↓
   │   User B gets access
   │
   └── Reject
          ↓
       invitation rejected
```

An accepted invitation creates the appropriate `room_members` record.

Rejecting an invitation grants no access.

Expired invitations cannot be accepted.

The backend must verify that the inviter has permission to invite users.

---

# 19. Room Invitation API

```text id="v3jv2h"
POST /api/rooms/:roomId/invitations
GET  /api/invitations

POST /api/invitations/:invitationId/accept
POST /api/invitations/:invitationId/reject
```

Room membership:

```text id="8w3k4b"
GET    /api/rooms/:roomId/members
PATCH  /api/rooms/:roomId/members/:userId
DELETE /api/rooms/:roomId/members/:userId
```

A user must never be able to accept another user's invitation.

---

# 20. Kanban Columns

Every room has exactly four columns:

```text id="j3f99k"
To Do
Doing
Blocked By
Done
```

Use stable internal identifiers:

```text id="0kmm0h"
todo
doing
blocked
done
```

The display name can change independently of the internal type.

Users cannot create, delete, or reorder columns in the initial implementation.

---

# 21. Cards

Cards are intentionally minimal.

Fields:

```text id="j9b6om"
id
roomId
columnId
title
position
createdBy
createdAt
updatedAt
```

Cards have:

- a short title
- a position
- a column

Cards do **not** have:

- description
- body/content
- comments
- attachments
- labels
- priorities
- due dates
- arbitrary metadata

The title should be displayed as approximately one or two lines in the UI.

Enforce a reasonable maximum title length on both frontend and backend.

---

# 22. Card Ordering

Cards have a `position` field.

Cards are ordered independently within each column.

Moving a card updates:

```text id="k7km8d"
columnId
position
```

atomically.

Use a positioning strategy that does not require rewriting every card whenever possible.

---

# 23. Blocked By Column

The `Blocked By` column is special.

When moving a card into `Blocked By`, the user must specify which other card is blocking it.

Example:

```text id="8v0q1r"
Implement login
       ↓
      blocks
       ↓
Test login
```

`Test login` appears in `Blocked By`.

The UI should prompt:

```text id="c5g5kc"
Blocked by:

[ Implement login ▼ ]

[ Cancel ] [ Block ]
```

Only cards in the same room may be selected.

A card cannot block itself.

---

# 24. Blocking Relationship

Create:

```text id="q0d5g7"
card_blocks
```

Fields:

```text id="x8j05k"
id
blockedCardId
blockingCardId
createdAt
```

Unique constraint:

```text id="xjtdqk"
(blockedCardId, blockingCardId)
```

For the initial implementation:

- one blocked card has exactly one blocking card
- one card can block multiple cards

Example:

```text id="7h8dkg"
Card A
 ├── blocks Card B
 ├── blocks Card C
 └── blocks Card D
```

---

# 25. Blocking Rules

When moving a card into `Blocked By`:

1. Select the blocking card.
2. Verify both cards exist.
3. Verify both cards belong to the same room.
4. Verify they are different cards.
5. Move the blocked card into `blocked`.
6. Create/update the blocking relationship.
7. Commit the transaction.
8. Broadcast realtime events.

A card cannot be moved into `Blocked By` without a blocking card.

When moving a blocked card out of `Blocked By`, remove its blocking relationship.

---

# 26. Blocking UI

Blocked cards should display their dependency compactly.

Example:

```text id="f3k0hc"
┌───────────────────────┐
│ Test login            │
│                       │
│ Blocked by: Login     │
└───────────────────────┘
```

Keep cards visually small.

Do not add a large details panel merely for the blocking relationship.

---

# 27. Realtime Collaboration

Use WebSockets.

Each Kanban room maps to a WebSocket room/channel.

When a user opens:

```text id="1nqjlj"
/rooms/:roomId
```

the client:

1. Loads the current room.
2. Opens the WebSocket connection.
3. Authenticates.
4. Verifies room membership.
5. Joins the WebSocket room.
6. Receives live changes.

---

# 28. Realtime Events

Implement:

```text id="11h8un"
card:created
card:updated
card:moved
card:deleted
card:blocking-changed

member:added
member:removed
member:updated

invitation:received
invitation:accepted
invitation:rejected
```

Website invitation events can also be added for administrators if useful:

```text id="z1v6q7"
site-invitation:created
site-invitation:revoked
```

Shared event definitions should live in:

```text id="6qk20g"
src/shared/events/
```

---

# 29. Mutation Flow

Every mutation follows:

```text id="b6thj7"
Client
  ↓
HTTP/WebSocket
  ↓
Authentication
  ↓
Authorization
  ↓
Validation
  ↓
PostgreSQL transaction
  ↓
Commit
  ↓
Broadcast event
  ↓
Other clients update
```

Never broadcast uncommitted changes.

PostgreSQL is the source of truth.

WebSockets distribute committed changes.

---

# 30. Moving a Card to Blocked By

Treat the card move and blocking relationship as one database transaction.

Conceptually:

```text id="q8t44p"
BEGIN

update card
    column = blocked
    position = ...

create/update card_blocks relationship

COMMIT

broadcast card:moved
broadcast card:blocking-changed
```

If any operation fails, roll back the entire transaction.

A card must never remain in `Blocked By` without a valid blocking card.

---

# 31. Moving a Blocked Card Out

When moving a blocked card to another column:

```text id="5oc3j5"
BEGIN

update card
    column = new column
    position = ...

delete card_blocks relationship

COMMIT

broadcast card:moved
broadcast card:blocking-changed
```

---

# 32. Reconnection

WebSocket clients must handle disconnections.

After reconnecting:

1. Authenticate again.
2. Rejoin the room.
3. Fetch current room state.
4. Replace/reconcile local state.

Do not assume events received while disconnected.

---

# 33. Frontend State

Initial room state:

```text id="m8e3xx"
GET /api/rooms/:roomId
```

Live updates:

```text id="nq7t3y"
WebSocket
    ↓
event
    ↓
update local state
    ↓
render Kanban
```

Do not repeatedly poll the entire board.

Prioritize correctness over optimistic UI initially.

---

# 34. HTTP API

Authentication:

```text id="ppg6df"
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
```

Rooms:

```text id="m4z0zz"
GET    /api/rooms
POST   /api/rooms
GET    /api/rooms/:roomId
PATCH  /api/rooms/:roomId
DELETE /api/rooms/:roomId
```

Website invitations:

```text id="a1x6gn"
POST   /api/admin/invitations
GET    /api/admin/invitations
DELETE /api/admin/invitations/:invitationId
```

Room invitations:

```text id="p5v4k7"
POST /api/rooms/:roomId/invitations
GET  /api/invitations

POST /api/invitations/:invitationId/accept
POST /api/invitations/:invitationId/reject
```

Members:

```text id="9ctc9c"
GET    /api/rooms/:roomId/members
PATCH  /api/rooms/:roomId/members/:userId
DELETE /api/rooms/:roomId/members/:userId
```

Cards:

```text id="h0m7ki"
POST   /api/rooms/:roomId/cards
PATCH  /api/rooms/:roomId/cards/:cardId
DELETE /api/rooms/:roomId/cards/:cardId
POST   /api/rooms/:roomId/cards/:cardId/move
POST   /api/rooms/:roomId/cards/:cardId/block
```

---

# 35. Validation

Validate all HTTP and WebSocket input.

Validate:

- email
- name
- password
- invitation token
- room name
- card title
- IDs
- positions
- roles
- invitation targets
- blocking card IDs

Blocking validation must verify:

- blocked card exists
- blocking card exists
- both belong to the same room
- cards are different
- blocked card is in `Blocked By`
- user has edit permission

---

# 36. PostgreSQL Backups

Create a dedicated `backup` Docker Compose service.

Use:

```text id="t7dr2n"
pg_dump -Fc
```

The custom format is compressed and can be restored with `pg_restore`.

Use timestamped filenames:

```text id="1w6sk4"
backups/
├── kanban-2026-08-20-00-00.dump
├── kanban-2026-08-20-06-00.dump
├── kanban-2026-08-20-12-00.dump
└── ...
```

---

# 37. Configurable Backup Directory

The host backup location must be configurable.

Example:

```text id="o4d4b4"
BACKUP_DIR=./backups
```

or:

```text id="j10xq7"
BACKUP_DIR=/mnt/storage/kanban-backups
```

Compose should mount:

```text id="9tyo8m"
${BACKUP_DIR}:/backups
```

Do not hard-code the host path.

---

# 38. Backup Retention

Backups must not accumulate forever.

Configuration:

```text id="0k6qgm"
BACKUP_INTERVAL=6h
BACKUP_RETENTION_DAYS=14
```

The backup service must:

1. Create a compressed dump.
2. Verify creation succeeded.
3. Store it in `/backups`.
4. Delete backups older than the configured retention.
5. Never delete the newly-created backup.
6. Log operations.

The defaults should provide practical recovery history without unnecessary storage consumption.

Disk usage is **not** a primary concern for the current private deployment. The retention mechanism is primarily to avoid unnecessary indefinite accumulation and should be configurable if the application is ever opened to a much larger number of users.

---

# 39. Backup Restoration

Document restoration with `pg_restore`.

Documentation must cover:

1. Selecting a backup.
2. Preparing the target database.
3. Restoring the dump.
4. Restarting the application.
5. Verifying the restored data.

---

# 40. Testing

## Authentication

Test:

- registration without invitation is rejected
- registration with invalid invitation is rejected
- registration with expired invitation is rejected
- registration with valid invitation succeeds
- first registered user becomes admin
- subsequent users are regular users
- login
- logout
- invalid credentials
- session handling

## Website Invitations

Test:

- admin can create invitation
- regular user cannot create invitation
- invitation is single-use
- invitation expires
- admin can revoke unused invitation
- revoked invitation cannot be used
- invitation URL can be copied and used by intended recipient

## Room Invitations

Test:

- owner can invite users
- unauthorized users cannot invite users
- invited user sees invitation
- invited user can accept
- invited user can reject
- rejected invitation grants no access
- expired invitation cannot be accepted
- another user cannot accept someone else's invitation
- accepted invitation creates membership

## Permissions

Test:

- viewer cannot modify cards
- viewer cannot move cards
- editor can modify cards
- editor can move cards
- editor can manage blocking relationships
- editor cannot manage room members
- owner can manage room members
- unauthorized users cannot access rooms
- administrators do not automatically gain access to private rooms

## Cards

Test:

- create card
- edit title
- delete card
- move card
- preserve ordering

## Blocking

Test:

- card can be moved to `Blocked By`
- blocked card requires a blocking card
- blocking card must belong to the same room
- card cannot block itself
- moving blocked card elsewhere removes the relationship
- deleting a blocking card is handled safely
- realtime clients see blocking changes

## Realtime

Test with multiple clients:

```text id="njb9vl"
Client A
Client B
Client C
```

Verify:

- card creation propagates
- card edits propagate
- card moves propagate
- blocking changes propagate
- invitation changes propagate where appropriate
- failed mutations are not broadcast
- reconnecting clients recover correct state

## Backups

Test:

- backup creation
- compression
- configurable location
- retention
- expired backup deletion
- successful restoration

---

# 41. Implementation Order

Implement in this order:

1. Inspect the existing repository.
2. Establish Vite + TypeScript structure.
3. Add React Router.
4. Add Docker Compose.
5. Add PostgreSQL.
6. Add Drizzle ORM.
7. Create database schema and migrations.
8. Implement private/invitation-only registration.
9. Implement first-user automatic administrator creation.
10. Implement plaintext password storage exactly as specified.
11. Implement sessions.
12. Implement administrator authentication/authorization.
13. Implement website invitation management.
14. Implement rooms.
15. Implement room membership.
16. Implement room invitations.
17. Implement the four fixed Kanban columns.
18. Implement minimal cards.
19. Implement card ordering.
20. Implement blocking relationships.
21. Implement HTTP CRUD.
22. Implement WebSocket infrastructure.
23. Implement realtime card synchronization.
24. Implement realtime blocking synchronization.
25. Implement realtime invitation notifications.
26. Implement WebSocket reconnection.
27. Implement the Kanban frontend.
28. Implement administrator invitation UI.
29. Implement automatic PostgreSQL backups.
30. Implement configurable backup location.
31. Implement backup retention.
32. Document backup restoration.
33. Add automated tests.
34. Test the complete application from a clean Docker Compose installation.

---

# 42. Constraints

Do not:

- allow public account registration
- allow normal users to create website invitations
- automatically make subsequent users administrators
- allow administrators to automatically access private rooms
- hash passwords
- salt passwords
- encrypt passwords
- add card descriptions/content
- add unnecessary card metadata
- allow arbitrary Kanban columns
- introduce Redis initially
- introduce microservices
- create separate frontend/backend repositories
- expose PostgreSQL publicly
- trust frontend authorization
- broadcast uncommitted changes
- retain unlimited backups
- hard-code the backup directory
- make `/` the Kanban application
- implement CRDTs
- add unnecessary infrastructure

The final access model is:

```text id="uj4k1v"
                    PRIVATE WEBSITE
                          │
             ┌────────────┴────────────┐
             │                         │
         Administrator             Regular Users
             │                         │
       Create website             Cannot create
       invitations                 accounts/invites
             │                         │
             └────────────┬────────────┘
                          │
                     User accounts
                          │
                 Room invitations
                          │
             ┌────────────┼────────────┐
             ▼            ▼            ▼
           Room A       Room B       Room C
             │            │            │
          Members      Members      Members
             │            │            │
             └────────────┴────────────┘
                          │
                    Realtime WebSockets
```

The website is therefore **closed by default**: only an administrator can introduce a new person to the site, while room owners control access to individual Kanban rooms.