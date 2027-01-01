import type { Group, Member } from '../types.ts'
import { change, type Db, many, one, type Queryable, transaction } from './db.ts'

type GroupRow = Omit<Group, 'members'>

const withMembers = async (db: Queryable, g: GroupRow): Promise<Group> => ({
  ...g,
  members: await many<Member>(
    db,
    `SELECT u.id AS "userId", u.name, u.color, (SELECT count(*)::int FROM collection c WHERE c.user_id = u.id) AS games
     FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = $1 ORDER BY m.joined_at`,
    [g.id],
  ),
})

/** Crée un groupe dont l'auteur est le premier membre. */
export function createGroup(db: Db, name: string, slug: string, ownerId: string): Promise<Group> {
  return transaction(db, async (tx) => {
    const group = await one<GroupRow>(
      tx,
      'INSERT INTO groups (name, slug, owner_id) VALUES ($1, $2, $3) RETURNING id, name, slug',
      [name, slug, ownerId],
    )
    await joinGroup(tx, group.id, ownerId)
    return withMembers(tx, group)
  })
}

/** Renvoie un groupe par son lien d'invitation. */
export async function groupBySlug(db: Queryable, slug: string): Promise<Group> {
  return withMembers(db, await one<GroupRow>(db, 'SELECT id, name, slug FROM groups WHERE slug = $1', [slug]))
}

/** Liste les groupes d'un compte. */
export async function userGroups(db: Queryable, userId: string): Promise<Group[]> {
  const rows = await many<GroupRow>(
    db,
    `SELECT g.id, g.name, g.slug FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE m.user_id = $1 ORDER BY g.created_at`,
    [userId],
  )
  return Promise.all(rows.map((g) => withMembers(db, g)))
}

export async function isMember(db: Queryable, groupId: string, userId: string): Promise<boolean> {
  const { ok } = await one<{ ok: boolean }>(
    db,
    'SELECT EXISTS (SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2) AS ok',
    [groupId, userId],
  )
  return ok
}

export async function joinGroup(db: Queryable, groupId: string, userId: string) {
  await db.query('INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
    groupId,
    userId,
  ])
}

/** Retire un membre ; le groupe disparaît avec son dernier membre. */
export function leaveGroup(db: Db, groupId: string, userId: string): Promise<void> {
  return transaction(db, async (tx) => {
    await change(tx, 'DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, userId])
    await tx.query(
      'DELETE FROM groups g WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = g.id)',
      [groupId],
    )
  })
}
