import type { Kind, Weight } from './types'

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

export const kindLabel = (k: Kind) => KINDS.find((x) => x.id === k)?.label ?? k
export const weightLabel = (w: Weight) => WEIGHTS.find((x) => x.id === w)?.label ?? w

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
