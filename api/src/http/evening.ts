// Une soirée chargée avec tout ce qu'il faut pour en calculer le programme, et
// ce que chaque personne a le droit d'en voir.
import { buildPlan, type PlanInput } from '../domain/planner.ts'
import { fits, isComing, playerCount, VOTE } from '../domain/rules.ts'
import type { Queryable } from '../store/db.ts'
import * as events from '../store/events.ts'
import type { Evening, Game, Person, Vote } from '../types.ts'
import type { Visitor } from './context.ts'
import { notFound } from './errors.ts'

export interface Loaded {
  event: events.Event
  visitor: Visitor
  people: events.Participant[]
  games: Game[]
  /** Jeu -> participants qui le possèdent. */
  owners: Map<string, string[]>
  votes: Map<string, Map<string, number>>
  /** Le participant qui reçoit. */
  hostId: string
  me: events.Participant | undefined
  isHost: boolean
  players: number
}

export async function loadEvening(db: Queryable, event: events.Event, visitor: Visitor): Promise<Loaded> {
  const [people, { games, owners }, votes, me] = await Promise.all([
    events.participants(db, event.id),
    events.eventGames(db, event.id),
    events.votes(db, event.id),
    events.findParticipant(db, event.id, visitor.user?.id ?? null, visitor.guest),
  ])
  return {
    event,
    visitor,
    people,
    games,
    owners,
    votes,
    me,
    hostId: people.find((p) => p.userId === event.hostId)?.id ?? '',
    isHost: visitor.user?.id === event.hostId,
    players: playerCount(event.expectedPlayers, people),
  }
}

export function findPerson(l: Loaded, id: string): events.Participant {
  const person = l.people.find((p) => p.id === id)
  if (!person) throw notFound()
  return person
}

/**
 * Ne compte que les jeux des personnes qui ont confirmé : on ne demande pas à
 * quelqu'un d'apporter une boîte avant qu'il ait répondu.
 */
export function planInput(l: Loaded): PlanInput {
  const coming = l.people.filter((p) => isComing(p.answer))
  const present = coming.map((p) => p.id)
  return {
    games: l.games,
    owners: new Map([...l.owners].map(([game, by]) => [game, by.filter((who) => present.includes(who))])),
    votes: l.votes,
    present,
    moods: new Map(coming.map((p) => [p.id, p.moods])),
    kinds: l.event.kinds,
    hostId: l.hostId,
    players: l.players,
    budget: Math.trunc((l.event.endsAt.getTime() - l.event.startsAt.getTime()) / 60_000),
    maxGame: l.event.maxGameMin,
    pinned: l.event.planGameIds ?? [],
  }
}

/** Les participants qui ont très envie de chaque jeu. */
function fansByGame(l: Loaded): Record<string, string[]> {
  const fans: Record<string, string[]> = {}
  for (const [game, by] of l.votes) {
    const who = l.people.filter((p) => by.get(p.id) === VOTE.love).map((p) => p.id)
    if (who.length > 0) fans[game] = who
  }
  return fans
}

/** Tout ce que l'app affiche d'une soirée, pour la personne qui la demande. */
export async function viewEvening(db: Queryable, l: Loaded): Promise<Evening> {
  const { event: e, me } = l
  const [hostName, plays, played] = await Promise.all([
    events.hostName(db, e),
    events.plays(db, e.id),
    events.playedBefore(db, e.id, l.visitor.user?.id ?? null, l.visitor.guest),
  ])
  const person = ({ id, name, color, answer, voted, userId }: events.Participant): Person => ({
    id,
    name,
    color,
    answer,
    voted,
    host: id === l.hostId,
    account: userId !== null,
  })
  const invitation: Evening = {
    slug: e.slug,
    title: e.title,
    place: e.place,
    address: '',
    startsAt: e.startsAt.toISOString(),
    endsAt: e.endsAt.toISOString(),
    tz: e.tz,
    expectedPlayers: e.expectedPlayers,
    players: l.players,
    maxGameMin: e.maxGameMin,
    kinds: e.kinds,
    cancelled: e.cancelled,
    hostName,
    isHost: l.isHost,
    me: null,
    participants: l.people.map(person),
    games: [],
    candidates: [],
    owners: {},
    fans: null,
    plan: null,
    pinned: e.planGameIds !== null,
    plays,
    played: {},
  }
  // Quelqu'un qui n'a pas répondu ne voit que l'invitation.
  if (!me) return invitation

  const myVotes: Record<string, Vote> = {}
  for (const [game, by] of l.votes) {
    const vote = by.get(me.id)
    if (vote !== undefined) myVotes[game] = vote as Vote
  }
  const candidates = l.games.filter((g) => fits(g, l.players) && g.duration <= e.maxGameMin).map((g) => g.id)
  const plan = buildPlan(planInput(l))
  // L'avis des autres n'apparaît qu'après son propre vote, pour ne pas l'influencer.
  if (!me.voted) for (const slot of plan.slots) slot.fans = 0

  const needed = new Set([
    ...candidates,
    ...plan.slots.map((slot) => slot.gameId),
    ...plan.dropped,
    ...plays.map((p) => p.gameId),
  ])
  const games = l.games.filter((g) => needed.has(g.id))
  return {
    ...invitation,
    address: isComing(me.answer) || l.isHost ? e.address : '',
    me: { ...person(me), moods: me.moods, votes: myVotes },
    games,
    candidates,
    owners: Object.fromEntries(games.map((g) => [g.id, l.owners.get(g.id) ?? []])),
    fans: me.voted ? fansByGame(l) : null,
    plan,
    played: Object.fromEntries(Object.entries(played).filter(([id]) => needed.has(id))),
  }
}
