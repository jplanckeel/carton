import { expect, test } from 'vitest'
import { alternatives, buildPlan, type PlanGame, type PlanInput } from '../src/domain/planner.ts'
import { fits, playerCount } from '../src/domain/rules.ts'
import type { Kind, Plan } from '../src/types.ts'

const g = (id: string, kind: Kind, minPlayers: number, maxPlayers: number, duration: number): PlanGame => ({
  id,
  name: id,
  kind,
  minPlayers,
  maxPlayers,
  duration,
  bestPlayers: [],
})

const input = (over: Partial<PlanInput>): PlanInput => ({
  games: [],
  owners: new Map(),
  votes: new Map(),
  present: [],
  moods: new Map(),
  kinds: [],
  hostId: 'h',
  players: 4,
  budget: 240,
  maxGame: 0,
  pinned: [],
  ...over,
})

const votes = (by: Record<string, Record<string, number>>) =>
  new Map(Object.entries(by).map(([game, v]) => [game, new Map(Object.entries(v))]))

// La soirée de la maquette : six personnes, chez l'hôte.
const VOTES = {
  virage: { hote: 2, ines: 2, karim: 2, lea: 2, tom: 2 },
  babel: { hote: 2, ines: 2, lea: 2, maud: 2 },
  songes: { karim: 2, tom: 2, maud: 2 },
  'pele-mele': { ines: 2, karim: 2 },
  kraken: { ines: 2, tom: 0 },
  phare: { lea: 2 },
}
const OWNERS = {
  virage: ['lea'],
  babel: ['hote'],
  songes: ['karim', 'maud'],
  'pele-mele': ['karim'],
  kraken: ['ines'],
  phare: ['ines'],
  faience: ['hote'],
  ganymede: ['lea'],
}
const evening = (over: Partial<PlanInput> = {}) =>
  input({
    hostId: 'hote',
    players: 6,
    budget: 210,
    maxGame: 60,
    present: ['hote', 'ines', 'karim', 'lea', 'tom', 'maud'],
    games: [
      g('virage', 'strategie', 1, 6, 60),
      g('babel', 'strategie', 3, 7, 40),
      g('songes', 'ambiance', 3, 6, 30),
      g('pele-mele', 'ambiance', 3, 8, 20),
      g('kraken', 'ambiance', 2, 6, 30),
      g('phare', 'cooperatif', 2, 7, 45),
      g('faience', 'strategie', 2, 4, 45),
      g('ganymede', 'strategie', 1, 5, 120),
    ],
    owners: new Map(Object.entries(OWNERS)),
    votes: votes(VOTES),
    ...over,
  })

const order = (p: Plan) => p.slots.map((s) => s.gameId)
const bags = (p: Plan) => Object.fromEntries(p.bags.map((b) => [b.participantId, b.gameIds.toSorted()]))

test('compose la soirée de la maquette', () => {
  const p = buildPlan(evening())
  expect(order(p)).toEqual(['pele-mele', 'virage', 'babel', 'songes'])
  expect(p).toMatchObject({ end: 175, spare: 35, atHost: ['babel'], freeHands: ['ines', 'tom', 'maud'] })
  // La pause suit la deuxième partie.
  expect(p.slots[1]?.breakAfter).toBe(true)
  expect(p.slots[2]?.start).toBe(100)
  expect(bags(p)).toEqual({ karim: ['pele-mele', 'songes'], lea: ['virage'] })
})

test('remplace le jeu d’une personne absente', () => {
  const { virage, ganymede, ...owners } = OWNERS
  const p = buildPlan(
    evening({
      players: 5,
      present: ['hote', 'ines', 'karim', 'tom', 'maud'],
      owners: new Map(Object.entries(owners)),
      pinned: ['pele-mele', 'virage', 'babel', 'songes'],
    }),
  )
  expect(order(p)).toHaveLength(4)
  expect(order(p)).not.toContain('virage')
  expect(p.dropped).toEqual(['virage'])
})

test('respecte le nombre de joueurs, la durée et les refus', () => {
  const base = evening()
  for (const slot of buildPlan(base).slots) {
    const game = base.games.find((x) => x.id === slot.gameId)
    expect(game && fits(game, 6) && game.duration <= 60).toBe(true)
  }
  expect(buildPlan(evening({ budget: 70 })).end).toBeLessThanOrEqual(50)
  const refused = { hote: 0, ines: 0, lea: 0, karim: 0, tom: 0, maud: 0 }
  expect(order(buildPlan(evening({ budget: 400, votes: votes({ ...VOTES, babel: refused }) })))).not.toContain('babel')
})

test('une seule personne porte tout si elle possède tout', () => {
  const p = buildPlan(
    input({
      budget: 300,
      present: ['h', 'a', 'b', 'c'],
      games: ['x', 'y', 'z'].map((id) => g(id, 'ambiance', 2, 6, 30)),
      owners: new Map(Object.entries({ x: ['a', 'c'], y: ['b', 'c'], z: ['c'] })),
    }),
  )
  expect(bags(p)).toEqual({ c: ['x', 'y', 'z'] })
})

test('propose des remplaçants jouables, le plus désiré d’abord', () => {
  const ids = alternatives(evening(), 'virage', 10).map((a) => a.gameId)
  expect(ids[0]).toBe('phare')
  // Ne se jouent pas à 6.
  expect(ids).not.toContain('faience')
  expect(ids).not.toContain('ganymede')
  expect(alternatives(evening(), 'inconnu', 3)).toEqual([])
})

test('sans jeu, le programme est vide', () => {
  expect(buildPlan(input({ present: ['h'], players: 1, budget: 200 }))).toEqual({
    slots: [],
    end: 0,
    spare: 200,
    bags: [],
    atHost: [],
    freeHands: [],
    dropped: [],
  })
})

// Le programme se fige à la première partie : le recalculer à partir de
// lui-même doit donner exactement le même ordre, même à durées égales.
test('figer le programme ne change pas l’ordre', () => {
  const games = Object.entries({ renard: 20, phare: 45, babel: 45, pele: 20 }).map(([id, duration]) =>
    g(id, 'ambiance', 2, 8, duration),
  )
  const base = input({ present: ['a'], hostId: 'a', games, owners: new Map(games.map((x) => [x.id, ['a']])) })
  const first = buildPlan(base)
  expect(buildPlan({ ...base, pinned: order(first) }).slots).toEqual(first.slots)
})

test('estime le nombre de joueurs', () => {
  const people = (...answers: ('yes' | 'maybe' | 'pending' | 'no')[]) => answers.map((answer) => ({ answer }))
  expect(playerCount(6, people('yes', 'yes', 'maybe', 'pending'))).toBe(6) // réponses manquantes
  expect(playerCount(6, people('no', 'yes', 'maybe', 'pending'))).toBe(5) // un absent
  expect(playerCount(2, people('yes', 'yes', 'yes'))).toBe(3) // plus de monde que prévu
})
