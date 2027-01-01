import { flat, minutes } from './text'
import type { OwnedGame } from './types'

/** Un critère compris dans la phrase, qu'on peut retirer d'un toucher. */
export interface Rule {
  label: string
  /** Mots à remettre dans la recherche si on enlève un autre critère. */
  words: string
  ok: (g: OwnedGame) => boolean
}

const NUMBERS: Record<string, number> = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8 }
const IGNORED = new Set(
  'un une des les du de la le et ou on est sera jeu jeux pour avec qui pas max moins que veux cherche quelque chose truc'.split(
    ' ',
  ),
)

/**
 * Comprend des phrases comme « rigolo à 6 en 30 min » ou « stratégie à 4 ».
 * Ce qui n'est pas un critère sert à chercher dans le nom.
 */
export function understand(query: string): { rules: Rule[]; words: string[] } {
  const rules: Rule[] = []
  let rest = flat(query)
  const eat = (re: RegExp) => {
    const m = rest.match(re)
    if (m) rest = rest.replace(m[0], ' ')
    return m
  }

  let m = eat(/(\d+)\s*h(?:eures?)?\s*(\d{2})?\b/)
  let limit = m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 0
  if (!limit) {
    m = eat(/(\d+)\s*min\w*/)
    limit = m ? Number(m[1]) : 0
  }
  if (limit) rules.push({ label: `${minutes(limit)} max`, words: minutes(limit), ok: (g) => g.duration <= limit })
  else if (eat(/\b(court|courte|rapide|vite)\b/))
    rules.push({ label: 'Court', words: 'court', ok: (g) => g.duration <= 30 })

  m = eat(
    /\b(?:a |pour |on est |on sera )?(\d{1,2}|deux|trois|quatre|cinq|six|sept|huit)\b(?:\s*(?:joueurs?|personnes?))?/,
  )
  if (m) {
    const n = NUMBERS[m[1] as string] ?? Number(m[1])
    rules.push({ label: `À ${n}`, words: `à ${n}`, ok: (g) => g.minPlayers <= n && g.maxPlayers >= n })
  }

  const word = (re: RegExp, label: string, words: string, ok: Rule['ok']) => {
    if (eat(re)) rules.push({ label, words, ok })
  }
  word(/\b(rigol\w*|drole|marrant|ambiance|fun)\b/, 'Ambiance', 'rigolo', (g) => g.kind === 'ambiance')
  word(/\b(strateg\w*|reflech\w*|cerebral)\b/, 'Stratégie', 'stratégie', (g) => g.kind === 'strategie')
  word(/\b(en equipe|equipe|coop\w*|ensemble)\b/, 'En équipe', 'en équipe', (g) => g.kind === 'cooperatif')
  word(/\b(facile|simple|debutants?)\b/, 'Facile', 'facile', (g) => g.weight === 'facile')
  word(/\b(enfants?|petits?)\b/, 'Avec des enfants', 'enfants', (g) => g.minAge > 0 && g.minAge <= 8)
  word(/\b(chez moi|a moi)\b/, 'Chez moi', 'chez moi', (g) => g.mine)

  const words = rest.split(/[\s,.!?]+/).filter((w) => w.length > 2 && !IGNORED.has(w))
  return { rules, words }
}

export function search(games: OwnedGame[], query: string): OwnedGame[] {
  const { rules, words } = understand(query)
  return games.filter((g) => rules.every((r) => r.ok(g)) && words.every((w) => flat(g.name).includes(w)))
}
