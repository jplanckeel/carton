// Formes échangées entre l'API et l'app. L'app les importe d'ici : une seule définition pour les deux.

export type Answer = 'pending' | 'yes' | 'maybe' | 'no'
export type Kind = 'ambiance' | 'strategie' | 'cooperatif'
/** Ce qu'on fait dans un jeu, en un mot. */
export type Tag =
  | 'bluff'
  | 'roles'
  | 'enquete'
  | 'mots'
  | 'dessin'
  | 'mime'
  | 'questions'
  | 'adresse'
  | 'rapidite'
  | 'memoire'
  | 'des'
  | 'encheres'
  | 'negociation'
  | 'construction'
  | 'equipes'
  | 'elimination'
export type Weight = 'facile' | 'moyen' | 'costaud'
/** 0 : pas ce soir, 1 : ça me va, 2 : très envie. */
export type Vote = 0 | 1 | 2

export interface User {
  id: string
  email: string
  name: string
  color: string
  createdAt: string | Date
}

export interface Game {
  id: string
  bggId?: number
  barcode?: string
  name: string
  pitch: string
  kind: Kind
  weight: Weight
  minPlayers: number
  maxPlayers: number
  bestPlayers: number[]
  duration: number
  learn: number
  minAge: number
  steps: string[]
  contents: string[]
  tags: Tag[]
  /** La note donnée par la communauté de BoardGameGeek. */
  rating?: { average: number; voters: number }
  /** Les lignes de sa fiche de score, écrites par son propriétaire ou connues d'avance. */
  scoreLines?: string[]
  imageUrl: string
  bg: string
  fg: string
  spine: string
  spineFg: string
}

export interface OwnedGame extends Game {
  owners: { userId: string; name: string; color: string }[]
  mine: boolean
}

export interface Member {
  userId: string
  name: string
  color: string
  games: number
}

export interface Group {
  id: string
  name: string
  slug: string
  members: Member[]
}

export interface Person {
  id: string
  name: string
  color: string
  answer: Answer
  voted: boolean
  /** A donné son avis sur chaque date proposée. Toujours vrai quand la date est fixée. */
  dated: boolean
  host: boolean
  account: boolean
}

export interface Me extends Person {
  moods: Kind[]
  /** Les jeux qu'elle apporte sans avoir de compte. Vide avec un compte : sa collection suffit. */
  brings: string[]
  votes: Record<string, Vote>
  /** Date proposée -> 0 : non, 1 : peut-être, 2 : oui. */
  dates: Record<string, Vote>
}

export interface DateSpan {
  startsAt: string
  endsAt: string
}

export interface ProposedDate extends DateSpan {
  id: string
  /** Celle qui arrange le plus de monde. */
  best: boolean
  /** Les participants par réponse. null tant que la personne n'a pas donné ses dates. */
  votes: { yes: string[]; maybe: string[]; no: string[] } | null
}

export interface Slot {
  gameId: string
  /** Minutes depuis le début de la soirée. */
  start: number
  end: number
  breakAfter: boolean
  fans: number
}

export interface Plan {
  slots: Slot[]
  end: number
  spare: number
  bags: { participantId: string; gameIds: string[] }[]
  atHost: string[]
  freeHands: string[]
  dropped: string[]
}

export interface Play {
  gameId: string
  winnerId: string | null
  finishedAt: string | Date
}

/** Les points d'une partie. Les totaux sont calculés par l'API. */
export interface ScoreSheet {
  /** On compte par manche, faute de lignes propres à ce jeu. */
  rounds: boolean
  lines: string[]
  /** Ligne -> participant -> points. */
  points: Record<string, Record<string, number>>
  /** Seulement pour qui a au moins une case remplie. */
  totals: Record<string, number>
}

export interface Evening {
  slug: string
  title: string
  place: string
  address: string
  /** Tant que le vote sur les dates est ouvert, la première date proposée. */
  startsAt: string
  endsAt: string
  /** Les dates soumises au vote ; null quand la date est fixée. */
  dates: ProposedDate[] | null
  tz: string
  expectedPlayers: number
  players: number
  maxGameMin: number
  kinds: Kind[]
  cancelled: boolean
  hostName: string
  isHost: boolean
  me: Me | null
  participants: Person[]
  games: Game[]
  candidates: string[]
  owners: Record<string, string[]>
  /** null tant que la personne n'a pas voté. */
  fans: Record<string, string[]> | null
  plan: Plan | null
  pinned: boolean
  plays: Play[]
  /** La feuille de score de chaque jeu. Un coopératif n'en a pas, sauf si on lui a écrit des lignes. */
  scores: Record<string, ScoreSheet>
  /** Combien de fois la personne a déjà joué à chaque jeu, lors d'autres soirées. */
  played: Record<string, number>
}

export interface EveningInput {
  title: string
  place: string
  address: string
  /** Une date fixée, ou rien si `dates` propose un choix. */
  startsAt?: string
  endsAt?: string
  /** Plusieurs dates soumises au vote des invités. */
  dates?: DateSpan[]
  tz: string
  expectedPlayers: number
  maxGameMin: number
  kinds: Kind[]
  groupId?: string | null
}

export interface Alternative {
  gameId: string
  end: number
  tooLong: boolean
  atHost: boolean
  broughtBy: string[]
}

export interface GameInput {
  name: string
  pitch: string
  kind: Kind
  weight: Weight
  minPlayers: number
  maxPlayers: number
  bestPlayers: number[]
  duration: number
  learn: number
  minAge: number
  steps: string[]
  tags: Tag[]
  barcode: string
}

export interface BggHit {
  bggId: number
  name: string
  year: number
}
