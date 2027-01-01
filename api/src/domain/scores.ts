// Les lignes de la fiche de score des jeux connus. Un jeu absent d'ici se note
// manche par manche. On cherche par nom : une fiche faite à la main n'a pas de
// numéro BoardGameGeek.

const SHEETS: [names: string[], lines: string[]][] = [
  [
    ['7 Wonders', '7 Wonders (Second Edition)'],
    ['Conflits militaires', 'Trésor', 'Merveille', 'Bâtiments civils', 'Science', 'Commerce', 'Guildes'],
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
      'Trésor',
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
      'Cases inutilisées',
      'Étables clôturées',
      'Pièces (argile, pierre)',
      'Famille',
      'Cartes',
      'Bonus',
    ],
  ],
  [['Azul'], ['Pendant la partie', 'Lignes complètes', 'Colonnes complètes', 'Couleurs complètes']],
  [['Carcassonne'], ['Pendant la partie', 'Routes inachevées', 'Villes inachevées', 'Abbayes inachevées', 'Prés']],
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
      'Jetons Nature',
    ],
  ],
  [
    ['Catan', 'Les Colons de Catane'],
    ['Colonies', 'Villes', 'Route la plus longue', 'Armée la plus puissante', 'Cartes Victoire'],
  ],
  [['Everdell'], ['Cartes', 'Jetons de points', 'Bonus Prospérité', 'Voyage', 'Événements']],
  [['Harmonies'], ['Arbres', 'Montagnes', 'Champs', 'Eau', 'Bâtiments', 'Cartes Animal']],
  [['Splendor'], ['Cartes', 'Nobles']],
  [
    ['Sushi Go!', 'Sushi Go'],
    ['Manche 1', 'Manche 2', 'Manche 3', 'Puddings'],
  ],
  [['Terraforming Mars'], ['Niveau de terraformation', 'Objectifs', 'Récompenses', 'Forêts', 'Villes', 'Cartes']],
  [
    ['Les Aventuriers du Rail', 'Ticket to Ride'],
    ['Pendant la partie', 'Billets réussis', 'Billets ratés', 'Chemin le plus long'],
  ],
  [
    ['Les Aventuriers du Rail Europe', 'Ticket to Ride: Europe'],
    ['Pendant la partie', 'Billets réussis', 'Billets ratés', 'Gares restantes', 'Chemin le plus long'],
  ],
  [
    ['Wingspan', 'À tire-d’aile'],
    ['Oiseaux', 'Cartes Bonus', 'Objectifs de manche', 'Œufs', 'Nourriture stockée', 'Cartes glissées'],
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
      'Bonus (63 ou plus)',
      'Brelan',
      'Carré',
      'Full',
      'Petite suite',
      'Grande suite',
      'Yahtzee',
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
