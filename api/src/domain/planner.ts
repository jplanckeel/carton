// Compose le programme d'une soirée et répartit les boîtes. Ni base ni web.
import type { Alternative, Game, Kind, Plan, Slot } from '../types.ts'
import { fits, VOTE } from './rules.ts'

const GAP_MIN = 5 // rangement entre deux parties
const BREAK_MIN = 15 // pause après la deuxième partie
const MARGIN_MIN = 20 // marge gardée pour les règles et les retards
const MAX_SIZE = 6
const DEFAULT_SIZE = 4

/** Ce que le calcul a besoin de savoir d'un jeu. */
export type PlanGame = Pick<Game, 'id' | 'name' | 'kind' | 'minPlayers' | 'maxPlayers' | 'bestPlayers' | 'duration'>

/** Jeu -> participant -> vote. */
export type Votes = ReadonlyMap<string, ReadonlyMap<string, number>>

/** Ce qu'il faut pour composer une soirée. */
export interface PlanInput {
  games: PlanGame[]
  /** Jeu -> participants présents qui le possèdent. */
  owners: ReadonlyMap<string, string[]>
  votes: Votes
  /** Participants présents. */
  present: string[]
  /** Participant -> genres souhaités. */
  moods: ReadonlyMap<string, Kind[]>
  /** Genres souhaités par l'hôte. */
  kinds: Kind[]
  hostId: string
  players: number
  /** Durée totale de la soirée, en minutes. */
  budget: number
  /** Durée maximale d'une partie, 0 = sans limite. */
  maxGame: number
  /** Choix de l'hôte ; vide = automatique. */
  pinned: string[]
}

/**
 * Compose le programme : garde les jeux jouables, privilégie ceux qui font envie
 * sans diviser, remplit la durée, puis limite le nombre de porteurs.
 */
export function buildPlan(input: PlanInput): Plan {
  const { games, dropped } = pick(input)
  return { ...arrange(input, games), dropped }
}

/** Propose des remplaçants pour un jeu du programme. */
export function alternatives(input: PlanInput, replace: string, limit: number): Alternative[] {
  const { games } = pick(input)
  const at = games.findIndex((g) => g.id === replace)
  if (at < 0) return []
  return input.games
    .filter((g) => !games.includes(g) && isPlayable(input, g))
    .map((game) => ({ game, score: score(input, game) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ game }) => {
      const { end } = arrange(input, games.with(at, game))
      const broughtBy = ownersOf(input, game)
      return {
        gameId: game.id,
        end,
        tooLong: end > input.budget,
        atHost: broughtBy.includes(input.hostId),
        broughtBy,
      }
    })
}

const ownersOf = (input: PlanInput, game: PlanGame) => input.owners.get(game.id) ?? []

const isPlayable = (input: PlanInput, game: PlanGame) =>
  ownersOf(input, game).length > 0 &&
  fits(game, input.players) &&
  (input.maxGame === 0 || game.duration <= input.maxGame)

/**
 * Note un jeu : une forte envie compte triple, un refus pèse plus lourd qu'une
 * envie, pour éviter les jeux qui divisent.
 */
function score(input: PlanInput, game: PlanGame): number {
  const votes = input.votes.get(game.id)
  let s = 0
  for (const who of input.present) {
    const vote = votes?.get(who) ?? VOTE.ok
    if (vote === VOTE.love) s += 3
    else if (vote === VOTE.ok) s += input.moods.get(who)?.includes(game.kind) ? 1.5 : 1
    else s -= 4
  }
  s /= Math.max(1, input.present.length)
  if (input.kinds.includes(game.kind)) s += 0.4
  if (game.bestPlayers.includes(input.players)) s += 0.2
  return s
}

function totalMinutes(games: PlanGame[]): number {
  let t = games.reduce((sum, g) => sum + g.duration, 0)
  if (games.length > 1) t += GAP_MIN * (games.length - 1)
  if (games.length > 2) t += BREAK_MIN - GAP_MIN
  return t
}

function pick(input: PlanInput): { games: PlanGame[]; dropped: string[] } {
  const games: PlanGame[] = []
  const dropped: string[] = []
  for (const id of input.pinned) {
    const game = input.games.find((g) => g.id === id)
    if (game && isPlayable(input, game)) games.push(game)
    else dropped.push(id)
  }
  // Si l'hôte a choisi, on ne complète que ce qui a disparu.
  const target = input.pinned.length > 0 ? Math.min(input.pinned.length, MAX_SIZE) : DEFAULT_SIZE

  const ranked = input.games
    .filter((g) => isPlayable(input, g) && !games.includes(g))
    .map((game) => ({ game, score: score(input, game) }))
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score || (a.game.name < b.game.name ? -1 : a.game.name > b.game.name ? 1 : 0))
  for (const { game } of ranked) {
    if (games.length >= target) break
    if (totalMinutes([...games, game]) <= input.budget - MARGIN_MIN) games.push(game)
  }
  return { games, dropped }
}

/**
 * D'abord le jeu le plus court, pour s'échauffer, puis du plus long au plus
 * court. À durée égale l'ordre reçu est gardé : refaire le calcul à partir d'un
 * programme déjà rangé ne doit rien déplacer.
 */
function inOrder(games: PlanGame[]): PlanGame[] {
  const shortest = Math.min(...games.map((g) => g.duration))
  const first = games.findIndex((g) => g.duration === shortest)
  const opener = games[first]
  if (!opener) return []
  return [opener, ...games.toSpliced(first, 1).sort((a, b) => b.duration - a.duration)]
}

/** Ordonne les parties, calcule les horaires et répartit les boîtes. */
function arrange(input: PlanInput, chosen: PlanGame[]): Omit<Plan, 'dropped'> {
  const games = inOrder(chosen)
  const slots: Slot[] = []
  let t = 0
  for (const [i, game] of games.entries()) {
    const breakAfter = i === 1 && games.length > 2
    const end = t + game.duration
    const votes = input.votes.get(game.id)
    const fans = input.present.filter((who) => votes?.get(who) === VOTE.love).length
    slots.push({ gameId: game.id, start: t, end, breakAfter, fans })
    t = end
    if (i < games.length - 1) t += breakAfter ? BREAK_MIN : GAP_MIN
  }
  return { slots, end: t, spare: input.budget - t, ...assign(input, games) }
}

/**
 * Répartit les boîtes : ce que l'hôte possède reste sur place, puis on cherche
 * le plus petit nombre de porteurs et on équilibre leurs sacs.
 */
function assign(input: PlanInput, games: PlanGame[]): Pick<Plan, 'bags' | 'atHost' | 'freeHands'> {
  const atHost = games.filter((g) => ownersOf(input, g).includes(input.hostId)).map((g) => g.id)
  const away = games.filter((g) => !atHost.includes(g.id))
  const guests = input.present.filter((id) => id !== input.hostId)
  const bags = new Map<string, string[]>(fewestCarriers(input, away, guests).map((who) => [who, []]))

  // Les jeux qui n'ont qu'un propriétaire d'abord, pour mieux équilibrer.
  const rarestFirst = away.toSorted((a, b) => ownersOf(input, a).length - ownersOf(input, b).length)
  for (const game of rarestFirst) {
    let lightest: string[] | undefined
    for (const who of guests) {
      const bag = bags.get(who)
      if (!bag || !ownersOf(input, game).includes(who)) continue
      if (!lightest || bag.length < lightest.length) lightest = bag
    }
    lightest?.push(game.id)
  }

  const carries = (who: string) => (bags.get(who)?.length ?? 0) > 0
  return {
    bags: guests.filter(carries).map((who) => ({ participantId: who, gameIds: bags.get(who) ?? [] })),
    atHost,
    freeHands: guests.filter((who) => !carries(who)),
  }
}

/**
 * Le plus petit ensemble d'invités qui possède tous les jeux. Au plus 6 jeux au
 * programme : on parcourt les couvertures par masque.
 */
function fewestCarriers(input: PlanInput, away: PlanGame[], guests: string[]): string[] {
  let best = new Map<number, string[]>([[0, []]]) // jeux couverts -> porteurs
  for (const who of guests) {
    const mask = away.reduce((m, g, i) => (ownersOf(input, g).includes(who) ? m | (1 << i) : m), 0)
    if (mask === 0) continue
    const next = new Map(best)
    for (const [covered, carriers] of best) {
      const current = next.get(covered | mask)
      if (!current || carriers.length + 1 < current.length) next.set(covered | mask, [...carriers, who])
    }
    best = next
  }
  return best.get((1 << away.length) - 1) ?? []
}
