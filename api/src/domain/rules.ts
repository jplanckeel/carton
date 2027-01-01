// Règles métier communes, sans dépendance à la base de données ni au web.
import type { Answer, Kind, Tag, Weight } from '../types.ts'

export const KINDS: readonly Kind[] = ['ambiance', 'strategie', 'cooperatif']
export const WEIGHTS: readonly Weight[] = ['facile', 'moyen', 'costaud']
export const TAGS: readonly Tag[] = [
  'bluff',
  'roles',
  'enquete',
  'mots',
  'dessin',
  'mime',
  'questions',
  'adresse',
  'rapidite',
  'memoire',
  'des',
  'encheres',
  'negociation',
  'construction',
  'equipes',
  'elimination',
]
/** Au-delà, les mots-clés n'aident plus à choisir. */
export const MAX_TAGS = 4
export const ANSWERS: readonly Answer[] = ['pending', 'yes', 'maybe', 'no']

/** Couleurs de pion proposées aux joueurs. */
export const PAWN_COLORS = [
  '#FFC93C',
  '#FF8A6B',
  '#5FD0C5',
  '#8FB0FF',
  '#A9DB7C',
  '#F0A6DC',
  '#E9853B',
  '#F5F1FF',
] as const

/** Valeurs possibles d'un vote. Sans vote, un jeu compte comme OK. */
export const VOTE = { no: 0, ok: 1, love: 2 } as const

/** La personne est-elle comptée parmi les présents ? */
export const isComing = (answer: Answer) => answer === 'yes' || answer === 'maybe'

export const fits = (game: { minPlayers: number; maxPlayers: number }, players: number) =>
  players >= game.minPlayers && players <= game.maxPlayers

/**
 * Estime combien de personnes joueront : au moins celles qui ont confirmé, et
 * tant que des réponses manquent, le nombre prévu par l'hôte diminué des absents.
 */
export function playerCount(expected: number, people: { answer: Answer }[]): number {
  const coming = people.filter((p) => isComing(p.answer)).length
  const declined = people.filter((p) => p.answer === 'no').length
  return Math.max(coming, expected - declined, 1)
}
