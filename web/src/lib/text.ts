import type { Game, Kind, Tag, Weight } from './types'

/** « Karim, Léa et Tom ». */
export function list(names: string[]): string {
  if (names.length < 2) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`
}

/** Accord simple : plural(3, 'jeu', 'jeux') donne « 3 jeux ». */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`
}

/** « de Karim », « d’Inès ». */
export function of(name: string): string {
  return /^[aeiouyhàâéèêëîïôöùûü]/i.test(name) ? `d’${name}` : `de ${name}`
}

export const KINDS: { id: Kind; label: string; wish: string }[] = [
  { id: 'ambiance', label: 'Ambiance', wish: 'Rigoler' },
  { id: 'strategie', label: 'Stratégie', wish: 'Réfléchir' },
  { id: 'cooperatif', label: 'Coopératif', wish: 'Coopérer' },
]

export const WEIGHTS: { id: Weight; label: string }[] = [
  { id: 'facile', label: 'Facile' },
  { id: 'moyen', label: 'Moyen' },
  { id: 'costaud', label: 'Costaud' },
]

export const TAGS: { id: Tag; label: string }[] = [
  { id: 'bluff', label: 'Bluff' },
  { id: 'roles', label: 'Rôles secrets' },
  { id: 'enquete', label: 'Enquête' },
  { id: 'mots', label: 'Mots' },
  { id: 'dessin', label: 'Dessin' },
  { id: 'mime', label: 'Mime' },
  { id: 'questions', label: 'Questions' },
  { id: 'adresse', label: 'Adresse' },
  { id: 'rapidite', label: 'Rapidité' },
  { id: 'memoire', label: 'Mémoire' },
  { id: 'des', label: 'Dés' },
  { id: 'encheres', label: 'Enchères' },
  { id: 'negociation', label: 'Négociation' },
  { id: 'construction', label: 'Construction' },
  { id: 'equipes', label: 'Par équipes' },
  { id: 'elimination', label: 'On peut être éliminé' },
]

/** Le genre puis les mots-clés : « Ambiance », « Bluff ». */
export const flavors = (g: Pick<Game, 'kind' | 'tags'>): string[] => [kindLabel(g.kind), ...g.tags.map(tagLabel)]

/** Une recherche plutôt qu'une vidéo précise : elle marche pour tous les jeux. */
export const rulesVideo = (name: string) =>
  `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${name} règle du jeu` })}`

export const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label ?? k
export const weightLabel = (w: string) => WEIGHTS.find((x) => x.id === w)?.label ?? w
export const tagLabel = (t: string) => TAGS.find((x) => x.id === t)?.label ?? t

/** « 3 à 7 joueurs », « 2 joueurs ». */
export function range(min: number, max: number): string {
  return min === max ? plural(min, 'joueur', 'joueurs') : `${min} à ${max} joueurs`
}

/** « 45 min », « 1 h », « 1 h 30 ». */
export function minutes(total: number): string {
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/** Compare sans accents ni majuscules. */
export function flat(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/’/g, "'")
}

/** Découpe une liste en paquets de n au plus. */
export const chunks = <T>(items: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / n) }, (_, i) => items.slice(i * n, (i + 1) * n))

/** « 1 250 », « −3 » avec un vrai signe moins. */
export const number = (n: number) => n.toLocaleString('fr-FR').replace('-', '−')
