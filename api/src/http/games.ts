import { Hono } from 'hono'
import { z } from 'zod'
import { KINDS, MAX_TAGS, TAGS, WEIGHTS } from '../domain/rules.ts'
import * as games from '../store/games.ts'
import type { Game } from '../types.ts'
import { checkLength, getUser, isOneOf, limit, readBody, type Services, tidy } from './context.ts'
import { bad } from './errors.ts'
import { DAY, MINUTE } from './limit.ts'

export const gameBody = z.strictObject({
  name: z.string().default(''),
  pitch: z.string().default(''),
  kind: z.string().default(''),
  weight: z.string().default(''),
  minPlayers: z.int().default(0),
  maxPlayers: z.int().default(0),
  bestPlayers: z.array(z.int().min(1).max(99)).default([]),
  duration: z.int().default(0),
  learn: z.int().default(0),
  minAge: z.int().default(0),
  steps: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  barcode: z.string().default(''),
})

export const importBody = z.strictObject({ bggId: z.int32().positive() })

const textBody = z.strictObject({ pitch: z.string().default(''), steps: z.array(z.string()).default([]) })

const scoreBody = z.strictObject({ lines: z.array(z.string()) })

function checkScore(input: z.output<typeof scoreBody>): string[] {
  const lines = input.lines.map(tidy).filter(Boolean)
  if (lines.length > 15) throw bad('Quinze lignes au plus, pour tenir sur une page.')
  if (new Set(lines).size < lines.length) throw bad('Deux lignes ont le même nom.')
  for (const line of lines) checkLength(line, 60, 'Une ligne')
  return lines
}

function checkText({ pitch, steps }: z.output<typeof textBody>) {
  const text = { pitch: pitch.trim(), steps: steps.map((s) => s.trim()).filter(Boolean) }
  if (text.steps.length > 6) throw bad('Six étapes au plus.')
  checkLength(text.pitch, 200, 'L’accroche')
  checkLength(text.steps.join(''), 800, 'La règle')
  return text
}

export function checkGame(input: z.output<typeof gameBody>): Omit<Game, 'id' | keyof Paint> {
  const g = { ...input, name: tidy(input.name), ...checkText(input) }
  const { kind, weight } = g
  if (!g.name) throw bad('Il manque le nom du jeu.')
  if (g.minPlayers < 1 || g.maxPlayers < g.minPlayers || g.maxPlayers > 99) throw bad('Vérifie le nombre de joueurs.')
  if (g.duration < 1 || g.duration > 1440) throw bad('Vérifie la durée.')
  if (g.learn < 0 || g.learn > 240 || g.minAge < 0 || g.minAge > 99)
    throw bad('Vérifie l’âge et le temps d’explication.')
  if (!isOneOf(KINDS, kind)) throw bad('Choisis un genre.')
  if (!isOneOf(WEIGHTS, weight)) throw bad('Choisis une difficulté.')
  const tags = TAGS.filter((t) => g.tags.includes(t))
  if (tags.length !== g.tags.length || tags.length > MAX_TAGS) throw bad(`Choisis ${MAX_TAGS} mots-clés au plus.`)
  if (g.barcode && !/^\d{8,14}$/.test(g.barcode)) throw bad('Ce code-barres n’est pas valide.')
  if (g.bestPlayers.length > 20) throw bad('La fiche est trop longue.')
  checkLength(g.name, 80, 'Le nom')
  return { ...g, kind, weight, tags, contents: [], imageUrl: '' }
}

type Paint = Pick<Game, 'bg' | 'fg' | 'spine' | 'spineFg'>

// Palettes des boîtes sans image : fond, texte, tranche, texte de la tranche.
const PALETTES: [string, string, string, string][] = [
  ['#7E1D1A', '#FFFFFF', '#E09A14', '#3A0E0C'],
  ['#7B2D6B', '#FFFFFF', '#F6A6B8', '#3F1440'],
  ['#12325C', '#FFFFFF', '#2C6CAB', '#FFFFFF'],
  ['#FFC421', '#231942', '#F2542D', '#231942'],
  ['#F47B20', '#17324D', '#17324D', '#FFF3DC'],
  ['#2B2168', '#FFFFFF', '#E4475B', '#1C0E3B'],
  ['#BFE36B', '#14532D', '#1F6E3A', '#FFFFFF'],
  ['#8FC7F2', '#17305E', '#2559AE', '#FFFFFF'],
  ['#1552A6', '#FFFFFF', '#F2A33A', '#0F2F63'],
  ['#0A5568', '#FFFFFF', '#C93A20', '#FFFFFF'],
  ['#0B4A3C', '#FFFFFF', '#7CC38A', '#0B3A2F'],
]

/** Des couleurs stables, tirées du nom du jeu (empreinte FNV-1a). */
export function paint(name: string): Paint {
  let h = 0x811c9dc5
  for (const byte of Buffer.from(name.toLowerCase())) h = Math.imul(h ^ byte, 0x01000193) >>> 0
  const [bg, fg, spine, spineFg] = PALETTES[h % PALETTES.length] as (typeof PALETTES)[number]
  return { bg, fg, spine, spineFg }
}

export function gameRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  app.get('/library', async (c) => c.json(await games.library(db, (await getUser(c, s)).id)))

  app.get('/games', async (c) => {
    const user = await getUser(c, s)
    return c.json(await games.findGames(db, { user: user.id }, c.req.query('q'), c.req.query('barcode')))
  })

  app.post('/games', async (c) => {
    const user = await getUser(c, s)
    const game = checkGame(await readBody(c, gameBody))
    limit(s, `game:${user.id}`, 200, DAY)
    const created = await games.createGame(db, { ...game, ...paint(game.name) }, { createdBy: user.id, owner: user.id })
    return c.json(created, 201)
  })

  app.get('/games/:id', async (c) => {
    const user = await getUser(c, s)
    return c.json(await games.visibleGame(db, { user: user.id }, c.req.param('id')))
  })

  app.put('/collection/:id', async (c) => {
    const user = await getUser(c, s)
    const game = await games.visibleGame(db, { user: user.id }, c.req.param('id'))
    await games.addToCollection(db, user.id, game.id)
    return c.body(null, 204)
  })

  app.put('/collection/:id/text', async (c) => {
    const user = await getUser(c, s)
    const { pitch, steps } = checkText(await readBody(c, textBody))
    await games.describeGame(db, user.id, c.req.param('id'), pitch, steps)
    return c.body(null, 204)
  })

  app.put('/collection/:id/score', async (c) => {
    const user = await getUser(c, s)
    await games.describeScore(db, user.id, c.req.param('id'), checkScore(await readBody(c, scoreBody)))
    return c.body(null, 204)
  })

  app.delete('/collection/:id', async (c) => {
    const user = await getUser(c, s)
    await games.removeFromCollection(db, user.id, c.req.param('id'))
    return c.body(null, 204)
  })

  app.get('/bgg/search', async (c) => {
    const user = await getUser(c, s)
    const q = c.req.query('q')?.trim() ?? ''
    if (q.length < 3) throw bad('Écris au moins trois lettres.')
    limit(s, `bgg:${user.id}`, 30, 5 * MINUTE)
    return c.json(await s.bgg.search(q))
  })

  app.post('/bgg/import', async (c) => {
    const user = await getUser(c, s)
    const { bggId } = await readBody(c, importBody)
    const known = await games.gameByBgg(db, bggId)
    if (known) {
      await games.addToCollection(db, user.id, known.id)
      return c.json(known)
    }
    limit(s, `bgg:${user.id}`, 30, 5 * MINUTE)
    const game = await s.bgg.game(bggId)
    return c.json(await games.createGame(db, { ...game, ...paint(game.name) }, { owner: user.id }), 201)
  })

  return app
}
