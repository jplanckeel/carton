// Les lignes de la fiche de score des jeux connus. Un jeu absent d'ici se note
// manche par manche, sauf si son propriétaire a écrit ses lignes. Ce que vaut
// chaque chose est entre parenthèses. On cherche par nom : une fiche faite à la main n'a pas de
// numéro BoardGameGeek.
import type { Game, ScoreSheet } from '../types.ts'

const SHEETS: [names: string[], lines: string[]][] = [
  [
    ['7 Wonders', '7 Wonders (Second Edition)'],
    [
      'Conflits militaires',
      'Trésor (1 point pour 3 pièces)',
      'Merveille',
      'Bâtiments civils',
      'Science',
      'Commerce',
      'Guildes',
    ],
  ],
  [
    ['7 Wonders Duel'],
    [
      'Conflits militaires',
      'Bâtiments civils',
      'Science',
      'Commerce',
      'Guildes',
      'Merveilles',
      'Jetons Progrès',
      'Trésor (1 point pour 3 pièces)',
    ],
  ],
  [
    ['Agricola', 'Agricola (Revised Edition)'],
    [
      'Champs',
      'Pâturages',
      'Céréales',
      'Légumes',
      'Moutons',
      'Sangliers',
      'Bœufs',
      'Cases inutilisées (−1 chacune)',
      'Étables clôturées (1 chacune)',
      'Pièces (argile 1, pierre 2)',
      'Famille (3 par personne)',
      'Cartes',
      'Bonus',
    ],
  ],
  [
    ['Azul'],
    [
      'Pendant la partie',
      'Lignes complètes (2 chacune)',
      'Colonnes complètes (7 chacune)',
      'Couleurs complètes (10 chacune)',
    ],
  ],
  [
    ['Carcassonne'],
    [
      'Pendant la partie',
      'Routes inachevées (1 par tuile)',
      'Villes inachevées (1 par tuile et blason)',
      'Abbayes inachevées (1 par tuile)',
      'Prés (3 par ville achevée)',
    ],
  ],
  [
    ['Cascadia'],
    [
      'Ours',
      'Wapitis',
      'Saumons',
      'Buses',
      'Renards',
      'Montagnes',
      'Forêts',
      'Prairies',
      'Marais',
      'Rivières',
      'Bonus d’habitats',
      'Jetons Nature (1 chacun)',
    ],
  ],
  [
    ['Catan', 'Les Colons de Catane'],
    [
      'Colonies (1 chacune)',
      'Villes (2 chacune)',
      'Route la plus longue (2)',
      'Armée la plus puissante (2)',
      'Cartes Victoire (1 chacune)',
    ],
  ],
  [['Everdell'], ['Cartes', 'Jetons de points', 'Bonus Prospérité', 'Voyage', 'Événements']],
  [['Harmonies'], ['Arbres', 'Montagnes', 'Champs', 'Eau', 'Bâtiments', 'Cartes Animal']],
  [['Splendor'], ['Cartes', 'Nobles']],
  [
    ['Sushi Go!', 'Sushi Go'],
    ['Manche 1', 'Manche 2', 'Manche 3', 'Puddings (6 ou −6)'],
  ],
  [
    ['Terraforming Mars'],
    [
      'Niveau de terraformation',
      'Objectifs (5 chacun)',
      'Récompenses (5 ou 2)',
      'Forêts (1 chacune)',
      'Villes (1 par forêt voisine)',
      'Cartes',
    ],
  ],
  [
    ['Les Aventuriers du Rail', 'Ticket to Ride'],
    ['Pendant la partie', 'Billets réussis', 'Billets ratés (à soustraire)', 'Chemin le plus long (10)'],
  ],
  [
    ['Les Aventuriers du Rail Europe', 'Ticket to Ride: Europe'],
    [
      'Pendant la partie',
      'Billets réussis',
      'Billets ratés (à soustraire)',
      'Gares restantes (4 chacune)',
      'Chemin le plus long (10)',
    ],
  ],
  [
    ['Wingspan', 'À tire-d’aile'],
    [
      'Oiseaux',
      'Cartes Bonus',
      'Objectifs de manche',
      'Œufs (1 chacun)',
      'Nourriture stockée (1 chacune)',
      'Cartes glissées (1 chacune)',
    ],
  ],
  [
    ['Yahtzee', 'Yams', 'Yam’s'],
    [
      'As',
      'Deux',
      'Trois',
      'Quatre',
      'Cinq',
      'Six',
      'Bonus (35 à partir de 63)',
      'Brelan',
      'Carré',
      'Full (25)',
      'Petite suite (30)',
      'Grande suite (40)',
      'Yahtzee (50)',
      'Chance',
    ],
  ],
  // Deux jeux inventés de la démo.
  [['Les Jardins de Babel'], ['Terrasses', 'Jardins', 'Fontaines', 'Saison 1', 'Saison 2', 'Saison 3']],
  [['Sous la canopée'], ['Oiseaux', 'Arbres', 'Graines', 'Printemps', 'Été', 'Automne', 'Hiver']],
]

/** Un nom sans accents, majuscules ni ponctuation : « Ticket to Ride: Europe » et « ticket to ride europe ». */
const plain = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const BY_NAME = new Map(SHEETS.flatMap(([names, lines]) => names.map((n) => [plain(n), lines] as const)))

/** Ce qu'on compte à la fin de ce jeu, ou rien si on ne le connaît pas. */
export const scoreLines = (name: string): string[] | undefined => BY_NAME.get(plain(name))

/** Ce qu'une personne a marqué sur une ligne. */
export interface Mark {
  gameId: string
  line: string
  participantId: string
  points: number
}

export const MAX_ROUNDS = 30

/**
 * La feuille d'un jeu, avec ses totaux. Sans lignes connues, on compte par
 * manche : trois pour commencer, puis toujours une d'avance. Un coopératif sans
 * lignes n'a pas de feuille : on gagne ou on perd ensemble.
 */
export function scoreSheet(game: Pick<Game, 'id' | 'kind' | 'scoreLines'>, marks: Mark[]): ScoreSheet | undefined {
  if (game.kind === 'cooperatif' && !game.scoreLines) return undefined
  const mine = marks.filter((m) => m.gameId === game.id)
  const last = Math.max(0, ...mine.map((m) => Number(m.line)).filter(Number.isInteger))
  const rounds = Math.min(MAX_ROUNDS, Math.max(3, last + 1))
  const lines = game.scoreLines ?? Array.from({ length: rounds }, (_, i) => String(i + 1))
  const points: ScoreSheet['points'] = {}
  const totals: ScoreSheet['totals'] = {}
  for (const { line, participantId, points: n } of mine) {
    // Une ligne retirée de la fiche depuis ne compte plus : personne ne la verrait.
    if (!lines.includes(line)) continue
    points[line] = { ...points[line], [participantId]: n }
    totals[participantId] = (totals[participantId] ?? 0) + n
  }
  return { rounds: !game.scoreLines, lines, points, totals }
}
