// « J'apporte aussi » : les jeux d'un invité sans compte, pour une seule soirée.
// Mêmes chemins et mêmes réponses que la collection d'un compte, sous /events/:slug.
import { type Context, Hono } from 'hono'
import { isComing } from '../domain/rules.ts'
import * as events from '../store/events.ts'
import * as games from '../store/games.ts'
import { clientIp, getVisitor, limit, readBody, type Services } from './context.ts'
import { bad, cancelled, needsReply } from './errors.ts'
import { checkGame, gameBody, importBody, paint } from './games.ts'
import { DAY, MINUTE } from './limit.ts'

const MAX_BROUGHT = 30

export function bringRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  const load = async (c: Context) => {
    const visitor = await getVisitor(c, s)
    const event = await events.eventBySlug(db, c.req.param('slug') ?? '')
    const me = await events.findParticipant(db, event.id, visitor.user?.id ?? null, visitor.guest)
    if (!me || !isComing(me.answer)) throw needsReply()
    if (event.cancelled) throw cancelled()
    if (me.userId) throw bad('Tu as un compte : ajoute ce jeu à ta collection.')
    return { event, me, viewer: { event: event.id } }
  }
  const loadWithRoom = async (c: Context) => {
    const l = await load(c)
    if ((await games.countBrought(db, l.me.id)) >= MAX_BROUGHT) throw bad(`${MAX_BROUGHT} jeux au plus par soirée.`)
    return l
  }
  /** Un invité change facilement de nom : on compte aussi par adresse. */
  const limitGuest = (c: Context, what: string, id: string, max: number, per: number) => {
    limit(s, `${what}:${id}`, max, per)
    limit(s, `${what}-ip:${clientIp(c, s)}`, max * 2, per)
  }

  app.get('/events/:slug/games', async (c) => {
    const { viewer } = await load(c)
    return c.json(await games.findGames(db, viewer, c.req.query('q'), c.req.query('barcode')))
  })

  app.post('/events/:slug/games', async (c) => {
    const { event, me } = await loadWithRoom(c)
    const game = checkGame(await readBody(c, gameBody))
    limitGuest(c, 'guest-game', me.id, 60, DAY)
    const ownership = { createdIn: event.id, bringer: me.id }
    return c.json(await games.createGame(db, { ...game, ...paint(game.name) }, ownership), 201)
  })

  app.put('/events/:slug/collection/:id', async (c) => {
    const { me, viewer } = await loadWithRoom(c)
    const game = await games.visibleGame(db, viewer, c.req.param('id'))
    await games.bringGame(db, me.id, game.id)
    return c.body(null, 204)
  })

  app.delete('/events/:slug/collection/:id', async (c) => {
    const { me } = await load(c)
    await games.leaveGame(db, me.id, c.req.param('id'))
    return c.body(null, 204)
  })

  app.get('/events/:slug/bgg/search', async (c) => {
    const { me } = await load(c)
    const q = c.req.query('q')?.trim() ?? ''
    if (q.length < 3) throw bad('Écris au moins trois lettres.')
    limitGuest(c, 'guest-bgg', me.id, 30, 5 * MINUTE)
    return c.json(await s.bgg.search(q))
  })

  app.post('/events/:slug/bgg/import', async (c) => {
    const { me } = await loadWithRoom(c)
    const { bggId } = await readBody(c, importBody)
    const known = await games.gameByBgg(db, bggId)
    if (known) {
      await games.bringGame(db, me.id, known.id)
      return c.json(known)
    }
    limitGuest(c, 'guest-bgg', me.id, 30, 5 * MINUTE)
    const game = await s.bgg.game(bggId)
    return c.json(await games.createGame(db, { ...game, ...paint(game.name) }, { bringer: me.id }), 201)
  })

  return app
}
