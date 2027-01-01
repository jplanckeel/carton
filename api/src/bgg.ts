// Importe les fiches de jeux depuis BoardGameGeek.
//
// L'API demande une application déclarée et un jeton, à créer sur
// https://boardgamegeek.com/applications. L'usage gratuit est réservé aux
// projets non commerciaux, et le logo « Powered by BGG » doit être affiché.
import { decodeHTML } from 'entities'
import { XMLParser } from 'fast-xml-parser'
import { MAX_TAGS } from './domain/rules.ts'
import { NotFoundError } from './store/db.ts'
import type { BggHit, Game, Kind, Tag, Weight } from './types.ts'

/** Aucun jeton n'est configuré. */
export class BggDisabledError extends Error {}
/** BoardGameGeek demande de patienter. */
export class BggBusyError extends Error {}

/** Une fiche importée : sans identifiant ni couleurs, que Carton ajoute. */
export type ImportedGame = Omit<Game, 'id' | 'bg' | 'fg' | 'spine' | 'spineFg'>

const CACHE_TTL = 24 * 3600_000
const TIMEOUT = 15_000
const LEARN: Record<Weight, number> = { facile: 5, moyen: 15, costaud: 30 }

interface Value {
  value?: string
}

interface Thing {
  id: string
  image?: string
  name?: (Value & { type?: string })[]
  description?: string
  minplayers?: Value
  maxplayers?: Value
  playingtime?: Value
  minage?: Value
  poll?: {
    name?: string
    results?: { numplayers?: string; result?: (Value & { numvotes?: string })[] }[]
  }[]
  link?: (Value & { type?: string })[]
  statistics?: { ratings?: { average?: Value; usersrated?: Value; averageweight?: Value } }
}

interface Found {
  id: string
  name?: Value[]
  yearpublished?: Value
}

const LISTS = new Set(['item', 'name', 'poll', 'results', 'result', 'link'])

// Les entités sont décodées ici, à la lecture de chaque texte : leurs
// descriptions sont encodées deux fois.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  isArray: (tag, _path, _leaf, isAttribute) => !isAttribute && LISTS.has(tag),
})

const text = (raw = '') => decodeHTML(raw).trim()
const int = (v?: Value) => Number.parseInt(v?.value ?? '', 10) || 0

export class Bgg {
  readonly #token: string
  readonly #baseUrl: string
  readonly #cache = new Map<string, { body: string; at: number }>()
  #queue: Promise<unknown> = Promise.resolve()

  constructor(token: string, baseUrl = 'https://boardgamegeek.com') {
    this.#token = token
    this.#baseUrl = baseUrl
  }

  /** L'import est-il disponible ? */
  get enabled() {
    return this.#token !== ''
  }

  /** Cherche un jeu par son nom. */
  async search(q: string): Promise<BggHit[]> {
    const items = await this.#items<Found>(`/xmlapi2/search?${new URLSearchParams({ query: q, type: 'boardgame' })}`)
    const wanted = q.toLowerCase()
    // Les noms les plus proches de la recherche d'abord.
    const rank = ({ name }: BggHit) => {
      const n = name.toLowerCase()
      return n === wanted ? 0 : n.startsWith(wanted) ? 1 : 2
    }
    return items
      .map((it) => ({ bggId: Number(it.id), name: text(it.name?.[0]?.value), year: int(it.yearpublished) }))
      .sort((a, b) => rank(a) - rank(b) || b.year - a.year)
      .slice(0, 20)
  }

  /** Récupère la fiche d'un jeu. */
  async game(id: number): Promise<ImportedGame> {
    const [thing] = await this.#items<Thing>(`/xmlapi2/thing?id=${id}&stats=1`)
    if (!thing) throw new NotFoundError()
    return toGame(thing)
  }

  async #items<T>(path: string): Promise<T[]> {
    if (!this.enabled) throw new BggDisabledError()
    // BoardGameGeek demande de garder les réponses et de limiter les appels :
    // une requête à la fois, et un jour de cache.
    const turn = this.#queue.then(() => this.#fetch(path))
    this.#queue = turn.catch(() => {})
    const doc = parser.parse(await turn)
    return doc.items?.item ?? []
  }

  async #fetch(path: string): Promise<string> {
    const hit = this.#cache.get(path)
    if (hit && Date.now() - hit.at < CACHE_TTL) return hit.body
    const res = await fetch(this.#baseUrl + path, {
      headers: { Authorization: `Bearer ${this.#token}` },
      signal: AbortSignal.timeout(TIMEOUT),
    })
    if (res.status === 202 || res.status === 429 || res.status >= 500) {
      await res.body?.cancel()
      throw new BggBusyError()
    }
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`BoardGameGeek a répondu ${res.status}`)
    }
    const body = await res.text()
    if (this.#cache.size > 2000) this.#cache.clear()
    this.#cache.set(path, { body, at: Date.now() })
    return body
  }
}

function toGame(t: Thing): ImportedGame {
  const weight = weightOf(t)
  const minPlayers = Math.max(1, int(t.minplayers))
  const name = t.name?.find((n) => n.type === 'primary') ?? t.name?.[0]
  return {
    bggId: Number(t.id),
    name: text(name?.value),
    pitch: firstSentence(t.description ?? ''),
    kind: kindOf(t),
    weight,
    minPlayers,
    maxPlayers: Math.max(minPlayers, int(t.maxplayers)),
    bestPlayers: bestPlayers(t),
    duration: Math.max(5, int(t.playingtime)),
    learn: LEARN[weight],
    minAge: int(t.minage),
    steps: [],
    contents: [],
    tags: tagsOf(t),
    rating: {
      average: Number(t.statistics?.ratings?.average?.value) || 0,
      voters: int(t.statistics?.ratings?.usersrated),
    },
    imageUrl: text(t.image),
  }
}

function weightOf(t: Thing): Weight {
  const w = Number(t.statistics?.ratings?.averageweight?.value)
  return w >= 3 ? 'costaud' : w >= 2 ? 'moyen' : 'facile'
}

function kindOf(t: Thing): Kind {
  const has = (type: string, ...values: string[]) =>
    (t.link ?? []).some((l) => l.type === type && values.includes(text(l.value)))
  if (has('boardgamemechanic', 'Cooperative Game')) return 'cooperatif'
  if (has('boardgamecategory', 'Party Game', 'Humor') || has('boardgamesubdomain', 'Party Games')) return 'ambiance'
  return 'strategie'
}

// Nos mots-clés, du plus parlant au moins parlant, et les catégories ou
// mécaniques de BoardGameGeek qui y mènent.
const TAG_SOURCES: [Tag, string[]][] = [
  ['roles', ['Hidden Roles', 'Traitor Game']],
  ['bluff', ['Bluffing', 'Betting and Bluffing']],
  ['enquete', ['Deduction', 'Murder / Mystery']],
  ['mots', ['Word Game']],
  ['dessin', ['Line Drawing']],
  ['mime', ['Acting']],
  ['questions', ['Trivia']],
  ['adresse', ['Action / Dexterity', 'Flicking', 'Stacking and Balancing']],
  ['rapidite', ['Real-time', 'Real-Time', 'Speed Matching']],
  ['memoire', ['Memory']],
  ['negociation', ['Negotiation']],
  ['encheres', ['Auction / Bidding']],
  ['equipes', ['Team-Based Game']],
  ['elimination', ['Player Elimination']],
  ['des', ['Dice', 'Dice Rolling']],
  ['construction', ['City Building', 'Territory Building', 'Tile Placement']],
]

function tagsOf(t: Thing): Tag[] {
  const labels = new Set(
    (t.link ?? [])
      .filter((l) => l.type === 'boardgamecategory' || l.type === 'boardgamemechanic')
      .map((l) => text(l.value)),
  )
  return TAG_SOURCES.filter(([, from]) => from.some((label) => labels.has(label)))
    .map(([tag]) => tag)
    .slice(0, MAX_TAGS)
}

/** Les nombres de joueurs jugés idéaux par la communauté. */
function bestPlayers(t: Thing): number[] {
  const results = (t.poll ?? []).filter((p) => p.name === 'suggested_numplayers').flatMap((p) => p.results ?? [])
  return results
    .filter((r) => /^\d+$/.test(r.numplayers ?? '')) // écarte « 6+ »
    .filter((r) => {
      const votes = (value: string) => Number(r.result?.find((v) => v.value === value)?.numvotes ?? 0)
      const best = votes('Best')
      return best > 0 && best >= votes('Recommended') && best > votes('Not Recommended')
    })
    .map((r) => Number(r.numplayers))
}

function firstSentence(raw: string): string {
  const all = decodeHTML(decodeHTML(decodeHTML(raw)))
    .replace(/\s+/g, ' ')
    .trim()
  const end = all.indexOf('. ')
  const sentence = [...(end > 0 ? all.slice(0, end + 1) : all)]
  return sentence.length > 180 ? `${sentence.slice(0, 177).join('').trim()}…` : sentence.join('')
}
