import type { Request, Response } from 'express'
import { config } from '../config'

export function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  if (!header) return result
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (key) result[key] = decodeURIComponent(value)
  }
  return result
}

export function readCookie(req: Request, name: string): string | null {
  return parseCookies(req.headers.cookie)[name] ?? null
}

export function setSessionCookie(res: Response, value: string): void {
  res.setHeader(
    'Set-Cookie',
    `${config.sessionCookieName}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
      config.sessionTtlMs / 1000,
    )}${config.isProd ? '; Secure' : ''}`,
  )
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${config.sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${config.isProd ? '; Secure' : ''}`,
  )
}
