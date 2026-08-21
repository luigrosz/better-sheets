import path from 'node:path'

function parseDuration(input: string, fallbackMs: number): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/.exec(input.trim())
  if (!match) return fallbackMs
  const value = Number(match[1])
  const unit = match[2] ?? 'ms'
  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  }
  return value * (multipliers[unit] ?? 1)
}

const env = process.env

export const config = {
  port: Number(env.PORT ?? 3001),
  databaseUrl: env.DATABASE_URL ?? 'postgres://kanban:kanban@localhost:5433/kanban',
  sessionCookieName: 'kanban_session',
  sessionTtlMs: parseDuration(env.SESSION_TTL ?? '30d', 30 * 86_400_000),
  siteInviteTtlMs: parseDuration(env.SITE_INVITE_TTL ?? '7d', 7 * 86_400_000),
  roomInviteTtlMs: parseDuration(env.ROOM_INVITE_TTL ?? '7d', 7 * 86_400_000),
  cardTitleMaxLength: 200,
  isProd: env.NODE_ENV === 'production',
  clientDist: path.resolve(process.cwd(), 'dist', 'client'),
  siteDir: path.resolve(process.cwd(), 'site'),
  migrationsFolder: path.resolve(process.cwd(), 'src', 'server', 'db', 'migrations'),
}
