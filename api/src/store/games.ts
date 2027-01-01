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
export const OWNER_TEXT = `c.pitch AS "ownPitch", c.steps AS "ownSteps"`

export interface OwnerText {
  ownPitch: string | null
  ownSteps: string[] | null
}

// Limite la recherche aux fiches communes, aux siennes et à celles que
// possèdent les membres de ses groupes ($1 = compte).
const VISIBLE = `(g.created_by IS NULL OR g.created_by = $1 OR g.id IN (
  SELECT c.game_id FROM collection c
  JOIN group_members a ON a.user_id = c.user_id
  JOIN group_members b ON b.group_id = a.group_id AND b.user_id = $1))`

/** Cherche par nom dans le catalogue visible par ce compte. */
export async function searchGames(db: Queryable, userId: string, q: string): Promise<Game[]> {
  const rows = await many<GameRow>(
    db,
    `SELECT ${GAME} FROM games g WHERE strpos(lower(g.name), lower($2)) > 0 AND ${VISIBLE}
     ORDER BY strpos(lower(g.name), lower($2)), g.name LIMIT 20`,
    [userId, q],
  )
  return rows.map(toGame)
}

/** Cherche par code-barres dans le catalogue visible par ce compte. */
export async function gamesByBarcode(db: Queryable, userId: string, barcode: string): Promise<Game[]> {
  const rows = await many<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.barcode = $2 AND ${VISIBLE} LIMIT 5`, [
    userId,
    barcode,
  ])
  return rows.map(toGame)
}

/** Renvoie une fiche si ce compte peut la voir. */
export async function visibleGame(db: Queryable, userId: string, id: string): Promise<Game> {
  return toGame(await one<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.id = $2 AND ${VISIBLE}`, [userId, id]))
}

/** Renvoie la fiche déjà importée de BoardGameGeek. */
export async function gameByBgg(db: Queryable, bggId: number): Promise<Game | undefined> {
  const row = await first<GameRow>(db, `SELECT ${GAME} FROM games g WHERE g.bgg_id = $1`, [bggId])
  return row && toGame(row)
}

/** L'auteur d'une fiche (vide : catalogue commun) et la personne qui la range chez elle. */
export interface GameOwnership {
  createdBy?: string
  owner?: string
}

/** Ajoute une fiche et, si owner est renseigné, la range dans sa collection. */
export function createGame(db: Db, g: Omit<Game, 'id'>, { createdBy, owner }: GameOwnership = {}): Promise<Game> {
  return transaction(db, async (tx) => {
    const row = await one<GameRow>(
      tx,
      `INSERT INTO games AS g (bgg_id, barcode, name, pitch, kind, weight, min_players, max_players, best_players,
         duration_min, learn_min, min_age, steps, contents, image_url, bg, fg, spine, spine_fg, created_by,
         tags, bgg_average, bgg_voters)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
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
      ],
    )
    if (owner) await addToCollection(tx, owner, row.id)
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
  for (const { ownerId, ownerName, ownerColor, ownPitch, ownSteps, ...row } of rows) {
    const game = games.get(row.id) ?? { ...toGame(row), owners: [], mine: false }
    game.owners.push({ userId: ownerId, name: ownerName, color: ownerColor })
    game.mine ||= ownerId === userId
    // Son propre texte d'abord, sinon celui d'un ami.
    if (ownPitch !== null && (ownerId === userId || !told.has(row.id))) {
      Object.assign(game, { pitch: ownPitch, steps: ownSteps ?? [] })
      told.add(row.id)
    }
    games.set(row.id, game)
  }
  return [...games.values()]
}
