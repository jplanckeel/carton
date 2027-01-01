// L'API entière, sur une vraie base et par le réseau, comme un téléphone.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import pg from 'pg'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Bgg } from '../src/bgg.ts'
import { loadConfig } from '../src/config.ts'
import { DEMO_EMAIL, DEMO_SLUG, seedDemo } from '../src/demo/seed.ts'
import { createApp } from '../src/http/app.ts'
import { Limiter } from '../src/http/limit.ts'
import { type Db, openDb } from '../src/store/db.ts'
import { completeImports, gameByBgg, gamesWithoutCover, saveCover } from '../src/store/games.ts'
import type { Evening, Game, Group, Kind, OwnedGame, User } from '../src/types.ts'

const DATABASE_URL = process.env.TEST_DATABASE_URL

// En CI, l'absence de base doit se voir plutôt que passer en silence.
if (!DATABASE_URL && process.env.CI) throw new Error('TEST_DATABASE_URL est obligatoire en CI')

let db: Db
let server: Server
let url: string
let web: string
/** Le dernier code reçu par chaque adresse. */
let inbox: Map<string, string>

beforeEach(async (context) => {
  if (!DATABASE_URL) return context.skip()
  const client = new pg.Client(DATABASE_URL)
  await client.connect()
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
  await client.end()
  db = await openDb(DATABASE_URL)

  web = mkdtempSync(join(tmpdir(), 'carton-web-'))
  writeFileSync(join(web, 'index.html'), '<head><title>Carton</title><!--apercu--></head><div id="root"></div>')
  writeFileSync(join(web, 'pages.json'), JSON.stringify({ '/': '<h1>Bienvenue</h1>' }))
  writeFileSync(join(web, 'favicon.svg'), '<svg/>')
  inbox = new Map()
  const app = createApp({
    config: loadConfig({ DATABASE_URL, BASE_URL: 'https://carton.test', WEB_DIR: web, APP_ENV: 'dev' }),
    db,
    sendMail: async (to, subject) => void inbox.set(to, subject.slice(0, 6)),
    bgg: new Bgg(''),
    limiter: new Limiter(),
  })
  server = createServer(getRequestListener(app.fetch))
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterEach(async () => {
  if (!DATABASE_URL) return
  server.closeAllConnections()
  await new Promise((closed) => server.close(closed))
  await db.end()
  rmSync(web, { recursive: true })
})

/** Un téléphone : il garde ses cookies. */
class Phone {
  readonly #cookies = new Map<string, string>()

  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(url + path, {
      method,
      headers: { ...headers, cookie: [...this.#cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? []
      if (value) this.#cookies.set(name, value)
      else this.#cookies.delete(name)
    }
    return res
  }

  async text(method: string, path: string, body?: unknown, status = 200): Promise<string> {
    const res = await this.raw(method, path, body)
    const text = await res.text()
    expect(res.status, `${method} ${path} : ${text}`).toBe(status)
    return text
  }

  async json<T = unknown>(method: string, path: string, body?: unknown, status = 200): Promise<T> {
    return JSON.parse(await this.text(method, path, body, status))
  }

  async login(email: string, name: string): Promise<User> {
    await this.json('POST', '/api/auth/code', { email })
    await this.json('POST', '/api/auth/verify', { email, code: inbox.get(email) })
    return this.json('PATCH', '/api/me', { name, color: '#FFC93C' })
  }

  addGame(name: string, kind: Kind, minPlayers: number, maxPlayers: number, duration: number): Promise<Game> {
    return this.json('POST', '/api/games', { name, kind, weight: 'facile', minPlayers, maxPlayers, duration }, 201)
  }
}

function night() {
  const start = Date.now() + 72 * 3600_000
  return {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 210 * 60_000).toISOString(),
    tz: 'Europe/Paris',
    expectedPlayers: 4,
    maxGameMin: 60,
    address: '12 rue des Lilas',
    kinds: [],
  }
}

const coming = (name: string, color = '#FFC93C') => ({ name, color, answer: 'yes', moods: [] })

test('on entre avec un code, valable une fois et cinq essais', async () => {
  const phone = new Phone()
  const email = 'jo@example.fr'
  await phone.text('GET', '/api/library', undefined, 401)
  for (const wrong of ['pas-un-email', 'a@b', 'Jo <jo@example.fr>', 'jo@example.fr\nBcc: x@example.fr'])
    await phone.text('POST', '/api/auth/code', { email: wrong }, 400)
  await phone.text('POST', '/api/auth/code', { email: 'Jo@Example.fr' })
  const code = inbox.get(email)
  const wrong = code === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) await phone.text('POST', '/api/auth/verify', { email, code: wrong }, 401)
  await phone.text('POST', '/api/auth/verify', { email, code }, 401) // épuisé après cinq essais

  await phone.login(email, 'Jo')
  await phone.text('POST', '/api/auth/verify', { email, code: inbox.get(email) }, 401) // déjà utilisé
  await phone.text('GET', '/api/library')
  await phone.text('POST', '/api/auth/logout', undefined, 204)
  await phone.text('GET', '/api/library', undefined, 401)
})

test('DEV_USER ouvre son compte sans code, en développement seulement', async () => {
  const vars = { DATABASE_URL, BASE_URL: 'https://carton.test', DEV_USER: ' Jo@Example.fr ' }
  const config = loadConfig({ ...vars, APP_ENV: 'dev' })
  const app = createApp({ config, db, sendMail: async () => {}, bgg: new Bgg(''), limiter: new Limiter() })
  const me = async () => (await app.request('/api/me')).json()
  const first = await me()
  expect(first).toMatchObject({ user: { email: 'jo@example.fr' } })
  expect(await me(), 'toujours le même compte').toEqual(first)
  expect((await app.request('/api/library')).status).toBe(200)

  const smtp = { SMTP_HOST: 'smtp.example.fr', MAIL_FROM: 'Carton <bonjour@example.fr>' }
  expect(() => loadConfig({ ...vars, ...smtp, APP_ENV: 'production' })).toThrow('DEV_USER')
})

test('une fiche sans couverture la reçoit, et garde le reste', async () => {
  const phone = new Phone()
  await phone.login('jo@example.fr', 'Jo')
  const { id } = await phone.addGame('Pandémie', 'cooperatif', 2, 4, 45)
  await phone.addGame('Fait main', 'ambiance', 2, 4, 45)
  await db.query('UPDATE games SET bgg_id = 30549 WHERE id = $1', [id])
  expect(await gamesWithoutCover(db)).toEqual([{ bggId: 30549, name: 'Pandémie' }])

  const imageUrl = 'https://cf.geekdo-images.com/x.jpg'
  await saveCover(db, { bggId: 30549, imageUrl })
  expect(await gameByBgg(db, 30549)).toMatchObject({ name: 'Pandémie', duration: 45, imageUrl })
  expect(await gamesWithoutCover(db)).toEqual([])
})

test('trop de codes demandés pour la même adresse', async () => {
  const phone = new Phone()
  for (let i = 0; i < 5; i++) await phone.text('POST', '/api/auth/code', { email: 'a@example.fr' })
  await phone.text('POST', '/api/auth/code', { email: 'a@example.fr' }, 429)
})

test('une soirée du début à la fin', async () => {
  const [host, lea, tom, stranger] = [new Phone(), new Phone(), new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const babel = await host.addGame('Les Jardins de Babel', 'strategie', 3, 7, 40)
  await lea.login('lea@example.fr', 'Léa')
  const virage = await lea.addGame('Grand Virage', 'strategie', 1, 6, 60)
  const duel = await lea.addGame('Duel', 'strategie', 2, 2, 30)

  let v = await host.json<Evening>('POST', '/api/events', night(), 201)
  const path = `/api/events/${v.slug}`
  const agenda = `/s/${v.slug}/agenda.ics`
  expect(v.slug).toHaveLength(16)
  expect(v.isHost).toBe(true)
  expect(v.participants).toHaveLength(1)

  // Un inconnu qui a le lien voit l'invitation, sans l'adresse ni les jeux.
  v = await stranger.json('GET', path)
  expect(v).toMatchObject({ address: '', me: null, plan: null, fans: null, games: [], hostName: 'Jérémy' })
  await stranger.text('PUT', `${path}/votes`, { votes: {} }, 403)
  await stranger.text('PUT', `${path}/plan`, { gameIds: [] }, 403)

  // Léa a un compte et une collection, Tom répond sans compte.
  v = await lea.json('POST', `${path}/rsvp`, coming('Léa'))
  expect(v.me?.color, 'deux pions de la même couleur').not.toBe('#FFC93C')
  expect(v.address).toBe('12 rue des Lilas')
  v = await tom.json('POST', `${path}/rsvp`, { ...coming(' Tom ', '#A9DB7C'), moods: ['ambiance'] })
  expect(v.me).toMatchObject({ name: 'Tom', account: false, moods: ['ambiance'] })
  expect(v.participants).toHaveLength(3)
  v = await tom.json('GET', path)
  expect(v.me?.name, 'l’invité doit être reconnu à son retour').toBe('Tom')
  expect(v.candidates).toEqual(expect.arrayContaining([virage.id, babel.id]))
  expect(v.candidates).not.toContain(duel.id)
  expect(JSON.stringify(v), 'les identifiants de compte restent privés').not.toContain('userId')

  // L'avis des autres reste caché jusqu'au vote.
  await lea.text('PUT', `${path}/votes`, { votes: { [virage.id]: 2, [babel.id]: 1 } })
  v = await tom.json('GET', path)
  expect(v.fans).toBeNull()
  expect(v.plan?.slots.map((s) => s.fans)).toEqual([0, 0])
  await tom.text('PUT', `${path}/votes`, { votes: { [virage.id]: 3 } }, 400)
  v = await tom.json('PUT', `${path}/votes`, { votes: { [virage.id]: 2, [babel.id]: 1 } })
  expect(v.fans?.[virage.id]).toHaveLength(2)

  // Le programme : Léa apporte son jeu, celui de l'hôte est sur place.
  v = await host.json('GET', path)
  expect(v.plan?.slots).toHaveLength(2)
  expect(v.plan?.bags.map((b) => b.gameIds)).toEqual([[virage.id]])
  expect(v.plan?.atHost).toEqual([babel.id])
  const ics = (await lea.text('GET', agenda)).replaceAll('\r\n ', '')
  expect(ics).toContain('À apporter pour l’instant : Grand Virage')
  expect(ics).toContain('LOCATION:12 rue des Lilas')
  expect(await stranger.text('GET', agenda)).not.toContain('Lilas')

  // Léa annule : son jeu disparaît du programme.
  const leaId = v.participants.find((p) => p.name === 'Léa')?.id
  await tom.text('PATCH', `${path}/participants/${leaId}`, { answer: 'no' }, 403)
  v = await host.json('PATCH', `${path}/participants/${leaId}`, { answer: 'no' })
  expect(v.plan?.slots.map((s) => s.gameId)).toEqual([babel.id])
  await host.text('PATCH', `${path}/participants/${leaId}`, { answer: 'yes' })

  // Le soir même : la première partie fige le programme.
  v = await tom.json('PUT', `${path}/plays/${virage.id}`, { winnerId: leaId })
  expect(v.plays).toMatchObject([{ gameId: virage.id, winnerId: leaId }])
  expect(v.pinned).toBe(true)
  v = await tom.json('DELETE', `${path}/plays/${virage.id}`)
  expect(v.plays).toEqual([])

  // Tom crée un compte : il retrouve la soirée.
  await tom.login('tom@example.fr', 'Tom')
  const evenings = await tom.json<Evening[]>('GET', '/api/events')
  expect(evenings.map((e) => e.me)).toMatchObject([{ account: true, voted: true }])

  // Annulation.
  await host.text('PATCH', path, { cancelled: true })
  await stranger.text('POST', `${path}/rsvp`, coming('X'), 409)
  expect(await stranger.text('GET', agenda)).toContain('STATUS:CANCELLED')
  await host.text('DELETE', path, undefined, 204)
  await host.text('GET', path, undefined, 404)
})

test('l’hôte change le programme et la liste des invités', async () => {
  const host = new Phone()
  await host.login('hote@example.fr', 'Jérémy')
  const games = []
  for (const name of ['A', 'B', 'C', 'D', 'E']) games.push(await host.addGame(name, 'ambiance', 2, 8, 20))
  let v = await host.json<Evening>('POST', '/api/events', night(), 201)
  const path = `/api/events/${v.slug}`
  const first = v.plan?.slots[0]?.gameId
  const found = await host.json<{ alternatives: { gameId: string }[]; games: Game[] }>(
    'GET',
    `${path}/alternatives?replace=${first}`,
  )
  expect(found.alternatives.map((a) => a.gameId)).toEqual(found.games.map((g) => g.id))
  expect(found.games.map((g) => g.name)).toEqual(['E'])

  const chosen = [games[4]?.id, games[3]?.id]
  v = await host.json('PUT', `${path}/plan`, { gameIds: chosen })
  expect(v).toMatchObject({ pinned: true, plan: { slots: [{ gameId: chosen[0] }, { gameId: chosen[1] }] } })
  await host.text('PUT', `${path}/plan`, { gameIds: ['constructor'] }, 400)
  v = await host.json('PUT', `${path}/plan`, { gameIds: [] })
  expect(v.pinned).toBe(false)

  v = await host.json('POST', `${path}/participants`, { name: 'Mamie' })
  const mamie = v.participants.find((p) => p.name === 'Mamie')
  expect(mamie).toMatchObject({ answer: 'yes', account: false })
  v = await host.json('DELETE', `${path}/participants/${mamie?.id}`)
  expect(v.participants).toHaveLength(1)
  await host.text('DELETE', `${path}/participants/${v.me?.id}`, undefined, 400)

  // Un changement partiel garde le reste.
  v = await host.json('PATCH', path, { title: 'Nuit du jeu' })
  expect(v).toMatchObject({ title: 'Nuit du jeu', address: '12 rue des Lilas', expectedPlayers: 4 })
  await host.text('PATCH', path, { tz: 'Mars/Olympus' }, 400)
})

test('plusieurs dates : les invités votent, l’hôte retient la meilleure', async () => {
  const [host, lea, tom, max, stranger] = [new Phone(), new Phone(), new Phone(), new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const { startsAt: _, endsAt: __, ...settings } = night()
  const span = (days: number) => ({
    startsAt: new Date(Date.UTC(2040, 0, days, 19)).toISOString(),
    endsAt: new Date(Date.UTC(2040, 0, days, 22)).toISOString(),
  })
  const create = (dates: unknown[]) => ({ ...settings, dates })
  await host.text('POST', '/api/events', create([span(6)]), 400)
  await host.text('POST', '/api/events', create([span(6), span(6)]), 400)
  await host.text('POST', '/api/events', create([span(6), { ...span(7), endsAt: span(6).endsAt }]), 400)

  let v = await host.json<Evening>('POST', '/api/events', create([span(8), span(6), span(7)]), 201)
  const path = `/api/events/${v.slug}`
  const agenda = `/s/${v.slug}/agenda.ics`
  const ids = (v.dates ?? []).map((d) => d.id)
  const [fri = '', sat = '', sun = ''] = ids
  expect(v.dates?.map((d) => d.startsAt)).toEqual([6, 7, 8].map((d) => span(d).startsAt))
  expect(v.dates?.every((d) => d.votes?.yes.length === 1 && !d.best)).toBe(true)
  expect(v.address).toBe('12 rue des Lilas')
  await host.text('GET', agenda, undefined, 400)
  expect(await stranger.text('GET', `/s/${v.slug}`)).toContain('Plusieurs dates')

  // Léa et Tom répondent sans compte, pour chaque date.
  const reply = (name: string, a: number, b: number, c: number) => ({
    ...coming(name),
    dates: { [fri]: a, [sat]: b, [sun]: c },
  })
  await lea.text('POST', `${path}/rsvp`, coming('Léa'), 400)
  await lea.text('POST', `${path}/rsvp`, { ...coming('Léa'), dates: { [fri]: 2 } }, 400)
  await lea.text('POST', `${path}/rsvp`, reply('Léa', 2, 3, 0), 400)
  v = await lea.json('POST', `${path}/rsvp`, reply('Léa', 0, 2, 2))
  expect(v.me).toMatchObject({ answer: 'yes', dated: true, dates: { [fri]: 0, [sat]: 2, [sun]: 2 } })
  expect(v.address, 'l’adresse attend que la date soit choisie').toBe('')

  // Les réponses des autres, et donc la favorite, restent cachées avant la sienne.
  v = await stranger.json('GET', path)
  expect(v.dates?.map((d) => [d.votes, d.best])).toEqual(ids.map(() => [null, false]))
  v = await tom.json('POST', `${path}/rsvp`, reply('Tom', 2, 1, 0))
  expect(v.dates?.map((d) => d.best)).toEqual([false, true, false])
  expect(v.dates?.[1]?.votes).toMatchObject({
    yes: [expect.any(String), expect.any(String)],
    maybe: [v.me?.id],
    no: [],
  })

  // Aucune date ne va à Max : il ne vient pas.
  v = await max.json('POST', `${path}/rsvp`, reply('Max', 0, 0, 0))
  expect(v.me).toMatchObject({ answer: 'no', dated: true })

  // Une date ajoutée garde les réponses déjà données et demande la sienne à chacun.
  v = await host.json('PATCH', path, { dates: [span(6), span(7), span(8), span(9)] })
  expect(v.dates?.slice(0, 3).map((d) => d.id)).toEqual(ids)
  v = await tom.json('GET', path)
  expect(v).toMatchObject({ me: { dated: false }, dates: ids.map(() => ({ votes: null })).concat({ votes: null }) })
  v = await host.json('PATCH', path, { dates: [span(6), span(7), span(8)], title: 'Nuit du jeu' })
  expect(v.dates).toHaveLength(3)
  v = await host.json('PATCH', path, { title: 'Nuit' })
  expect(v.dates, 'changer le titre ne ferme pas le vote').toHaveLength(3)

  // L'hôte tranche : chacun garde la réponse donnée pour ce jour-là.
  await tom.text('PUT', `${path}/date`, { dateId: sat }, 403)
  await host.text('PUT', `${path}/date`, { dateId: 'rien' }, 400)
  v = await host.json('PUT', `${path}/date`, { dateId: sat })
  expect(v).toMatchObject({ ...span(7), dates: null })
  const answers = () => Object.fromEntries(v.participants.map((p) => [p.name, p.answer]))
  expect(answers()).toEqual({ Jérémy: 'yes', Léa: 'yes', Tom: 'maybe', Max: 'no' })
  v = await tom.json('GET', path)
  expect(v.address).toBe('12 rue des Lilas')
  await tom.text('POST', `${path}/rsvp`, reply('Tom', 2, 2, 2), 400)
  expect(await lea.text('GET', agenda)).toContain('DTSTART:20400107T190000Z')

  // Il change d'avis : le vendredi exclut Léa, puis le vote rouvre avec les réponses.
  await host.text('PATCH', path, { dates: [span(6), span(7)] })
  v = await host.json('PATCH', path, span(6))
  expect(answers()).toMatchObject({ Léa: 'no', Tom: 'yes' })
  v = await host.json('PATCH', path, { dates: [span(6), span(7)] })
  expect(answers()).toMatchObject({ Léa: 'yes', Tom: 'yes', Max: 'no' })
})

test('la fiche aide à choisir : mots-clés et parties déjà jouées', async () => {
  const [host, tom] = [new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const card = { name: 'Renard', kind: 'ambiance', weight: 'facile', minPlayers: 2, maxPlayers: 8, duration: 20 }
  const game = await host.json<Game>('POST', '/api/games', { ...card, tags: ['bluff', 'roles'] }, 201)
  expect(game.tags).toEqual(['bluff', 'roles'])
  expect(game.rating).toBeUndefined()
  await host.text('POST', '/api/games', { ...card, tags: ['inconnu'] }, 400)
  await host.text('POST', '/api/games', { ...card, tags: ['bluff', 'roles', 'mots', 'des', 'mime'] }, 400)

  const first = await host.json<Evening>('POST', '/api/events', night(), 201)
  await tom.json('POST', `/api/events/${first.slug}/rsvp`, coming('Tom'))
  let v = await host.json<Evening>('PUT', `/api/events/${first.slug}/plays/${game.id}`, { winnerId: null })
  expect(v.played, 'la soirée en cours ne compte pas').toEqual({})

  const second = await host.json<Evening>('POST', '/api/events', night(), 201)
  expect(second.played).toEqual({ [game.id]: 1 })
  // Tom est reconnu par son cookie. Mamie n'était pas là, et ne voit pas les parties des autres.
  v = await tom.json('POST', `/api/events/${second.slug}/rsvp`, coming('Tom'))
  expect(v.played).toEqual({ [game.id]: 1 })
  v = await new Phone().json('POST', `/api/events/${second.slug}/rsvp`, coming('Mamie'))
  expect(v.played).toEqual({})
})

test('un jeu connu arrive avec les lignes de sa fiche de score', async () => {
  const host = new Phone()
  await host.login('hote@example.fr', 'Jérémy')
  await host.addGame('7 wonders', 'strategie', 2, 7, 30)
  await host.addGame('Renard', 'ambiance', 2, 8, 20)
  const v = await host.json<Evening>('POST', '/api/events', night(), 201)
  expect(v.games.find((g) => g.name === '7 wonders')?.scoreLines).toContain('Guildes')
  expect(v.games.find((g) => g.name === 'Renard')).not.toHaveProperty('scoreLines')
})

test('chacun note les points, et l’API fait les totaux', async () => {
  const [host, tom] = [new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const azul = await host.addGame('Azul', 'strategie', 2, 4, 40)
  const renard = await host.addGame('Renard', 'ambiance', 2, 8, 20)
  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  const path = `/api/events/${slug}/scores`
  const unknown = { line: '1', participantId: crypto.randomUUID(), points: 1 }
  await tom.text('PUT', `${path}/${renard.id}`, unknown, 403) // il n'a pas encore répondu
  const { me } = await tom.json<Evening>('POST', `/api/events/${slug}/rsvp`, coming('Tom'))
  const tomId = me?.id ?? ''

  const note = (game: Game, line: string, points: unknown, status = 200) =>
    tom.text('PUT', `${path}/${game.id}`, { line, participantId: tomId, points }, status)
  await note(azul, 'Pendant la partie', 20)
  await note(azul, 'Pendant la partie', 31) // corrigé
  await note(azul, 'Couleurs complètes (10 chacune)', 10)
  await note(renard, '3', -5)
  let v = await host.json<Evening>('GET', `/api/events/${slug}`)
  expect(v.scores[azul.id]?.totals).toEqual({ [tomId]: 41 })
  expect(v.scores[renard.id]).toMatchObject({ lines: ['1', '2', '3', '4'], points: { '3': { [tomId]: -5 } } })

  await note(renard, '3', null)
  v = await host.json<Evening>('GET', `/api/events/${slug}`)
  expect(v.scores[renard.id]?.totals).toEqual({})

  await note(azul, '1', 5, 400)
  await note(renard, '31', 5, 400)
  await note(renard, '1', 1.5, 400)
  await tom.text('PUT', `${path}/${renard.id}`, unknown, 404)
  await tom.text('PUT', `${path}/${crypto.randomUUID()}`, { ...unknown, participantId: tomId }, 404)
  // Le lien seul ne montre pas les scores.
  expect((await new Phone().json<Evening>('GET', `/api/events/${slug}`)).scores).toEqual({})
})

test('un propriétaire écrit les lignes de score de son jeu', async () => {
  const [host, lea, tom] = [new Phone(), new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  await lea.login('lea@example.fr', 'Léa')
  const game = await host.addGame('Azul', 'strategie', 2, 4, 40)
  const path = `/api/collection/${game.id}/score`
  await lea.text('PUT', path, { lines: ['Triche'] }, 404) // elle n'a pas ce jeu
  await host.text('PUT', path, { lines: Array.from({ length: 16 }, (_, i) => `${i}`) }, 400)
  await host.text('PUT', path, { lines: ['Murs', ' Murs '] }, 400)
  await host.text('PUT', path, { lines: ['x'.repeat(61)] }, 400)
  await host.text('PUT', path, { lines: ['Murs (2 chacun)', ' ', 'Bonus'] }, 204)

  // Ses invités les voient, et son texte reste à part.
  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  const v = await tom.json<Evening>('POST', `/api/events/${slug}/rsvp`, coming('Tom'))
  expect(v.games).toMatchObject([{ scoreLines: ['Murs (2 chacun)', 'Bonus'], pitch: '' }])
  await host.text('PUT', `/api/collection/${game.id}/text`, { pitch: 'De beaux carreaux.' }, 204)
  const [mine] = await host.json<OwnedGame[]>('GET', '/api/library')
  expect(mine).toMatchObject({ scoreLines: ['Murs (2 chacun)', 'Bonus'], pitch: 'De beaux carreaux.' })

  await host.text('PUT', path, { lines: [] }, 204)
  const [back] = await host.json<OwnedGame[]>('GET', '/api/library')
  expect(back?.scoreLines, 'les lignes connues reviennent').toContain('Pendant la partie')
})

test('un propriétaire raconte son jeu, et ses invités le lisent', async () => {
  const [host, lea, tom] = [new Phone(), new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  await lea.login('lea@example.fr', 'Léa')
  const game = await host.addGame('Renard', 'ambiance', 2, 8, 20)
  const path = `/api/collection/${game.id}/text`
  const text = { pitch: 'Un voleur est parmi vous.', steps: ['Mens.', 'Vote.'] }
  await lea.text('PUT', path, text, 404) // elle n'a pas ce jeu
  await host.text('PUT', path, { steps: Array(7).fill('x') }, 400)
  await host.text('PUT', path, text, 204)
  expect(await host.json<OwnedGame[]>('GET', '/api/library')).toMatchObject([text])

  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  const v = await tom.json<Evening>('POST', `/api/events/${slug}/rsvp`, coming('Tom'))
  expect(v.games).toMatchObject([text])

  // Léa, hors du groupe, possède la même fiche commune : chacun garde son texte.
  await db.query('UPDATE games SET created_by = NULL WHERE id = $1', [game.id])
  await lea.text('PUT', `/api/collection/${game.id}`, undefined, 204)
  expect(await lea.json<OwnedGame[]>('GET', '/api/library')).toMatchObject([{ pitch: '', steps: [] }])
  await lea.text('PUT', path, { pitch: 'À ma façon.' }, 204)
  expect(await host.json<OwnedGame[]>('GET', '/api/library')).toMatchObject([text])

  await host.text('PUT', path, {}, 204)
  expect(await host.json<OwnedGame[]>('GET', '/api/library')).toMatchObject([{ pitch: '', steps: [] }])
})

test('un invité sans compte apporte ses jeux', async () => {
  const [host, tom, stranger] = [new Phone(), new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const babel = await host.addGame('Babel', 'strategie', 2, 6, 40)
  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  const path = `/api/events/${slug}`
  const common = { kind: 'ambiance', weight: 'facile', minPlayers: 2, maxPlayers: 8 }
  const sheet = (name: string, duration = 30) => ({ ...common, name, duration })

  // Il faut venir, et l'hôte a déjà une collection.
  await tom.text('POST', `${path}/games`, sheet('Skyjo'), 403)
  await tom.text('GET', `${path}/games?q=babel`, undefined, 403)
  await host.text('POST', `${path}/games`, sheet('Skyjo'), 400)

  await tom.json('POST', `${path}/rsvp`, coming('Tom'))
  const skyjo = await tom.json<Game>('POST', `${path}/games`, sheet('Skyjo'), 201)
  const long = await tom.json<Game>('POST', `${path}/games`, sheet('Trop long', 300), 201)
  let v = await tom.json<Evening>('GET', path)
  const me = v.me?.id ?? ''
  expect(v.me?.brings).toEqual([skyjo.id, long.id])
  expect(v.games.map((g) => g.name)).toContain('Trop long')
  expect(v.candidates).toContain(skyjo.id)
  expect(v.candidates).not.toContain(long.id)

  // Tout le monde vote pour ses jeux, et il les porte.
  v = await host.json('PUT', `${path}/votes`, { votes: { [skyjo.id]: 2 } })
  expect(v.owners[skyjo.id]).toEqual([me])
  expect(v.me?.brings).toEqual([])
  expect(v.plan?.bags).toEqual([{ participantId: me, gameIds: [skyjo.id] }])

  // Il retrouve un jeu de la soirée, le possède aussi, puis se ravise.
  expect(await tom.json<Game[]>('GET', `${path}/games?q=bab`)).toMatchObject([{ id: babel.id }])
  await tom.text('PUT', `${path}/collection/${babel.id}`, undefined, 204)
  expect((await tom.json<Evening>('GET', path)).owners[babel.id]).toHaveLength(2)
  await tom.text('DELETE', `${path}/collection/${babel.id}`, undefined, 204)
  await tom.text('DELETE', `${path}/collection/${babel.id}`, undefined, 404)

  // Sa fiche ne sort pas de la soirée.
  expect(await host.json('GET', '/api/games?q=skyjo')).toEqual([])
  const other = await host.json<Evening>('POST', '/api/events', night(), 201)
  await stranger.json('POST', `/api/events/${other.slug}/rsvp`, coming('Zoé'))
  expect(await stranger.json('GET', `/api/events/${other.slug}/games?q=skyjo`)).toEqual([])
  await stranger.text('PUT', `/api/events/${other.slug}/collection/${skyjo.id}`, undefined, 404)

  // S'il ne vient plus, ses jeux partent avec lui.
  await host.json('PATCH', `${path}/participants/${me}`, { answer: 'no' })
  expect((await host.json<Evening>('GET', path)).candidates).not.toContain(skyjo.id)
  await host.json('PATCH', `${path}/participants/${me}`, { answer: 'yes' })

  // Avec un compte, ils rejoignent sa collection et survivent à la soirée.
  await tom.login('tom@example.fr', 'Tom')
  v = await tom.json('GET', path)
  expect(v.me).toMatchObject({ account: true, brings: [] })
  expect(v.owners[skyjo.id]).toEqual([me])
  await host.text('DELETE', path, undefined, 204)
  const mine = await tom.json<OwnedGame[]>('GET', '/api/library')
  expect(mine.map((g) => g.name).sort()).toEqual(['Skyjo', 'Trop long'])
})

test('les fiches d’un invité disparaissent avec la soirée', async () => {
  const [host, tom] = [new Phone(), new Phone()]
  await host.login('hote@example.fr', 'Jérémy')
  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  await tom.json('POST', `/api/events/${slug}/rsvp`, coming('Tom'))
  const body = { name: 'Skyjo', kind: 'ambiance', weight: 'facile', minPlayers: 2, maxPlayers: 8, duration: 30 }
  for (let i = 0; i < 30; i++) await tom.json('POST', `/api/events/${slug}/games`, body, 201)
  await tom.text('POST', `/api/events/${slug}/games`, body, 400) // trente au plus
  await host.text('DELETE', `/api/events/${slug}`, undefined, 204)
  expect((await db.query('SELECT 1 FROM games')).rowCount).toBe(0)
})

test('les fiches déjà importées sont complétées une seule fois', async () => {
  const phone = new Phone()
  await phone.login('a@example.fr', 'Ana')
  const game = await phone.addGame('Ancien', 'ambiance', 2, 8, 20)
  await db.query('UPDATE games SET bgg_id = 42 WHERE id = $1', [game.id])
  let calls = 0
  const bgg = new Bgg('jeton')
  bgg.game = async () => {
    calls++
    return { ...game, tags: ['bluff'], rating: { average: 7.5, voters: 1234 } }
  }
  await completeImports(db, bgg, 0)
  await completeImports(db, bgg, 0)
  expect(calls).toBe(1)
  expect(await phone.json('GET', `/api/games/${game.id}`)).toMatchObject({
    tags: ['bluff'],
    rating: { average: 7.5, voters: 1234 },
  })
})

test('l’aperçu du lien et les pages de l’app', async () => {
  const phone = new Phone()
  await phone.login('a@example.fr', `<b>"Zoé $&`)
  const { slug } = await phone.json<Evening>('POST', '/api/events', night(), 201)
  const visitor = new Phone()
  const page = await visitor.text('GET', `/s/${slug}`)
  expect(page).toContain('property="og:title" content="Soirée jeux chez &#60;b&#62;&#34;Zoé $&#38;"')
  expect(page).toContain(`https://carton.test/s/${slug}/apercu.png`)
  expect(page, 'l’aperçu ne doit pas montrer l’adresse').not.toContain('Lilas')
  const image = await visitor.raw('GET', `/s/${slug}/apercu.png`)
  expect(image.headers.get('Content-Type')).toBe('image/png')
  expect(Buffer.from(await image.arrayBuffer()).readUInt32BE(16)).toBe(1200)

  expect(await visitor.text('GET', '/jeux')).not.toContain('og:title')
  expect(await visitor.text('GET', '/s/inconnu')).not.toContain('og:title')
  await visitor.text('GET', '/api/rien', undefined, 404)
  // L'app installée télécharge /index.html : un 404 l'empêcherait de s'installer.
  await visitor.text('GET', '/index.html')
  await visitor.text('GET', '/assets/absent.js', undefined, 404)
  await visitor.text('GET', '/..%2f..%2f..%2fetc/passwd.txt', undefined, 404)

  const icon = await visitor.raw('GET', '/favicon.svg')
  expect(icon.headers.get('Content-Type')).toBe('image/svg+xml')
  expect(icon.headers.get('X-Content-Type-Options')).toBe('nosniff')
  const again = await visitor.raw('GET', '/favicon.svg', undefined, {
    'If-Modified-Since': icon.headers.get('Last-Modified') ?? '',
  })
  expect(again.status).toBe(304)
})

test('les moteurs lisent les pages publiques, jamais les liens privés', async () => {
  const robot = new Phone()
  const home = await robot.raw('GET', '/')
  expect(home.headers.get('X-Robots-Tag')).toBeNull()
  const html = await home.text()
  expect(html).toContain('<div id="root"><h1>Bienvenue</h1></div>')
  expect(html).toContain('<link rel="canonical" href="https://carton.test/" />')
  expect(html).toContain('"@type":"WebApplication"')
  expect(html.match(/<title>/g)).toHaveLength(1)
  expect(await robot.text('GET', '/comment-ca-marche')).toContain('href="https://carton.test/comment-ca-marche"')

  const sitemap = await robot.text('GET', '/sitemap.xml')
  expect(sitemap.match(/<loc>/g)).toHaveLength(3)
  expect(sitemap).toContain('<loc>https://carton.test/confidentialite</loc>')
  expect(await robot.text('GET', '/llms.txt')).toContain('https://carton.test/comment-ca-marche')
  expect((await robot.raw('GET', '/apercu.png')).headers.get('Content-Type')).toBe('image/png')

  // Interdire /s/ à tous empêcherait de lire « noindex » et casserait l'aperçu WhatsApp.
  const [everyone = '', ai = ''] = (await robot.text('GET', '/robots.txt')).split('\n\n')
  expect(everyone).not.toContain('Disallow')
  expect(ai).toContain('GPTBot')
  expect(ai).toContain('Disallow: /s/')
  expect(ai).toContain('Disallow: /g/')

  const host = new Phone()
  await host.login('a@example.fr', 'Zoé')
  const { slug } = await host.json<Evening>('POST', '/api/events', night(), 201)
  const secret = [`/s/${slug}`, `/s/${slug}/vote`, `/s/${slug}/apercu.png`, `/s/${slug}/agenda.ics`, '/g/abc']
  for (const path of [...secret, '/s/inconnu/apercu.png', '/api/config', '/connexion', '/jeux', '/rien', '/index.html'])
    expect((await robot.raw('GET', path)).headers.get('X-Robots-Tag'), path).toBe('noindex')
  await robot.text('GET', '/pages.json', undefined, 404)

  // Une personne connue ne voit pas passer l'accueil des nouveaux, ni l'app installée.
  expect(await host.text('GET', '/')).not.toContain('Bienvenue')
  expect(await robot.text('GET', '/index.html')).not.toContain('Bienvenue')
})

test('les groupes partagent leurs jeux, et rien ne fuit avant', async () => {
  const [ana, bob, cleo] = [new Phone(), new Phone(), new Phone()]
  await ana.login('a@example.fr', 'Ana')
  await bob.login('b@example.fr', 'Bob')
  await cleo.login('c@example.fr', 'Cléo')
  const game = await ana.addGame('Jeu d’Ana', 'ambiance', 2, 8, 20)

  expect(await bob.json('GET', '/api/library')).toEqual([])
  await bob.text('GET', `/api/games/${game.id}`, undefined, 404)
  await bob.text('GET', '/api/games/pas-un-identifiant', undefined, 404)
  await bob.text('PUT', `/api/collection/${game.id}`, undefined, 404)
  expect(await bob.json('GET', '/api/games?q=ana')).toEqual([])

  const group = await ana.json<Group>('POST', '/api/groups', { name: 'La bande' }, 201)
  expect(group.members).toMatchObject([{ name: 'Ana', games: 1 }])
  const seen = await bob.json('GET', `/api/groups/${group.slug}`)
  expect(seen).toMatchObject({ member: false, count: 1, group: { members: [] } })
  await bob.text('POST', `/api/groups/${group.slug}/join`, undefined, 204)
  expect(await bob.json<OwnedGame[]>('GET', '/api/library')).toMatchObject([{ mine: false, owners: [{ name: 'Ana' }] }])
  expect(await bob.json<Game[]>('GET', '/api/games?q=ana')).toMatchObject([{ id: game.id }])

  // Une soirée de groupe invite ses membres, et eux seuls.
  const input = { ...night(), groupId: group.id }
  await cleo.text('POST', '/api/events', input, 404)
  const v = await ana.json<Evening>('POST', '/api/events', input, 201)
  expect(v.participants.map((p) => p.answer)).toEqual(['yes', 'pending'])

  // Supprimer son compte efface tout.
  await ana.text('DELETE', '/api/me', undefined, 204)
  await bob.text('GET', `/api/events/${v.slug}`, undefined, 404)
  expect(await bob.json('GET', '/api/library')).toEqual([])
})

describe('les demandes douteuses', () => {
  test('sont refusées si elles viennent d’un autre site', async () => {
    const phone = new Phone()
    for (const Origin of ['https://ailleurs.example', 'null'])
      expect((await phone.raw('POST', '/api/auth/logout', undefined, { Origin })).status).toBe(403)
    expect((await phone.raw('POST', '/api/auth/logout', undefined, { Origin: 'https://carton.test' })).status).toBe(204)
  })

  test('sont refusées si elles sont mal formées ou trop grosses', async () => {
    const phone = new Phone()
    await phone.text('POST', '/api/auth/code', '{', 400)
    await phone.text('POST', '/api/auth/code', { email: 'a@example.fr', autre: 1 }, 400)
    await phone.text('POST', '/api/auth/code', { email: 'a'.repeat(70_000) }, 413)
    await phone.login('a@example.fr', 'Ana')
    await phone.text('PATCH', '/api/me', { name: 'A\u0000', color: '#FFC93C' }, 400)
    await phone.text('GET', '/api/bgg/search?q=phare', undefined, 501)
  })
})

test('la démo se relance, mais jamais sur une vraie base', async () => {
  await seedDemo(db)
  await seedDemo(db)
  const phone = new Phone()
  await phone.json('POST', '/api/auth/code', { email: DEMO_EMAIL })
  await phone.json('POST', '/api/auth/verify', { email: DEMO_EMAIL, code: inbox.get(DEMO_EMAIL) })
  const v = await phone.json<Evening>('GET', `/api/events/${DEMO_SLUG}`)
  expect(v.participants).toHaveLength(6)
  expect(v.plan?.slots).toHaveLength(4)
  expect(v.candidates).toHaveLength(8)
  await phone.login('vrai@example.fr', 'Vrai')
  await expect(seedDemo(db)).rejects.toThrow('vrais comptes')
})
