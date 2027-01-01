import { type Context, Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { z } from 'zod'
import { alternatives, buildPlan } from '../domain/planner.ts'
import { ANSWERS, isComing, KINDS, PAWN_COLORS } from '../domain/rules.ts'
import { MAX_ROUNDS } from '../domain/scores.ts'
import { transaction } from '../store/db.ts'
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
const MAX_DATES = 8

const date = z.iso.datetime({ offset: true }).transform((s) => new Date(s))

const eventBody = z.strictObject({
  title: z.string().optional(),
  place: z.string().optional(),
  address: z.string().optional(),
  startsAt: date.optional(),
  endsAt: date.optional(),
  dates: z.array(z.strictObject({ startsAt: date, endsAt: date })).optional(),
  tz: z.string().optional(),
  expectedPlayers: z.int().optional(),
  maxGameMin: z.int().optional(),
  kinds: z.array(z.string()).optional(),
  groupId: z.string().nullish(),
  cancelled: z.boolean().optional(),
})

const markBody = z.strictObject({
  line: z.string(),
  participantId: z.string(),
  points: z.int().min(-99_999).max(99_999).nullable(),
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

/** Les dates soumises au vote, de la plus proche à la plus lointaine. */
function checkDates(input: z.output<typeof eventBody>): events.Dates {
  if (!input.dates) return input.startsAt || input.endsAt ? null : undefined
  const dates = [...input.dates].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  if (dates.length < 2 || dates.length > MAX_DATES) throw bad(`Propose entre 2 et ${MAX_DATES} dates.`)
  if (dates.some((d, i) => d.startsAt.getTime() === dates[i + 1]?.startsAt.getTime()))
    throw bad('Tu proposes deux fois la même date.')
  for (const d of dates) checkSpan(d)
  return dates
}

function checkSpan({ startsAt, endsAt }: events.DateChoice) {
  const length = endsAt.getTime() - startsAt.getTime()
  if (length < 30 * MINUTE || length > DAY) throw bad('La soirée doit durer entre 30 minutes et 24 heures.')
}

const isPast = (d: Date) => d.getTime() < Date.now() - HOUR

/** Vérifie les réglages reçus ; ce qui manque vient de la soirée actuelle. */
function checkSettings(
  input: z.output<typeof eventBody>,
  current?: events.EventSettings,
  first?: events.DateChoice,
): events.EventSettings {
  const title = (input.title ?? current?.title ?? '').trim()
  const place = (input.place ?? current?.place ?? '').trim()
  const address = (input.address ?? current?.address ?? '').trim()
  const startsAt = first?.startsAt ?? input.startsAt ?? current?.startsAt
  const endsAt = first?.endsAt ?? input.endsAt ?? current?.endsAt
  const tz = input.tz ?? current?.tz ?? ''
  const expectedPlayers = input.expectedPlayers ?? current?.expectedPlayers ?? 0
  const maxGameMin = input.maxGameMin ?? current?.maxGameMin ?? 0
  const kinds = input.kinds ?? current?.kinds ?? []

  if (!startsAt || !endsAt) throw bad('Il manque la date ou l’heure.')
  checkSpan({ startsAt, endsAt })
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

const replyBody = personBody.extend({ dates: z.record(z.string(), z.int()).default({}) })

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

/** Vérifie les réponses sur les dates : il en faut une pour chaque date proposée. */
function checkDateVotes(l: Loaded, answer: Answer, input: Record<string, number>): [dateId: string, value: number][] {
  const votes = Object.entries(input)
  if (votes.length > 0 && !l.event.pickingDate) throw bad('La date vient d’être choisie. Recharge la page.')
  if (votes.some(([, v]) => v < 0 || v > 2)) throw bad('Cette réponse n’existe pas.')
  if (votes.some(([id]) => !l.dates.some((d) => d.id === id)))
    throw bad('Une des dates n’est plus proposée. Recharge la page.')
  if (answer === 'no' || l.isHost) return []
  if (votes.length < l.dates.length) throw bad('Réponds pour chaque date proposée.')
  return votes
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
    const dates = checkDates(input)
    const settings = checkSettings(input, undefined, dates?.[0])
    if (isPast(settings.startsAt)) throw bad('Cette date est déjà passée.')
    limit(s, `event:${user.id}`, 30, DAY)
    const groupId = input.groupId ?? null
    if (groupId !== null && !(await isMember(db, groupId, user.id))) throw notFound()
    const event = await events.createEvent(db, { ...settings, slug: newSlug(), groupId }, user, dates)
    return c.json(await view(event, { user, guest: null }), 201)
  })

  app.get('/events/:slug', async (c) => c.json(await viewEvening(db, await load(c))))

  app.patch('/events/:slug', async (c) => {
    const l = await loadAsHost(c)
    const input = await readBody(c, eventBody)
    const dates = checkDates(input)
    const settings = checkSettings(input, l.event, dates?.[0])
    return c.json(await view(await events.updateEvent(db, l.event, settings, dates), l.visitor))
  })

  // L'hôte retient une des dates proposées : le vote se ferme.
  app.put('/events/:slug/date', async (c) => {
    const l = await loadAsHost(c)
    const { dateId } = await readBody(c, z.strictObject({ dateId: z.string() }))
    const choice = l.dates.find((d) => d.id === dateId)
    if (l.event.cancelled) throw cancelled()
    if (!choice) throw bad('Cette date n’est plus proposée. Recharge la page.')
    if (isPast(choice.startsAt)) throw bad('Cette date est déjà passée.')
    const settings = { ...l.event, startsAt: choice.startsAt, endsAt: choice.endsAt }
    return c.json(await view(await events.updateEvent(db, l.event, settings, null), l.visitor))
  })

  app.delete('/events/:slug', async (c) => {
    const l = await loadAsHost(c)
    await events.deleteEvent(db, l.event.id)
    return c.body(null, 204)
  })

  // La réponse d'un invité. Sans compte, un cookie permet de le reconnaître
  // quand il revient par le même lien.
  app.post('/events/:slug/rsvp', async (c) => {
    const l = await load(c)
    const { event, people, me, hostId, visitor } = l
    if (event.cancelled) throw cancelled()
    const body = await readBody(c, replyBody)
    const reply = checkPerson(body)
    if (reply.answer === 'pending') throw bad('Choisis une réponse.')
    const dateVotes = checkDateVotes(l, reply.answer, body.dates)
    // Aucune date ne convient : la personne ne vient pas, et l'hôte sait pourquoi.
    if (dateVotes.length > 0 && dateVotes.every(([, v]) => v === 0)) reply.answer = 'no'
    const color = freeColor(reply.color, people, me?.id)
    const add = (who: Pick<Visitor, 'guest'> & { userId: string | null }) =>
      transaction(db, async (tx) => {
        const id = await events.addParticipant(tx, event.id, { ...reply, color, userId: who.userId }, who.guest)
        await events.saveDateVotes(tx, id, dateVotes)
      })

    if (me) {
      if (me.id === hostId && reply.answer !== 'yes') throw bad('Tu reçois : pour ne plus venir, annule la soirée.')
      await transaction(db, async (tx) => {
        await events.updateParticipant(tx, { ...reply, id: me.id, color })
        // Une date déjà fixée garde les réponses du vote, sauf pour qui ne vient plus.
        if (event.pickingDate || reply.answer === 'no') await events.saveDateVotes(tx, me.id, dateVotes)
      })
      return c.json(await view(event, visitor))
    }

    limit(s, `rsvp:${clientIp(c, s)}`, 40, HOUR)
    if (people.length >= MAX_PEOPLE) throw bad('Cette soirée est complète.')
    if (visitor.user) {
      await add({ userId: visitor.user.id, guest: null })
      return c.json(await view(event, visitor))
    }
    const token = getCookie(c, GUEST.name) || newToken()
    const guest = hash(token)
    await add({ userId: null, guest })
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
    if (l.event.pickingDate) throw bad('Choisissez d’abord la date de la soirée.')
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

  // Une case de la feuille de score. Chacun peut noter pour les autres, comme sur le papier.
  app.put('/events/:slug/scores/:game', async (c) => {
    const l = await loadAsGuest(c)
    if (l.event.pickingDate) throw bad('Choisissez d’abord la date de la soirée.')
    const game = l.games.find((g) => g.id === c.req.param('game'))
    if (!game) throw notFound()
    const mark = await readBody(c, markBody)
    findPerson(l, mark.participantId)
    const known =
      game.scoreLines?.includes(mark.line) ?? (/^[1-9]\d?$/.test(mark.line) && Number(mark.line) <= MAX_ROUNDS)
    if (!known) throw bad('Cette ligne n’est plus sur la fiche. Recharge la page.')
    await events.saveMark(db, l.event.id, { ...mark, gameId: game.id })
    return c.json(await view(l.event, l.visitor))
  })

  app.delete('/events/:slug/plays/:game', async (c) => {
    const l = await loadAsGuest(c)
    await events.deletePlay(db, l.event.id, c.req.param('game'))
    return c.json(await view(l.event, l.visitor))
  })

  return app
}
