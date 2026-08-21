import http from 'node:http'
import { createApp } from './app'
import { config } from './config'
import { closeDb, runMigrations } from './db/index'
import { ws } from './services/ws'

async function main(): Promise<void> {
  await runMigrations()

  const app = createApp()
  const server = http.createServer(app)
  ws.init(server)

  server.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port}`)
  })

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[server] ${signal} received, shutting down`)
    server.close(async () => {
      await closeDb()
      process.exit(0)
    })
    // Force-exit if the server does not close promptly.
    setTimeout(() => process.exit(1), 10_000).unref()
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

main().catch((err) => {
  console.error('[server] fatal startup error', err)
  process.exit(1)
})
