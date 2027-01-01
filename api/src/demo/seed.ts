// Remplit la base avec une soirée fictive, pour essayer Carton sans rien
// saisir. Les jeux et leurs boîtes sont inventés.
import { PAWN_COLORS } from '../domain/rules.ts'
import * as accounts from '../store/accounts.ts'
import type { Db } from '../store/db.ts'
import * as events from '../store/events.ts'
import * as games from '../store/games.ts'
import * as groups from '../store/groups.ts'
import type { Game, User } from '../types.ts'
import entries from './games.json' with { type: 'json' }

/** Le compte de l'hôte de la démo. */
export const DEMO_EMAIL = 'demo@carton.local'
/** Le lien de la soirée de démo. */
export const DEMO_SLUG = 'demo-soiree-jeux'

const TZ = 'Europe/Paris'
const HOST = 'Toi'
const PEOPLE = [
  { key: HOST, name: 'Camille', email: DEMO_EMAIL },
  { key: 'Inès', name: 'Inès', email: 'ines@carton.local' },
  { key: 'Karim', name: 'Karim', email: 'karim@carton.local' },
  { key: 'Léa', name: 'Léa', email: 'lea@carton.local' },
  { key: 'Tom', name: 'Tom', email: 'tom@carton.local' },
  { key: 'Maud', name: 'Maud', email: 'maud@carton.local' },
]

interface Entry {
  owners: string[]
  votes: Record<string, number>
  game: Omit<Game, 'id'>
}

/** Remplace les données de démo. Refuse de toucher une base qui contient de vrais comptes. */
export async function seedDemo(db: Db): Promise<void> {
  if ((await accounts.countRealUsers(db)) > 0) throw new Error('la base contient déjà de vrais comptes')

  const users = new Map<string, User>()
  for (const [i, p] of PEOPLE.entries()) {
    // Repartir de zéro : supprimer le compte efface ses jeux et ses soirées.
    await accounts.deleteUser(db, (await accounts.upsertUser(db, p.email)).id)
    const { id } = await accounts.upsertUser(db, p.email)
    users.set(p.key, await accounts.updateUser(db, id, p.name, PAWN_COLORS[i] ?? PAWN_COLORS[0]))
  }
  const user = (key: string): User => {
    const u = users.get(key)
    if (!u) throw new Error(`personne inconnue dans la démo : ${key}`)
    return u
  }
  const host = user(HOST)

  const catalog: { id: string; votes: Entry['votes'] }[] = []
  for (const { game, owners, votes } of entries as unknown as Entry[]) {
    const found = await games.findGames(db, { user: host.id }, game.name)
    const known = found.find((g) => g.name === game.name && g.imageUrl === game.imageUrl)
    const { id } = known ?? (await games.createGame(db, game))
    // Une base de démo plus ancienne n'a pas encore les mots-clés.
    await db.query('UPDATE games SET tags = $2 WHERE id = $1', [id, game.tags])
    for (const owner of owners) await games.addToCollection(db, user(owner).id, id)
    catalog.push({ id, votes })
  }

  const group = await groups.createGroup(db, 'La bande du vendredi', 'demo-la-bande', host.id)
  for (const u of users.values()) await groups.joinGroup(db, group.id, u.id)

  const startsAt = nextFridayEvening(new Date())
  const event = await events.createEvent(
    db,
    {
      slug: DEMO_SLUG,
      groupId: group.id,
      title: '',
      place: '',
      address: '12 rue des Lilas, 69003 Lyon',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 210 * 60_000),
      tz: TZ,
      expectedPlayers: 6,
      maxGameMin: 60,
      kinds: [],
    },
    host,
  )
  for (const person of await events.participants(db, event.id)) {
    await events.updateParticipant(db, { ...person, answer: 'yes' })
    const key = PEOPLE.find((p) => user(p.key).id === person.userId)?.key ?? ''
    if (key === HOST) continue // l'hôte n'a pas encore voté : à toi de jouer
    const votes = catalog.flatMap(({ id, votes: by }): [string, number][] => {
      const vote = by[key]
      return vote === undefined ? [] : [[id, vote]]
    })
    if (votes.length > 0) await events.saveVotes(db, person.id, votes)
  }
}

/** Le prochain vendredi, après aujourd'hui, à 20 h à Paris. */
export function nextFridayEvening(now: Date): Date {
  // « 2027-01-15 20:00 » : sv-SE écrit les dates comme ISO.
  const inParis = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })
  const day = new Date(`${inParis.format(now).slice(0, 10)}T00:00:00Z`)
  do day.setUTCDate(day.getUTCDate() + 1)
  while (day.getUTCDay() !== 5)
  const wanted = `${day.toISOString().slice(0, 10)} 20:00`
  // Paris a une ou deux heures d'avance sur UTC selon la saison.
  const summer = new Date(`${wanted.slice(0, 10)}T18:00:00Z`)
  return inParis.format(summer) === wanted ? summer : new Date(`${wanted.slice(0, 10)}T19:00:00Z`)
}
