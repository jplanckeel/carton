// Expose Carton sur le web : API JSON, liens de partage et app.
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { PAWN_COLORS } from '../domain/rules.ts'
import { log, redact } from '../log.ts'
import { accountRoutes } from './accounts.ts'
import { bringRoutes } from './bring.ts'
import type { Services } from './context.ts'
import { ApiError, notFound, respondError, tooBig } from './errors.ts'
import { eventRoutes } from './events.ts'
import { gameRoutes } from './games.ts'
import { groupRoutes } from './groups.ts'
import { isPrivatePath, seoRoutes } from './seo.ts'
import { shareRoutes } from './share.ts'
import { webRoutes } from './web.ts'

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://cf.geekdo-images.com",
  "style-src 'self' 'unsafe-inline'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

export function createApp(s: Services) {
  const app = new Hono()
  const publicHost = new URL(s.config.baseUrl).host

  app.onError(respondError)
  app.notFound((c) => respondError(notFound(), c))

  app.use(async (c, next) => {
    const start = performance.now()
    await next()
    const { path, method } = c.req
    if (path === '/api/health' || path.startsWith('/assets/')) return
    log.info('requête', { method, path: redact(path), status: c.res.status, ms: Math.round(performance.now() - start) })
  })

  app.use(async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff')
    // Le lien d'une soirée est secret : il ne doit pas partir vers d'autres sites.
    c.header('Referrer-Policy', 'same-origin')
    c.header('Permissions-Policy', 'camera=(self), geolocation=(), microphone=()')
    c.header('Content-Security-Policy', CSP)
    if (!s.config.dev) c.header('Strict-Transport-Security', 'max-age=31536000')
    if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store')
    if (isPrivatePath(c.req.path)) c.header('X-Robots-Tag', 'noindex')
    // Refuse les écritures venues d'un autre site.
    const origin = c.req.header('Origin')
    if (origin && c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const host = URL.canParse(origin) ? new URL(origin).host : ''
      if (host !== publicHost && host !== c.req.header('Host')) throw new ApiError(403, 'origine', 'Demande refusée.')
    }
    await next()
  })

  const api = new Hono()
  api.use(
    bodyLimit({
      maxSize: 64 * 1024,
      onError: () => {
        throw tooBig()
      },
    }),
  )
  api.get('/health', async (c) => {
    await s.db.query('SELECT 1').catch(() => {
      throw new ApiError(503, 'base', 'Base injoignable.')
    })
    return c.json({ status: 'ok' })
  })
  api.get('/config', (c) => c.json({ bgg: s.bgg.enabled, colors: PAWN_COLORS, baseUrl: s.config.baseUrl }))
  for (const routes of [accountRoutes, gameRoutes, groupRoutes, eventRoutes, bringRoutes]) api.route('/', routes(s))
  api.all('*', (c) => respondError(notFound(), c))

  app.route('/api', api)
  app.route('/', shareRoutes(s))
  app.route('/', seoRoutes(s))
  if (s.config.webDir) app.route('/', webRoutes(s))
  return app
}
