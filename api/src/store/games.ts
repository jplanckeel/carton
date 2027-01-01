import { setTimeout as wait } from 'node:timers/promises'
import type { Bgg } from '../bgg.ts'
import { scoreLines } from '../domain/scores.ts'
import type { Game, OwnedGame } from '../types.ts'
import { change, type Db, first, many, one, type Queryable, transaction } from './db.ts'

/** Colonnes d'une fiche, pour une table games nommée g. */
export const GAME = `g.id, g.bgg_id AS "bggId", g.barcode, g.name, g.pitch, g.kind, g.weight,
  g.min_players AS "minPlayers", g.max_players AS "maxPlayers", g.best_players AS "bestPlayers",
  g.duration_min AS duration, g.learn_min AS learn, g.min_age AS "minAge", g.steps, g.contents,
  g.tags, g.bgg_average AS "bggAverage", g.bgg_voters AS "bggVoters",
  g.image_url AS "imageUrl", g.bg, g.fg, g.spine, g.spine_fg AS "spineFg"`

export type GameRow = Omit<Game, 'bggId' | 'rating' | 'scoreLines'> & {
  bggId: number | null
  bggAverage: number | null
  bggVoters: number | null
}

/** Enlève de la fiche ce qui est vide et facultatif, et ajoute ses lignes de score. */
export function toGame({ bggId, barcode, bggAverage, bggVoters, ...game }: GameRow): Game {
  const lines = scoreLines(game.name)
  return {
    ...game,
    ...(bggId !== null && { bggId }),
    ...(barcode && { barcode }),
    ...(bggAverage && bggVoters && { rating: { average: bggAverage, voters: bggVoters } }),
    ...(lines && { scoreLines: lines }),
  }
}

/** Ce qu'un propriétaire a écrit sur son jeu, pour une table collection nommée c. */
export const OWNER_TEXT = `c.pitch AS "ownPitch", c.steps AS "ownSteps", c.score_lines AS "ownScore"`

export interface OwnerText {
  ownPitch: string | null
  ownSteps: string[] | null
  ownScore: string[] | null
}

/** Met sur la fiche ce qu'un propriétaire a écrit. Le premier parle pour tous ; `first` passe devant. */
export function tell(game: Game, { ownPitch, ownSteps, ownScore }: OwnerText, told: Set<string>, first = false) {
  const free = (part: string) => {
    const key = `${part} ${game.id}`
    if (told.has(key) && !first) return false
    told.add(key)
    return true
  }
  if (ownPitch !== null && free('text')) Object.assign(game, { pitch: ownPitch, steps: ownSteps ?? [] })
  if (ownScore !== null && free('score')) game.scoreLines = ownScore
}

/** Qui cherche : un compte, ou un invité sans compte pour une soirée. */
export type Viewer = { user: string } | { event: string }

const COMMON = '(g.created_by IS NULL AND g.created_in IS NULL)'

// Un compte voit les fiches communes, les siennes et celles que possèdent les
// membres de ses groupes ($1 = compte).
const VISIBLE_TO_USER = `(${COMMON} OR g.created_by = $1 OR g.id IN (
  SELECT c.game_id FROM collection c
  JOIN group_members a ON a.user_id = c.user_id
  JOIN group_members b ON b.group_id = a.group_id AND b.user_id = $1))`

// Un invité voit les fiches communes, celles écrites pour cette soirée et
// celles de ceux qui viennent ($1 = soirée).
const VISIBLE_IN_EVENT = `(${COMMON} OR g.created_in = $1 OR g.id IN (
  SELECT c.game_id FROM collection c JOIN participants p ON p.user_id = c.user_id
  WHERE p.event_id = $1 AND p.answer IN ('yes', 'maybe')))`

const scope = (v: Viewer): [where: string, id: string] =>
  'user' in v ? [VISIBLE_TO_USER, v.user] : [VISIBLE_IN_EVENT, v.event]

/** Cherche par code-barres ou, à défaut, par nom (deux lettres au moins) dans ce que cette personne peut voir. */
export async function findGames(db: Queryable, viewer: Viewer, name = '', code = ''): Promise<Game[]> {
  const [visible, id] = scope(viewer)
  const [q, barcode] = [name.trim(), code.trim()]
  if (!barcode && q.length < 2) return []
  const rows = barcode
    ? await many<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.barcode = $2 AND ${visible} LIMIT 5`, [id, barcode])
    : await many<GameRow>(
        db,
        `SELECT ${GAME} FROM games g WHERE strpos(lower(g.name), lower($2)) > 0 AND ${visible}
         ORDER BY strpos(lower(g.name), lower($2)), g.name LIMIT 20`,
        [id, q],
      )
  return rows.map(toGame)
}

/** Renvoie une fiche si cette personne peut la voir. */
export async function visibleGame(db: Queryable, viewer: Viewer, id: string): Promise<Game> {
  const [visible, who] = scope(viewer)
  return toGame(await one<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.id = $2 AND ${visible}`, [who, id]))
}

/** Renvoie la fiche déjà importée de BoardGameGeek. */
export async function gameByBgg(db: Queryable, bggId: number): Promise<Game | undefined> {
  const row = await first<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.bgg_id = $1`, [bggId])
  return row && toGame(row)
}

export interface CoverlessGame {
  bggId: number
  name: string
}

/** Les fiches liées à BoardGameGeek qui n'ont pas leur couverture. */
export const gamesWithoutCover = (db: Queryable) =>
  many<CoverlessGame>(
    db,
    `SELECT bgg_id AS "bggId", name FROM games
     WHERE bgg_id IS NOT NULL AND image_url NOT LIKE 'https://cf.geekdo-images.com/%' ORDER BY name`,
  )

/** Pose la couverture de BoardGameGeek. Le reste de la fiche ne change pas. */
export async function saveCover(db: Queryable, g: Pick<Game, 'bggId' | 'imageUrl'>) {
  await db.query('UPDATE games SET image_url = $2 WHERE bgg_id = $1', [g.bggId, g.imageUrl])
}

/** D'où vient une fiche (rien : catalogue commun), et qui possède le jeu. */
export interface GameOwnership {
  /** Le compte qui l'a écrite. */
  createdBy?: string
  /** La soirée pour laquelle un invité l'a écrite. */
  createdIn?: string
  /** Le compte qui la range dans sa collection. */
  owner?: string
  /** L'invité qui apporte le jeu. */
  bringer?: string
}

/** Ajoute une fiche et la range chez la personne qui possède le jeu. */
export function createGame(
  db: Db,
  g: Omit<Game, 'id'>,
  { createdBy, createdIn, owner, bringer }: GameOwnership = {},
): Promise<Game> {
  return transaction(db, async (tx) => {
    const row = await one<GameRow>(
      tx,
      `INSERT INTO games AS g (bgg_id, barcode, name, pitch, kind, weight, min_players, max_players, best_players,
         duration_min, learn_min, min_age, steps, contents, image_url, bg, fg, spine, spine_fg, created_by,
         tags, bgg_average, bgg_voters, created_in)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       ON CONFLICT (bgg_id) DO UPDATE SET image_url = excluded.image_url
       RETURNING ${GAME}`,
      [
        g.bggId ?? null,
        g.barcode ?? '',
        g.name,
        g.pitch,
        g.kind,
        g.weight,
        g.minPlayers,
        g.maxPlayers,
        g.bestPlayers,
        g.duration,
        g.learn,
        g.minAge,
        g.steps,
        g.contents,
        g.imageUrl,
        g.bg,
        g.fg,
        g.spine,
        g.spineFg,
        createdBy ?? null,
        g.tags,
        g.rating?.average ?? null,
        g.rating?.voters ?? null,
        createdIn ?? null,
      ],
    )
    if (owner) await addToCollection(tx, owner, row.id)
    if (bringer) await bringGame(tx, bringer, row.id)
    return toGame(row)
  })
}

/**
 * Complète les fiches importées avant l'arrivée des mots-clés et de la note.
 * Une à la fois, avec une pause : BoardGameGeek demande d'espacer les appels.
 */
export async function completeImports(db: Db, bgg: Bgg, pause = 2000): Promise<void> {
  if (!bgg.enabled) return
  const rows = await many<{ id: string; bggId: number }>(
    db,
    'SELECT id, bgg_id AS "bggId" FROM games WHERE bgg_id IS NOT NULL AND bgg_voters IS NULL ORDER BY created_at',
  )
  for (const { id, bggId } of rows) {
    const { tags, rating } = await bgg.game(bggId)
    await db.query('UPDATE games SET tags = $2, bgg_average = $3, bgg_voters = $4 WHERE id = $1', [
      id,
      tags,
      rating?.average ?? 0,
      rating?.voters ?? 0,
    ])
    await wait(pause)
  }
}

export async function addToCollection(db: Queryable, userId: string, gameId: string) {
  await db.query('INSERT INTO collection (user_id, game_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, gameId])
}

export const removeFromCollection = (db: Queryable, userId: string, gameId: string) =>
  change(db, 'DELETE FROM collection WHERE user_id = $1 AND game_id = $2', [userId, gameId])

/** Note qu'un invité apporte ce jeu. */
export async function bringGame(db: Queryable, participantId: string, gameId: string) {
  await db.query('INSERT INTO brought (participant_id, game_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
    participantId,
    gameId,
  ])
}

export const leaveGame = (db: Queryable, participantId: string, gameId: string) =>
  change(db, 'DELETE FROM brought WHERE participant_id = $1 AND game_id = $2', [participantId, gameId])

export const countBrought = async (db: Queryable, participantId: string): Promise<number> =>
  (await one<{ n: number }>(db, 'SELECT count(*)::int AS n FROM brought WHERE participant_id = $1', [participantId])).n

/** Enregistre ce que ce compte raconte de son jeu. Tout vide : la fiche d'origine revient. */
export function describeGame(db: Queryable, userId: string, gameId: string, pitch: string, steps: string[]) {
  const empty = !pitch && steps.length === 0
  return change(db, 'UPDATE collection SET pitch = $3, steps = $4 WHERE user_id = $1 AND game_id = $2', [
    userId,
    gameId,
    empty ? null : pitch,
    empty ? null : steps,
  ])
}

/** Enregistre les lignes de score de ce compte pour son jeu. Aucune : celles d'origine reviennent. */
export const describeScore = (db: Queryable, userId: string, gameId: string, lines: string[]) =>
  change(db, 'UPDATE collection SET score_lines = $3 WHERE user_id = $1 AND game_id = $2', [
    userId,
    gameId,
    lines.length > 0 ? lines : null,
  ])

/** Renvoie les jeux de ce compte et ceux de ses groupes. */
export async function library(db: Queryable, userId: string): Promise<OwnedGame[]> {
  const rows = await many<GameRow & OwnerText & { ownerId: string; ownerName: string; ownerColor: string }>(
    db,
    `WITH circle AS (
       SELECT $1::uuid AS id
       UNION SELECT a.user_id FROM group_members a JOIN group_members b ON b.group_id = a.group_id AND b.user_id = $1
     )
     SELECT u.id AS "ownerId", u.name AS "ownerName", u.color AS "ownerColor", ${OWNER_TEXT}, ${GAME}
     FROM collection c JOIN circle ON circle.id = c.user_id JOIN users u ON u.id = c.user_id JOIN games g ON g.id = c.game_id
     ORDER BY c.added_at DESC, g.name`,
    [userId],
  )
  const games = new Map<string, OwnedGame>()
  const told = new Set<string>()
  for (const { ownerId, ownerName, ownerColor, ownPitch, ownSteps, ownScore, ...row } of rows) {
    const game = games.get(row.id) ?? { ...toGame(row), owners: [], mine: false }
    game.owners.push({ userId: ownerId, name: ownerName, color: ownerColor })
    game.mine ||= ownerId === userId
    // Son propre texte d'abord, sinon celui d'un ami.
    tell(game, { ownPitch, ownSteps, ownScore }, told, ownerId === userId)
    games.set(row.id, game)
  }
  return [...games.values()]
}
