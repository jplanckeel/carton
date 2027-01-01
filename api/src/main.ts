// Carton : soirées jeux de société entre amis.
import { serve } from '@hono/node-server'
import { Bgg } from './bgg.ts'
import { loadConfig } from './config.ts'
import { addCovers } from './covers.ts'
import { DEMO_EMAIL, DEMO_SLUG, seedDemo } from './demo/seed.ts'
import { createApp } from './http/app.ts'
import { HOUR, Limiter } from './http/limit.ts'
import { log } from './log.ts'
import { logMail, smtpMail } from './mail.ts'
import { cleanup } from './store/accounts.ts'
import { openDb } from './store/db.ts'
import { completeImports, gamesWithoutCover, saveCover } from './store/games.ts'

/** La sonde Docker : le serveur répond-il ? */
async function health() {
  const url = `http://127.0.0.1:${process.env.PORT || 8080}/api/health`
  const res = await fetch(url, { signal: AbortSignal.timeout(3000) }).catch(() => undefined)
  process.exit(res?.ok ? 0 : 1)
}

async function demo() {
  const config = loadConfig()
  const db = await openDb(config.databaseUrl)
  try {
    await seedDemo(db)
  } finally {
    await db.end()
  }
  console.log(
    `\nDonnées de démo prêtes.\n  Hôte    : connecte-toi avec ${DEMO_EMAIL}\n  Invités : ${config.baseUrl}/s/${DEMO_SLUG}\n`,
  )
}

/** Ajoute leur couverture aux fiches liées à BoardGameGeek. */
async function covers() {
  const config = loadConfig()
  if (!config.bggToken) throw new Error('BGG_TOKEN manque : ajoute-le dans .env.local')
  const db = await openDb(config.databaseUrl)
  try {
    const todo = await gamesWithoutCover(db)
    const { done, missing } = await addCovers(todo, new Bgg(config.bggToken), (g) => saveCover(db, g))
    console.log(`\nCouvertures ajoutées : ${done} sur ${todo.length}.`)
    if (missing.length) console.log(`Sans couverture dans BoardGameGeek : ${missing.join(', ')}.`)
  } finally {
    await db.end()
  }
}

async function start() {
  const config = loadConfig()
  const db = await openDb(config.databaseUrl)
  const bgg = new Bgg(config.bggToken)
  const app = createApp({
    config,
    db,
    sendMail: config.smtp.host ? smtpMail(config) : logMail,
    bgg,
    limiter: new Limiter(),
  })

  const tidyUp = () => cleanup(db).catch((err) => log.warn('ménage', { err }))
  tidyUp()
  const timer = setInterval(tidyUp, 6 * HOUR)

  // En arrière-plan. Ce qui échoue sera repris au prochain démarrage.
  completeImports(db, bgg).catch((err) => log.warn('fiches BoardGameGeek à compléter', { err }))

  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
      serverOptions: { headersTimeout: 5000, requestTimeout: 15_000, keepAliveTimeout: 120_000 },
    },
    () => log.info('Carton écoute', { port: config.port, url: config.baseUrl, dev: config.dev, bgg: bgg.enabled }),
  )
  server.on('error', fail)

  const stop = () => {
    clearInterval(timer)
    // Les demandes en cours ont dix secondes pour finir.
    setTimeout(() => process.exit(1), 10_000).unref()
    server.close(() => db.end().then(() => process.exit(0), fail))
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

function fail(err: unknown) {
  log.error('arrêt', { err })
  process.exit(1)
}

const commands: Record<string, () => Promise<void>> = { health, demo, bgg: covers }
await (commands[process.argv[2] ?? ''] ?? start)().catch(fail)
