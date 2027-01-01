import { timingSafeEqual } from 'node:crypto'
import type { User } from '../types.ts'
import { change, type Db, first, one, type Queryable, transaction } from './db.ts'

const USER = `id, email, name, color, created_at AS "createdAt"`
const MAX_ATTEMPTS = 5

const after = (ms: number) => new Date(Date.now() + ms)

/** Remplace le code en attente pour cet email. */
export async function saveLoginCode(db: Queryable, email: string, hash: Buffer, ttl: number) {
  await db.query(
    `INSERT INTO login_codes (email, code_hash, expires_at) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET code_hash = $2, expires_at = $3, attempts = 0, created_at = now()`,
    [email, hash, after(ttl)],
  )
}

/** Vérifie un code. Il n'est valable qu'une fois et pour cinq essais. */
export function useLoginCode(db: Db, email: string, hash: Buffer): Promise<boolean> {
  return transaction(db, async (tx) => {
    const code = await first<{ hash: Buffer; attempts: number }>(
      tx,
      `UPDATE login_codes SET attempts = attempts + 1
       WHERE email = $1 AND expires_at > now() RETURNING code_hash AS hash, attempts`,
      [email],
    )
    if (!code) return false
    const ok = code.attempts <= MAX_ATTEMPTS && timingSafeEqual(code.hash, hash)
    if (ok || code.attempts >= MAX_ATTEMPTS) await tx.query('DELETE FROM login_codes WHERE email = $1', [email])
    return ok
  })
}

/** Renvoie le compte de cet email, en le créant au besoin. */
export const upsertUser = (db: Queryable, email: string) =>
  one<User>(
    db,
    `INSERT INTO users (email) VALUES ($1)
     ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING ${USER}`,
    [email],
  )

/** Change le prénom et la couleur du pion. */
export function updateUser(db: Db, id: string, name: string, color: string): Promise<User> {
  return transaction(db, async (tx) => {
    const user = await one<User>(tx, `UPDATE users SET name = $2, color = $3 WHERE id = $1 RETURNING ${USER}`, [
      id,
      name,
      color,
    ])
    await tx.query(
      `UPDATE participants p SET name = $2 FROM events e
       WHERE e.id = p.event_id AND p.user_id = $1 AND e.ends_at > now()`,
      [id, name],
    )
    return user
  })
}

/** Supprime un compte et tout ce qui lui appartient. */
export const deleteUser = (db: Queryable, id: string) => change(db, 'DELETE FROM users WHERE id = $1', [id])

export async function createSession(db: Queryable, hash: Buffer, userId: string, ttl: number) {
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hash,
    userId,
    after(ttl),
  ])
}

/** Renvoie le compte lié à une session valide. */
export const sessionUser = (db: Queryable, hash: Buffer) =>
  first<User>(
    db,
    `SELECT ${USER} FROM users WHERE id = (SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now())`,
    [hash],
  )

export async function deleteSession(db: Queryable, hash: Buffer) {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hash])
}

/** Efface les codes et sessions expirés, et les soirées terminées depuis plus d'un an. */
export async function cleanup(db: Queryable) {
  await db.query('DELETE FROM login_codes WHERE expires_at < now()')
  await db.query('DELETE FROM sessions WHERE expires_at < now()')
  await db.query(`DELETE FROM events WHERE ends_at < now() - interval '1 year'`)
}

/** Compte les comptes hors démo. */
export async function countRealUsers(db: Queryable): Promise<number> {
  const { n } = await one<{ n: number }>(
    db,
    `SELECT count(*)::int AS n FROM users WHERE email NOT LIKE '%@carton.local'`,
  )
  return n
}
