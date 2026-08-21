# Better Sheets

Private, invitation-only real-time Kanban website for a closed group.

The root `/` serves the static website (in `site/`). The Kanban app lives at
`/login`, `/dashboard`, `/rooms`, and `/admin`.

## Production

### 1. Configure

```sh
cp .env.example .env.production
```

Edit `.env.production`:

- `POSTGRES_PASSWORD` — set a strong password.
- `BACKUP_DIR` — absolute path, e.g. `/var/backups/kanban`.
- `APP_PORT` — port the app is published on.

### 2. Start

```sh
docker compose --env-file .env.production up -d --build
```

Migrations run automatically on boot.

### 3. Create the first admin (once)

There is no public signup. Accounts are created only through invitations, and
invitations are created only by an admin — so the first admin is seeded directly
into the database:

```sh
DATABASE_URL=postgres://kanban:<POSTGRES_PASSWORD>@localhost:5433/kanban \
  PUBLIC_BASE_URL=https://your.domain \
  npx tsx scripts/create-invitation.ts
```

- `DATABASE_URL` — the script writes the invitation straight to Postgres.
- `PUBLIC_BASE_URL` — the domain used in the printed link.

The script prints a one-time URL:

```
https://your.domain/register?invite=RANDOM_TOKEN
```

Open it and create an account — that account becomes the administrator. Every
later invitation is created by an admin at `/admin/invitations`.

## Configuration

| Variable                | Default   | Description                              |
| ----------------------- | --------- | ---------------------------------------- |
| `APP_PORT`              | `3100`    | Host port the app is published on        |
| `POSTGRES_USER`         | `kanban`  | Database user                            |
| `POSTGRES_PASSWORD`     | `kanban`  | Database password                        |
| `POSTGRES_DB`           | `kanban`  | Database name                            |
| `POSTGRES_LOCAL_PORT`   | `5433`    | Localhost-only Postgres port             |
| `SESSION_TTL`           | `30d`     | Session lifetime                         |
| `SITE_INVITE_TTL`       | `7d`      | Website invitation lifetime              |
| `ROOM_INVITE_TTL`       | `7d`      | Room invitation lifetime                 |
| `BACKUP_DIR`            | `./backups` | Directory for backups                  |
| `BACKUP_INTERVAL`       | `6h`      | Backup cadence (`s`/`m`/`h`/`d`)         |
| `BACKUP_RETENTION_DAYS` | `14`      | Prune backups older than this many days  |

Durations accept a number plus a unit: `s`, `m`, `h`, `d`.

## Notes

- `NODE_ENV=production` is set automatically and makes the session cookie
  `Secure`. Serve the app over HTTPS — put a TLS reverse proxy (nginx / caddy /
  traefik) in front of `APP_PORT`. Over plain HTTP the browser rejects the
  cookie and login breaks.
- Passwords are stored exactly as supplied (no hashing) per the product spec.
  Do not expose the database or the backups directory publicly.

## Restore a backup

```sh
docker compose stop web
docker compose run --rm \
  -v "$BACKUP_DIR:/backups" \
  postgres pg_restore --clean --if-exists \
  -h postgres -U kanban -d kanban /backups/<dump-name>.dump
docker compose up -d
```
