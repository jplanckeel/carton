import type { Mark } from '../domain/scores.ts'
import type { Answer, Game, Kind, Play, User, Vote } from '../types.ts'
import { change, type Db, first, many, one, type Queryable, transaction } from './db.ts'
import { GAME, type GameRow, OWNER_TEXT, type OwnerText, tell, toGame } from './games.ts'

/** Ce que l'hôte règle pour sa soirée. */
export interface EventSettings {
  title: string
  place: string
  address: string
  startsAt: Date
  endsAt: Date
  tz: string
  expectedPlayers: number
  maxGameMin: number
  kinds: Kind[]
  cancelled: boolean
}

/** Une date proposée au vote. */
export interface DateChoice {
  startsAt: Date
  endsAt: Date
}

/** Des dates : vote ouvert. null : la date est fixée. undefined : rien ne change. */
export type Dates = DateChoice[] | null | undefined

/** Une soirée jeux, telle qu'elle est enregistrée. */
export interface Event extends EventSettings {
  id: string
  slug: string
  groupId: string | null
  hostId: string
  /** Le vote sur les dates est ouvert ; startsAt et endsAt sont alors provisoires. */
  pickingDate: boolean
  /** null : programme automatique. */
  planGameIds: string[] | null
  /** Numéro de version, pour les agendas. */
  sequence: number
}

/** Une personne invitée à une soirée, avec ou sans compte. */
export interface Participant {
  id: string
  userId: string | null
  name: string
  color: string
  answer: Answer
  moods: Kind[]
  voted: boolean
}

const EVENT = `e.id, e.slug, e.group_id AS "groupId", e.host_id AS "hostId", e.title, e.place, e.address,
  e.starts_at AS "startsAt", e.ends_at AS "endsAt", e.tz, e.expected_players AS "expectedPlayers",
  e.max_game_min AS "maxGameMin", e.kinds, e.plan_game_ids AS "planGameIds", e.cancelled, e.sequence,
  e.picking_date AS "pickingDate"`

/** Crée une soirée. L'hôte y participe d'office et les membres du groupe sont invités. */
export function createEvent(
  db: Db,
  e: Omit<EventSettings, 'cancelled'> & { slug: string; groupId: string | null },
  host: User,
  dates: Dates = null,
): Promise<Event> {
  return transaction(db, async (tx) => {
    const event = await one<Event>(
      tx,
      `INSERT INTO events AS e (slug, group_id, host_id, title, place, address, starts_at, ends_at, tz, expected_players, max_game_min, kinds, picking_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING ${EVENT}`,
      [
        e.slug,
        e.groupId,
        host.id,
        e.title,
        e.place,
        e.address,
        e.startsAt,
        e.endsAt,
        e.tz,
        e.expectedPlayers,
        e.maxGameMin,
        e.kinds,
        Boolean(dates),
      ],
    )
    if (dates) await saveDates(tx, event.id, dates)
    await tx.query(`INSERT INTO participants (event_id, user_id, name, color, answer) VALUES ($1, $2, $3, $4, 'yes')`, [
      event.id,
      host.id,
      host.name,
      host.color,
    ])
    if (event.groupId)
      await tx.query(
        `INSERT INTO participants (event_id, user_id, name, color)
         SELECT $1, u.id, u.name, u.color FROM group_members m JOIN users u ON u.id = m.user_id
         WHERE m.group_id = $2 AND u.id <> $3`,
        [event.id, event.groupId, host.id],
      )
    return event
  })
}

/**
 * Modifie une soirée et augmente son numéro de version, pour que les agendas
 * prennent le changement en compte.
 */
export const updateEvent = (db: Db, current: Event, e: EventSettings, dates: Dates): Promise<Event> =>
  transaction(db, async (tx) => {
    const event = await one<Event>(
      tx,
      `UPDATE events e SET title=$2, place=$3, address=$4, starts_at=$5, ends_at=$6, tz=$7, expected_players=$8,
       max_game_min=$9, kinds=$10, cancelled=$11, picking_date=$12, sequence = sequence + 1
     WHERE e.id = $1 RETURNING ${EVENT}`,
      [
        current.id,
        e.title,
        e.place,
        e.address,
        e.startsAt,
        e.endsAt,
        e.tz,
        e.expectedPlayers,
        e.maxGameMin,
        e.kinds,
        e.cancelled,
        dates === undefined ? current.pickingDate : dates !== null,
      ],
    )
    if (dates) {
      await saveDates(tx, event.id, dates)
      if (!current.pickingDate) await reopenAnswers(tx, event.id)
    } else if (dates === null && current.pickingDate) await settleAnswers(tx, event)
    return event
  })

/** Remplace les dates proposées. Celles qui restent gardent leurs réponses. */
async function saveDates(tx: Queryable, eventId: string, dates: DateChoice[]) {
  await tx.query('DELETE FROM event_dates WHERE event_id = $1 AND starts_at <> ALL($2::timestamptz[])', [
    eventId,
    dates.map((d) => d.startsAt.toISOString()),
  ])
  for (const d of dates)
    await tx.query(
      `INSERT INTO event_dates (event_id, starts_at, ends_at) VALUES ($1, $2, $3)
       ON CONFLICT (event_id, starts_at) DO UPDATE SET ends_at = $3`,
      [eventId, d.startsAt, d.endsAt],
    )
}

/** La date est choisie : la réponse de chacun devient celle qu'il a donnée pour ce jour-là. */
const settleAnswers = (tx: Queryable, e: Event) =>
  tx.query(
    `UPDATE participants p SET answer = CASE v.value WHEN 2 THEN 'yes' WHEN 1 THEN 'maybe' ELSE 'no' END
     FROM date_votes v JOIN event_dates d ON d.id = v.date_id
     WHERE v.participant_id = p.id AND p.event_id = $1 AND d.event_id = $1 AND d.starts_at = $2
       AND p.answer <> 'no' AND p.user_id IS DISTINCT FROM $3`,
    [e.id, e.startsAt, e.hostId],
  )

/** Le vote rouvre : ceux qu'une autre date proposée arrange reviennent dans la soirée. */
const reopenAnswers = (tx: Queryable, eventId: string) =>
  tx.query(
    `UPDATE participants p SET answer = 'yes' WHERE p.event_id = $1 AND EXISTS (
       SELECT 1 FROM date_votes v WHERE v.participant_id = p.id AND v.value > 0)`,
    [eventId],
  )

/** Les dates proposées, de la plus proche à la plus lointaine, avec participant -> réponse. */
export async function eventDates(
  db: Queryable,
  eventId: string,
): Promise<(DateChoice & { id: string; votes: Map<string, Vote> })[]> {
  const rows = await many<DateChoice & { id: string; votes: Record<string, Vote> }>(
    db,
    `SELECT d.id, d.starts_at AS "startsAt", d.ends_at AS "endsAt",
       coalesce(json_object_agg(v.participant_id, v.value) FILTER (WHERE v.value IS NOT NULL), '{}') AS votes
     FROM event_dates d LEFT JOIN date_votes v ON v.date_id = d.id
     WHERE d.event_id = $1 GROUP BY d.id ORDER BY d.starts_at`,
    [eventId],
  )
  return rows.map((d) => ({ ...d, votes: new Map(Object.entries(d.votes)) }))
}

/** Remplace les réponses d'une personne sur les dates. */
export async function saveDateVotes(tx: Queryable, participantId: string, votes: [dateId: string, value: number][]) {
  await tx.query('DELETE FROM date_votes WHERE participant_id = $1', [participantId])
  for (const [dateId, value] of votes)
    await tx.query('INSERT INTO date_votes (participant_id, date_id, value) VALUES ($1, $2, $3)', [
      participantId,
      dateId,
      value,
    ])
}

/** Fixe le programme choisi par l'hôte ; null revient à l'automatique. */
export const setPlan = (db: Queryable, eventId: string, gameIds: string[] | null) =>
  change(db, 'UPDATE events SET plan_game_ids = $2::uuid[] WHERE id = $1', [eventId, gameIds])

export const deleteEvent = (db: Queryable, id: string) => change(db, 'DELETE FROM events WHERE id = $1', [id])

/** Renvoie une soirée par son lien. */
export const eventBySlug = (db: Queryable, slug: string) =>
  one<Event>(db, `SELECT ${EVENT} FROM events e WHERE e.slug = $1`, [slug])

/** Liste les soirées à venir (et celles du mois passé) d'un compte ou d'un invité. */
export const eventsFor = (db: Queryable, userId: string | null, guest: Buffer | null) =>
  many<Event>(
    db,
    `SELECT ${EVENT} FROM events e
     WHERE e.ends_at > now() - interval '30 days' AND EXISTS (
       SELECT 1 FROM participants p WHERE p.event_id = e.id AND (p.user_id = $1 OR p.guest_hash = $2))
     ORDER BY e.starts_at LIMIT 50`,
    [userId, guest],
  )

export async function hostName(db: Queryable, event: Event): Promise<string> {
  return (await one<{ name: string }>(db, 'SELECT name FROM users WHERE id = $1', [event.hostId])).name
}

// ---- Participants

const PERSON = `id, user_id AS "userId", name, color, answer, moods, voted_at IS NOT NULL AS voted`

/** Liste les personnes invitées, dans l'ordre d'arrivée. */
export const participants = (db: Queryable, eventId: string) =>
  many<Participant>(db, `SELECT ${PERSON} FROM participants WHERE event_id = $1 ORDER BY created_at, name`, [eventId])

/** Retrouve la personne qui consulte la soirée. */
export const findParticipant = (db: Queryable, eventId: string, userId: string | null, guest: Buffer | null) =>
  first<Participant>(
    db,
    `SELECT ${PERSON} FROM participants
     WHERE event_id = $1 AND (user_id = $2 OR guest_hash = $3) ORDER BY user_id NULLS LAST LIMIT 1`,
    [eventId, userId, guest],
  )

export async function addParticipant(
  db: Queryable,
  eventId: string,
  p: Omit<Participant, 'id' | 'voted'>,
  guest: Buffer | null = null,
): Promise<string> {
  const { id } = await one<{ id: string }>(
    db,
    `INSERT INTO participants (event_id, user_id, guest_hash, name, color, answer, moods)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [eventId, p.userId, guest, p.name, p.color, p.answer, p.moods],
  )
  return id
}

/** Change le prénom, le pion, la réponse et les envies. */
export const updateParticipant = (db: Queryable, p: Omit<Participant, 'userId' | 'voted'>) =>
  change(db, 'UPDATE participants SET name=$2, color=$3, answer=$4, moods=$5 WHERE id = $1', [
    p.id,
    p.name,
    p.color,
    p.answer,
    p.moods,
  ])

export const removeParticipant = (db: Queryable, eventId: string, id: string) =>
  change(db, 'DELETE FROM participants WHERE id = $1 AND event_id = $2', [id, eventId])

/** Rattache à un compte les soirées suivies comme invité. Les jeux apportés rejoignent sa collection. */
export function claimGuest(db: Db, userId: string, guest: Buffer): Promise<void> {
  return transaction(db, async (tx) => {
    const claimed = await many<{ id: string }>(
      tx,
      `UPDATE participants p SET user_id = $1, guest_hash = NULL
       WHERE p.guest_hash = $2 AND p.user_id IS NULL
         AND NOT EXISTS (SELECT 1 FROM participants q WHERE q.event_id = p.event_id AND q.user_id = $1)
       RETURNING p.id`,
      [userId, guest],
    )
    const brought = await many<{ id: string }>(
      tx,
      'DELETE FROM brought WHERE participant_id = ANY($1::uuid[]) RETURNING game_id AS id',
      [claimed.map((p) => p.id)],
    )
    const ids = brought.map((g) => g.id)
    await tx.query(
      `INSERT INTO collection (user_id, game_id) SELECT $1, unnest($2::uuid[])
       ON CONFLICT DO NOTHING`,
      [userId, ids],
    )
    // Sa fiche n'appartient plus à la soirée : elle ne doit pas disparaître avec elle.
    await tx.query(
      `UPDATE games SET created_by = $1, created_in = NULL WHERE id = ANY($2::uuid[]) AND created_in IS NOT NULL`,
      [userId, ids],
    )
  })
}

// ---- Votes, jeux et parties

/** Enregistre les votes d'une personne. */
export function saveVotes(db: Db, participantId: string, votes: [gameId: string, value: number][]): Promise<void> {
  return transaction(db, async (tx) => {
    for (const [gameId, value] of votes)
      await tx.query(
        `INSERT INTO votes (participant_id, game_id, value) VALUES ($1, $2, $3)
         ON CONFLICT (participant_id, game_id) DO UPDATE SET value = $3`,
        [participantId, gameId, value],
      )
    await tx.query('UPDATE participants SET voted_at = coalesce(voted_at, now()) WHERE id = $1', [participantId])
  })
}

/** Renvoie jeu -> participant -> vote. */
export async function votes(db: Queryable, eventId: string): Promise<Map<string, Map<string, number>>> {
  const rows = await many<{ game: string; who: string; value: number }>(
    db,
    `SELECT v.game_id AS game, v.participant_id AS who, v.value
     FROM votes v JOIN participants p ON p.id = v.participant_id WHERE p.event_id = $1`,
    [eventId],
  )
  const out = new Map<string, Map<string, number>>()
  for (const { game, who, value } of rows) {
    const by = out.get(game) ?? new Map<string, number>()
    out.set(game, by.set(who, value))
  }
  return out
}

/** Renvoie les jeux des participants non absents et, pour chacun, qui le possède. */
export async function eventGames(
  db: Queryable,
  eventId: string,
): Promise<{ games: Game[]; owners: Map<string, string[]> }> {
  const rows = await many<GameRow & OwnerText & { who: string }>(
    db,
    `SELECT p.id AS who, ${OWNER_TEXT}, ${GAME} FROM participants p
     JOIN LATERAL (
       SELECT game_id, pitch, steps, score_lines FROM collection WHERE user_id = p.user_id
       UNION ALL SELECT game_id, NULL, NULL, NULL FROM brought WHERE participant_id = p.id
     ) c ON true JOIN games g ON g.id = c.game_id
     WHERE p.event_id = $1 AND p.answer <> 'no' ORDER BY g.name, p.created_at`,
    [eventId],
  )
  const games = new Map<string, Game>()
  const owners = new Map<string, string[]>()
  const told = new Set<string>()
  for (const { who, ownPitch, ownSteps, ownScore, ...row } of rows) {
    const game = games.get(row.id) ?? toGame(row)
    games.set(row.id, game)
    owners.set(row.id, [...(owners.get(row.id) ?? []), who])
    tell(game, { ownPitch, ownSteps, ownScore }, told)
  }
  return { games: [...games.values()], owners }
}

/** Note une partie terminée. */
export async function savePlay(db: Queryable, eventId: string, gameId: string, winnerId: string | null) {
  await db.query(
    `INSERT INTO plays (event_id, game_id, winner_id) VALUES ($1,$2,$3)
     ON CONFLICT (event_id, game_id) DO UPDATE SET winner_id = $3`,
    [eventId, gameId, winnerId],
  )
}

/** Annule une partie terminée. */
export const deletePlay = (db: Queryable, eventId: string, gameId: string) =>
  change(db, 'DELETE FROM plays WHERE event_id = $1 AND game_id = $2', [eventId, gameId])

/** Compte les parties jouées par cette personne à d'autres soirées : jeu -> nombre. */
export async function playedBefore(
  db: Queryable,
  eventId: string,
  userId: string | null,
  guest: Buffer | null,
): Promise<Record<string, number>> {
  const rows = await many<{ game: string; times: number }>(
    db,
    `SELECT y.game_id AS game, count(DISTINCT y.event_id)::int AS times
     FROM plays y JOIN participants p ON p.event_id = y.event_id
     WHERE y.event_id <> $1 AND p.answer IN ('yes', 'maybe') AND (p.user_id = $2 OR p.guest_hash = $3)
     GROUP BY y.game_id`,
    [eventId, userId, guest],
  )
  return Object.fromEntries(rows.map((r) => [r.game, r.times]))
}

/** Liste les parties terminées. */
/** Note des points, ou les efface. */
export async function saveMark(db: Queryable, eventId: string, mark: Omit<Mark, 'points'> & { points: number | null }) {
  const { gameId, line, participantId, points } = mark
  if (points === null) {
    await db.query('DELETE FROM scores WHERE event_id = $1 AND game_id = $2 AND line = $3 AND participant_id = $4', [
      eventId,
      gameId,
      line,
      participantId,
    ])
    return
  }
  await db.query(
    `INSERT INTO scores (event_id, game_id, line, participant_id, points) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (event_id, game_id, line, participant_id) DO UPDATE SET points = $5`,
    [eventId, gameId, line, participantId, points],
  )
}

export const marks = (db: Queryable, eventId: string) =>
  many<Mark>(
    db,
    'SELECT game_id AS "gameId", line, participant_id AS "participantId", points FROM scores WHERE event_id = $1',
    [eventId],
  )

export const plays = (db: Queryable, eventId: string) =>
  many<Play>(
    db,
    `SELECT game_id AS "gameId", winner_id AS "winnerId", finished_at AS "finishedAt"
     FROM plays WHERE event_id = $1 ORDER BY finished_at`,
    [eventId],
  )
