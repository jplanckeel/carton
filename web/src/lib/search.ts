import { flat, KINDS, kindLabel, minutes, TAGS, tagLabel, WEIGHTS, weightLabel } from './text'
import type { OwnedGame } from './types'

/** Les filtres, nommés comme dans l'adresse de la page. */
export type FilterKey = 'joueurs' | 'duree' | 'genre' | 'difficulte' | 'age' | 'chez' | 'motcle'

export interface Filter {
  key: FilterKey
  value: string
}

/** La valeur de « chez » pour ses propres jeux. Un ami, c'est son identifiant. */
export const ME = 'moi'

const isNumber = (v: string) => /^[1-9]\d{0,3}$/.test(v)
const among = (options: readonly { id: string }[]) => (v: string) => options.some((o) => o.id === v)

interface FilterRule {
  /** Plusieurs valeurs possibles : un jeu doit en avoir au moins une. */
  many?: boolean
  valid: (value: string) => boolean
  ok: (g: OwnedGame, value: string) => boolean
  /** Comment le dire dans la recherche, pour qu'elle le comprenne à nouveau. */
  words: (value: string) => string
}

const KIND_WORDS: Record<string, string> = { ambiance: 'rigolo', strategie: 'stratégie', cooperatif: 'en équipe' }

const RULES: Record<FilterKey, FilterRule> = {
  joueurs: {
    valid: isNumber,
    ok: (g, v) => g.minPlayers <= Number(v) && g.maxPlayers >= Number(v),
    words: (v) => `à ${v}`,
  },
  duree: { valid: isNumber, ok: (g, v) => g.duration <= Number(v), words: (v) => minutes(Number(v)) },
  genre: { many: true, valid: among(KINDS), ok: (g, v) => g.kind === v, words: (v) => KIND_WORDS[v] ?? v },
  difficulte: { many: true, valid: among(WEIGHTS), ok: (g, v) => g.weight === v, words: (v) => v },
  // Un âge à zéro veut dire qu'on ne le connaît pas.
  age: { valid: isNumber, ok: (g, v) => g.minAge > 0 && g.minAge <= Number(v), words: (v) => `${v} ans` },
  chez: {
    many: true,
    valid: Boolean,
    ok: (g, v) => (v === ME ? g.mine : g.owners.some((o) => o.userId === v)),
    words: () => 'chez moi',
  },
  motcle: { many: true, valid: among(TAGS), ok: (g, v) => g.tags.some((t) => t === v), words: (v) => v },
}
const KEYS = Object.keys(RULES) as FilterKey[]

const same = (a: Filter, b: Filter) => a.key === b.key && a.value === b.value

const NUMBERS: Record<string, number> = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8 }
const IGNORED = new Set(
  'un une des les du de la le et ou on est sera jeu jeux pour avec qui pas max moins que veux cherche quelque chose truc'.split(
    ' ',
  ),
)

/**
 * Comprend des phrases comme « rigolo à 6 en 30 min » ou « stratégie à 4 ».
 * Ce qui n'est pas un critère sert à chercher dans le nom et les mots-clés.
 */
export function understand(query: string): { filters: Filter[]; words: string[] } {
  const filters: Filter[] = []
  let rest = flat(query)
  const eat = (re: RegExp) => {
    const m = rest.match(re)
    if (m) rest = rest.replace(m[0], ' ')
    return m
  }
  const add = (key: FilterKey, value: string | number) => {
    if (RULES[key].valid(String(value))) filters.push({ key, value: String(value) })
  }

  let m = eat(/(\d+)\s*h(?:eures?)?\s*(\d{2})?\b/)
  let limit = m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 0
  if (!limit) {
    m = eat(/(\d+)\s*min\w*/)
    limit = m ? Number(m[1]) : 0
  }
  if (limit) add('duree', limit)
  else if (eat(/\b(court|courte|rapide|vite)\b/)) add('duree', 30)

  // L'âge avant les joueurs : « 8 ans » ne veut pas dire « à 8 ».
  m = eat(/\b(?:des |a partir de )?(\d{1,2})\s*ans?\b/)
  if (m) add('age', Number(m[1]))
  else if (eat(/\b(enfants?|petits?)\b/)) add('age', 8)

  m = eat(
    /\b(?:a |pour |on est |on sera )?(\d{1,2}|deux|trois|quatre|cinq|six|sept|huit)\b(?:\s*(?:joueurs?|personnes?))?/,
  )
  if (m) add('joueurs', NUMBERS[m[1] as string] ?? Number(m[1]))

  const word = (re: RegExp, key: FilterKey, value: string) => {
    if (eat(re)) add(key, value)
  }
  word(/\b(rigol\w*|drole|marrant|ambiance|fun)\b/, 'genre', 'ambiance')
  word(/\b(strateg\w*|reflech\w*|cerebral)\b/, 'genre', 'strategie')
  word(/\b(en equipe|equipe|coop\w*|ensemble)\b/, 'genre', 'cooperatif')
  word(/\b(facile|simple|debutants?)\b/, 'difficulte', 'facile')
  word(/\bmoyen\b/, 'difficulte', 'moyen')
  word(/\b(costaud|difficile|experts?)\b/, 'difficulte', 'costaud')
  word(/\b(chez moi|a moi)\b/, 'chez', ME)

  const words = rest.split(/[\s,.!?]+/).filter((w) => w.length > 2 && !IGNORED.has(w))
  return { filters, words }
}

/** Les critères de la page : ceux de la phrase, puis ceux choisis dans le panneau. */
export function readFilters(params: URLSearchParams): { filters: Filter[]; words: string[] } {
  const { filters, words } = understand(params.get('q') ?? '')
  for (const key of KEYS) {
    const { many, valid } = RULES[key]
    for (const value of params.getAll(key)) {
      const taken = filters.some((f) => f.key === key && (!many || f.value === value))
      if (valid(value) && !taken) filters.push({ key, value })
    }
  }
  return { filters, words }
}

/** Change la phrase. Ce qu'elle dit remplace le choix du panneau, sauf s'il en accepte plusieurs. */
export function writeQuery(params: URLSearchParams, q: string): URLSearchParams {
  const next = new URLSearchParams(params)
  if (q) next.set('q', q)
  else next.delete('q')
  for (const { key } of understand(q).filters) if (!RULES[key].many) next.delete(key)
  return next
}

/** Ajoute un critère, ou l'enlève s'il y est déjà, où qu'il soit écrit. */
export function toggleFilter(params: URLSearchParams, filter: Filter): URLSearchParams {
  const { key, value } = filter
  const on = readFilters(params).filters.some((f) => same(f, filter))
  const gone = (f: Filter) => (on || RULES[key].many ? same(f, filter) : f.key === key)
  const next = new URLSearchParams(params)

  const { filters, words } = understand(params.get('q') ?? '')
  if (filters.some(gone)) {
    const kept = filters.filter((f) => !gone(f)).map((f) => RULES[f.key].words(f.value))
    next.delete('q')
    if (kept.length + words.length > 0) next.set('q', [...words, ...kept].join(', '))
  }
  const values = params.getAll(key).filter((v) => !gone({ key, value: v }))
  next.delete(key)
  for (const v of on ? values : [...values, value]) next.append(key, v)
  return next
}

export function filterLabel({ key, value }: Filter, games: OwnedGame[]): string {
  switch (key) {
    case 'joueurs':
      return `À ${value}`
    case 'duree':
      return `${minutes(Number(value))} max`
    case 'genre':
      return kindLabel(value)
    case 'difficulte':
      return weightLabel(value)
    case 'age':
      return `Dès ${value} ans`
    case 'chez':
      return `Chez ${value === ME ? 'moi' : (friends(games).find((o) => o.userId === value)?.name ?? 'un ami')}`
    case 'motcle':
      return tagLabel(value)
  }
}

/** Ceux dont on voit les jeux, sans les siens si on donne son compte. */
export function friends(games: OwnedGame[], me?: string): OwnedGame['owners'] {
  const all = new Map(games.flatMap((g) => g.owners).map((o) => [o.userId, o]))
  return [...all.values()].filter((o) => o.userId !== me).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Les jeux qui ont tous les mots et passent chaque filtre. */
export function search(games: OwnedGame[], { filters, words }: { filters: Filter[]; words: string[] }): OwnedGame[] {
  const keys = new Set(filters.map((f) => f.key))
  return games.filter((g) => {
    const text = flat([g.name, ...g.tags.map(tagLabel)].join(' '))
    return (
      words.every((w) => text.includes(w)) &&
      [...keys].every((key) => filters.some((f) => f.key === key && RULES[key].ok(g, f.value)))
    )
  })
}

/** Ce choix laisserait-il au moins un jeu, avec les autres critères déjà là ? */
export function leavesGames(
  games: OwnedGame[],
  { filters, words }: { filters: Filter[]; words: string[] },
  choice: Filter,
): boolean {
  return search(games, { words, filters: [...filters.filter((f) => f.key !== choice.key), choice] }).length > 0
}
