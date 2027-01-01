import { type Context, Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { z } from 'zod'
import { alternatives, buildPlan } from '../domain/planner.ts'
import { ANSWERS, isComing, KINDS, PAWN_COLORS } from '../domain/rules.ts'
import * as events from '../store/events.ts'
import { isMember } from '../store/groups.ts'
import type { Answer, Kind } from '../types.ts'
import {
  checkLength,
  cleanName,
  clientIp,
  GUEST,
  getUser,
  getVisitor,
  hash,
  isOneOf,
  limit,
  newSlug,
  newToken,
  putCookie,
  readBody,
  type Services,
  type Visitor,
} from './context.ts'
import { bad, cancelled, hostOnly, needsReply, notFound } from './errors.ts'
import { findPerson, type Loaded, loadEvening, planInput, viewEvening } from './evening.ts'
import { DAY, HOUR, MINUTE } from './limit.ts'

const MAX_PEOPLE = 40
const MAX_PLAN = 6

const date = z.iso.datetime({ offset: true }).transform((s) => new Date(s))

const eventBody = z.strictObject({
  title: z.string().optional(),
  place: z.string().optional(),
  address: z.string().optional(),
  startsAt: date.optional(),
  endsAt: date.optional(),
  tz: z.string().optional(),
  expectedPlayers: z.int().optional(),
  maxGameMin: z.int().optional(),
  kinds: z.array(z.string()).optional(),
  groupId: z.string().nullish(),
  cancelled: z.boolean().optional(),
})

function isTimeZone(tz: string): boolean {
  if (!/^[A-Za-z]/.test(tz)) return false
  try {
    new Intl.DateTimeFormat('fr-FR', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Vérifie les réglages reçus ; ce qui manque vient de la soirée actuelle. */
function checkSettings(input: z.output<typeof eventBody>, current?: events.EventSettings): events.EventSettings {
  const title = (input.title ?? current?.title ?? '').trim()
  const place = (input.place ?? current?.place ?? '').trim()
  const address = (input.address ?? current?.address ?? '').trim()
  const startsAt = input.startsAt ?? current?.startsAt
  const endsAt = input.endsAt ?? current?.endsAt
  const tz = input.tz ?? current?.tz ?? ''
  const expectedPlayers = input.expectedPlayers ?? current?.expectedPlayers ?? 0
  const maxGameMin = input.maxGameMin ?? current?.maxGameMin ?? 0
  const kinds = input.kinds ?? current?.kinds ?? []

  if (!startsAt || !endsAt) throw bad('Il manque la date ou l’heure.')
  const length = endsAt.getTime() - startsAt.getTime()
  if (length < 30 * MINUTE || length > DAY) throw bad('La soirée doit durer entre 30 minutes et 24 heures.')
  if (expectedPlayers < 2 || expectedPlayers > 20) throw bad('Il faut entre 2 et 20 joueurs.')
  if (maxGameMin < 5 || maxGameMin > 1440) throw bad('Vérifie la durée maximale d’une partie.')
  if (!isTimeZone(tz)) throw bad('Le fuseau horaire est inconnu.')
  if (!areKinds(kinds)) throw bad('Ce genre n’existe pas.')
  checkLength(title, 80, 'Le titre')
  checkLength(place, 60, 'Le lieu')
  checkLength(address, 200, 'L’adresse')
  return {
    title,
    place,
    address,
    startsAt,
    endsAt,
    tz,
    expectedPlayers,
    maxGameMin,
    kinds,
    cancelled: input.cancelled ?? current?.cancelled ?? false,
  }
}

const areKinds = (list: string[]): list is Kind[] => list.every((k) => isOneOf(KINDS, k))

const personBody = z.strictObject({
  name: z.string().default(''),
  color: z.string().default(''),
  answer: z.string().default(''),
  moods: z.array(z.string()).default([]),
})

const addedPersonBody = personBody.extend({
  color: z.string().default(PAWN_COLORS[0]),
  answer: z.string().default('yes'),
})

function checkPerson(input: z.output<typeof personBody>) {
  const name = cleanName(input.name)
  const { answer, color, moods } = input
  if (!isOneOf(ANSWERS, answer)) throw bad('Cette réponse n’existe pas.')
  if (!isOneOf(PAWN_COLORS, color)) throw bad('Cette couleur de pion n’existe pas.')
  if (!areKinds(moods)) throw bad('Cette envie n’existe pas.')
  return { name, answer, color, moods }
}

/** Garde la couleur demandée si personne ne l'a, sinon en donne une libre. */
function freeColor(want: string, people: events.Participant[], except?: string): string {
  const taken = new Set(people.filter((p) => p.id !== except && p.answer !== 'no').map((p) => p.color))
  if (!taken.has(want)) return want
  return PAWN_COLORS.find((color) => !taken.has(color)) ?? want // plus de huit joueurs : les couleurs se répètent
}

export function eventRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  const load = async (c: Context): Promise<Loaded> => {
    const visitor = await getVisitor(c, s)
    return loadEvening(db, await events.eventBySlug(db, c.req.param('slug') ?? ''), visitor)
  }
  const loadAsHost = async (c: Context) => {
    const l = await load(c)
    if (!l.isHost) throw hostOnly()
    return l
  }
  const loadAsGuest = async (c: Context) => {
    const l = await load(c)
    if (!l.me || !isComing(l.me.answer)) throw needsReply()
    if (l.event.cancelled) throw cancelled()
    return { ...l, me: l.me }
  }
  /** Recharge la soirée après un changement. */
  const view = async (event: events.Event, visitor: Visitor) => viewEvening(db, await loadEvening(db, event, visitor))

  app.get('/events', async (c) => {
    const visitor = await getVisitor(c, s)
    if (!visitor.user && !visitor.guest) return c.json([])
    const list = await events.eventsFor(db, visitor.user?.id ?? null, visitor.guest)
    return c.json(await Promise.all(list.map((e) => view(e, visitor))))
  })

  app.post('/events', async (c) => {
    const user = await getUser(c, s)
    if (!user.name) throw bad('Dis-nous d’abord ton prénom dans ton profil.')
    const input = await readBody(c, eventBody)
    const settings = checkSettings(input)
    if (settings.startsAt.getTime() < Date.now() - HOUR) throw bad('Cette date est déjà passée.')
    limit(s, `event:${user.id}`, 30, DAY)
    const groupId = input.groupId ?? null
    if (groupId !== null && !(await isMember(db, groupId, user.id))) throw notFound()
    const event = await events.createEvent(db, { ...settings, slug: newSlug(), groupId }, user)
    return c.json(await view(event, { user, guest: null }), 201)
  })

  app.get('/events/:slug', async (c) => c.json(await viewEvening(db, await load(c))))

  app.patch('/events/:slug', async (c) => {
    const l = await loadAsHost(c)
    const settings = checkSettings(await readBody(c, eventBody), l.event)
    return c.json(await view(await events.updateEvent(db, l.event.id, settings), l.visitor))
  })

  app.delete('/events/:slug', async (c) => {
    const l = await loadAsHost(c)
    await events.deleteEvent(db, l.event.id)
    return c.body(null, 204)
  })

  // La réponse d'un invité. Sans compte, un cookie permet de le reconnaître
  // quand il revient par le même lien.
  app.post('/events/:slug/rsvp', async (c) => {
    const { event, people, me, hostId, visitor } = await load(c)
    if (event.cancelled) throw cancelled()
    const reply = checkPerson(await readBody(c, personBody))
    if (reply.answer === 'pending') throw bad('Choisis une réponse.')
    const color = freeColor(reply.color, people, me?.id)

    if (me) {
      if (me.id === hostId && reply.answer !== 'yes') throw bad('Tu reçois : pour ne plus venir, annule la soirée.')
      await events.updateParticipant(db, { ...reply, id: me.id, color })
      return c.json(await view(event, visitor))
    }

    limit(s, `rsvp:${clientIp(c, s)}`, 40, HOUR)
    if (people.length >= MAX_PEOPLE) throw bad('Cette soirée est complète.')
    if (visitor.user) {
      await events.addParticipant(db, event.id, { ...reply, color, userId: visitor.user.id })
      return c.json(await view(event, visitor))
    }
    const token = getCookie(c, GUEST.name) || newToken()
    const guest = hash(token)
    await events.addParticipant(db, event.id, { ...reply, color, userId: null }, guest)
    putCookie(c, s, GUEST, token)
    return c.json(await view(event, { user: null, guest }))
  })

  // L'hôte ajoute quelqu'un qui n'utilise pas le lien.
  app.post('/events/:slug/participants', async (c) => {
    const { event, people, visitor } = await loadAsHost(c)
    const person = checkPerson(await readBody(c, addedPersonBody))
    if (people.length >= MAX_PEOPLE) throw bad('Cette soirée est complète.')
    await events.addParticipant(db, event.id, { ...person, color: freeColor(person.color, people), userId: null })
    return c.json(await view(event, visitor))
  })

  // L'hôte note un absent (ou son retour).
  app.patch('/events/:slug/participants/:id', async (c) => {
    const l = await loadAsHost(c)
    const { answer } = await readBody(c, z.strictObject({ answer: z.string() }))
    const person = findPerson(l, c.req.param('id'))
    if (!isOneOf<Answer>(ANSWERS, answer) || person.id === l.hostId) throw bad('Cette réponse n’est pas possible.')
    await events.updateParticipant(db, { ...person, answer })
    return c.json(await view(l.event, l.visitor))
  })

  app.delete('/events/:slug/participants/:id', async (c) => {
    const l = await loadAsHost(c)
    const id = c.req.param('id')
    if (id === l.hostId) throw bad('L’hôte ne peut pas être retiré.')
    await events.removeParticipant(db, l.event.id, id)
    return c.json(await view(l.event, l.visitor))
  })

  app.put('/events/:slug/votes', async (c) => {
    const l = await loadAsGuest(c)
    const body = await readBody(c, z.strictObject({ votes: z.record(z.string(), z.int()) }))
    const votes = Object.entries(body.votes)
    if (votes.some(([, v]) => v < 0 || v > 2)) throw bad('Ce vote n’existe pas.')
    if (votes.some(([id]) => !l.owners.has(id))) throw bad('Un des jeux n’est plus proposé. Recharge la page.')
    await events.saveVotes(db, l.me.id, votes)
    return c.json(await view(l.event, l.visitor))
  })

  app.get('/events/:slug/alternatives', async (c) => {
    const l = await loadAsHost(c)
    const found = alternatives(planInput(l), c.req.query('replace') ?? '', 6)
    return c.json({ alternatives: found, games: l.games.filter((g) => found.some((a) => a.gameId === g.id)) })
  })

  // Fixe le programme. Une liste vide revient au programme automatique.
  app.put('/events/:slug/plan', async (c) => {
    const l = await loadAsHost(c)
    const { gameIds } = await readBody(c, z.strictObject({ gameIds: z.array(z.string()) }))
    if (gameIds.length > MAX_PLAN) throw bad('Six jeux au plus.')
    if (gameIds.some((id) => !l.owners.has(id))) throw bad('Un des jeux n’est plus proposé.')
    const planGameIds = gameIds.length > 0 ? gameIds : null
    await events.setPlan(db, l.event.id, planGameIds)
    return c.json(await view({ ...l.event, planGameIds }, l.visitor))
  })

  app.put('/events/:slug/plays/:game', async (c) => {
    const l = await loadAsGuest(c)
    const gameId = c.req.param('game')
    const { winnerId } = await readBody(c, z.strictObject({ winnerId: z.string().nullable().default(null) }))
    if (winnerId !== null) findPerson(l, winnerId)
    if (!l.owners.has(gameId)) throw notFound()
    // À la première partie terminée, le programme se fige : un vote ou une
    // absence de dernière minute ne doit plus mélanger la pile.
    let { planGameIds } = l.event
    if (planGameIds === null) {
      planGameIds = buildPlan(planInput(l)).slots.map((slot) => slot.gameId)
      await events.setPlan(db, l.event.id, planGameIds)
    }
    await events.savePlay(db, l.event.id, gameId, winnerId)
    return c.json(await view({ ...l.event, planGameIds }, l.visitor))
  })

  app.delete('/events/:slug/plays/:game', async (c) => {
    const l = await loadAsGuest(c)
    await events.deletePlay(db, l.event.id, c.req.param('game'))
    return c.json(await view(l.event, l.visitor))
  })

  return app
}
