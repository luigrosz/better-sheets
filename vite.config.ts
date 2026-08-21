import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, createReadStream, statSync } from 'node:fs'
import { join, extname, normalize, resolve } from 'node:path'

// The old static website is served at the root in production by Express. In dev
// we mirror that by serving the `site/` directory before Vite's own middlewares.
const SITE_DIR = resolve(process.cwd(), 'site')

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.gif': 'image/gif',
  '.data': 'application/octet-stream',
}

function serveStaticSite(): Plugin {
  return {
    name: 'serve-static-site',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = decodeURIComponent((req.url ?? '/').split('?')[0])
        const rel = pathname.replace(/^\/+/, '') || 'index.html'
        const filePath = normalize(join(SITE_DIR, rel))
        if (!filePath.startsWith(SITE_DIR)) return next()

        const serve = (file: string, type: string) => {
          res.setHeader('Content-Type', type)
          createReadStream(file).pipe(res)
        }

        if (existsSync(filePath) && statSync(filePath).isFile()) {
          return serve(filePath, MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream')
        }
        const dirIndex = join(filePath, 'index.html')
        if (existsSync(dirIndex) && statSync(dirIndex).isFile()) {
          return serve(dirIndex, 'text/html; charset=utf-8')
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [serveStaticSite(), react()],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
})
