// Sert l'app compilée par Vite.
import { readFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { type Context, Hono } from 'hono'
import { log } from '../log.ts'
import { NotFoundError } from '../store/db.ts'
import type { Services } from './context.ts'
import { previewTags } from './share.ts'

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

export function webRoutes(s: Services) {
  const app = new Hono()
  const root = resolve(s.config.webDir)
  const index = readFileSync(join(root, 'index.html'), 'utf8')

  const page = (c: Context, head = '') => {
    c.header('Cache-Control', 'no-cache')
    return c.html(index.replace('<!--apercu-->', () => head))
  }

  /** Renvoie un fichier de l'app, ou undefined s'il n'existe pas. */
  const file = async (c: Context, path: string) => {
    const full = resolve(root, `.${path}`)
    if (!full.startsWith(root + sep) || full.includes('\0')) return
    const info = await stat(full).catch(() => undefined)
    if (!info?.isFile()) return
    const modified = info.mtime.toUTCString()
    // Vite met une empreinte dans le nom de ces fichiers : ils ne changent jamais.
    c.header('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
    c.header('Last-Modified', modified)
    if (c.req.header('If-Modified-Since') === modified) return c.body(null, 304)
    c.header('Content-Type', TYPES[extname(full)] ?? 'application/octet-stream')
    return c.body(new Uint8Array(await readFile(full)))
  }

  app.get('/s/:slug', async (c) => {
    c.header('X-Robots-Tag', 'noindex')
    try {
      return page(c, await previewTags(s, c.req.param('slug')))
    } catch (err) {
      if (!(err instanceof NotFoundError)) log.error('aperçu', { err })
      return page(c) // l'app dira elle-même ce qui ne va pas
    }
  })

  app.get('*', async (c) => {
    const { path } = c.req
    if (/^\/[sg]\//.test(path)) c.header('X-Robots-Tag', 'noindex') // liens privés
    // L'app installée télécharge /index.html : un 404 l'empêcherait de s'installer.
    if (path === '/' || path === '/index.html') return page(c)
    const found = await file(c, path)
    if (found) return found
    return path.startsWith('/assets/') || extname(path) ? c.notFound() : page(c)
  })

  return app
}
