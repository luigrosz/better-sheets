import type { NextFunction, Request, Response } from 'express'
import { ValidationError } from '../services/validation'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Not found.' })
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ValidationError || err instanceof HttpError) {
    const status = err instanceof HttpError ? err.status : 400
    res.status(status).json({ error: err.message })
    return
  }
  console.error('[error]', err)
  res.status(500).json({ error: 'Internal server error.' })
}
