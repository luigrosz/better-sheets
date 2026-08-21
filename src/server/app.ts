import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { config } from './config'
import { authRouter } from './routes/auth'
import { adminRouter } from './routes/admin'
import { roomsRouter } from './routes/rooms'
import { membersRouter } from './routes/members'
import { cardsRouter } from './routes/cards'
import { invitationsRouter } from './routes/invitations'
import { usersRouter } from './routes/users'
import { errorHandler, notFoundHandler } from './middleware/error'

export function createApp(): express.Express {
  const app = express()
  app.disable('x-powered-by')
  // Behind the VPS reverse proxy, so Express must trust X-Forwarded-Proto to
  // report `https` in `req.protocol` (used for invitation URLs).
  app.set('trust proxy', 1)
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/admin', adminRouter)
  app.use('/api/rooms', roomsRouter)
  app.use('/api/rooms', membersRouter)
  app.use('/api/rooms', cardsRouter)
  app.use('/api/users', usersRouter)
  app.use('/api', invitationsRouter)

  // Unknown API routes respond with JSON, never the SPA.
  app.use('/api', notFoundHandler)

  if (config.isProd) {
    const dist = config.clientDist
    // The old static website lives at the root (`/`, `/calculator`, `/shortener`,
    // `/tesseract`, and the Eaglercraft game). Serve it before the SPA so those
    // paths win over the React fallback.
    if (fs.existsSync(config.siteDir)) {
      app.use(express.static(config.siteDir))
    }
    if (fs.existsSync(dist)) {
      app.use(express.static(dist))
      app.get('*', (_req, res) => {
        res.sendFile(path.join(dist, 'index.html'))
      })
    } else {
      app.get('*', (_req, res) => {
        res.status(503).send('Frontend build not found. Run `npm run build` first.')
      })
    }
  }

  app.use(errorHandler)
  return app
}
