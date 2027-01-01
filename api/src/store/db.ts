// Connexion à PostgreSQL, migrations et petites aides de requête.
import { readdir, readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import pg from 'pg'
import { log } from '../log.ts'

export type Db = pg.Pool
/** La base, ou une transaction en cours. */
export type Queryable = Pick<pg.Pool, 'query'>

/** Ce qu'on cherche n'existe pas. */
export class NotFoundError extends Error {
  constructor() {
    super('introuvable')
  }
}

/**
 * Se connecte à la base, en réessayant le temps qu'elle démarre, puis applique
 * les migrations.
 */
export async function openDb(url: string): Promise<Db> {
  const db = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 })
  // Une connexion inactive coupée par la base ne doit pas arrêter le serveur.
  db.on('error', (err) => log.warn('connexion à la base perdue', { err }))
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await db.query('SELECT 1')
        break
      } catch (err) {
        if (attempt === 15) throw new Error('base injoignable', { cause: err })
        await wait(1000)
      }
    }
    await migrate(db)
    return db
  } catch (err) {
    await db.end()
    throw err
  }
}

const MIGRATIONS = new URL('./migrations/', import.meta.url)

async function migrate(db: Db) {
  const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort()
  await transaction(db, async (tx) => {
    // Un verrou évite que deux instances migrent en même temps.
    await tx.query('SELECT pg_advisory_xact_lock(727866)')
    await tx.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    const applied = await many<{ name: string }>(tx, 'SELECT name FROM schema_migrations')
    for (const file of files) {
      const name = `migrations/${file}`
      if (applied.some((m) => m.name === name)) continue
      try {
        await tx.query(await readFile(new URL(file, MIGRATIONS), 'utf8'))
      } catch (err) {
        throw new Error(`migration ${name}`, { cause: err })
      }
      await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
    }
  })
}

/** Exécute plusieurs requêtes d'un bloc : tout passe, ou rien. */
export async function transaction<T>(db: Db, run: (tx: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect()
  let broken: Error | undefined
  try {
    await client.query('BEGIN')
    const out = await run(client)
    await client.query('COMMIT')
    return out
  } catch (err) {
    await client.query('ROLLBACK').catch((e: Error) => {
      broken = e
    })
    throw err
  } finally {
    client.release(broken)
  }
}

export async function many<T extends object>(db: Queryable, sql: string, args: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, args)).rows
}

/** La première ligne, ou undefined. */
export async function first<T extends object>(
  db: Queryable,
  sql: string,
  args: unknown[] = [],
): Promise<T | undefined> {
  return (await many<T>(db, sql, args))[0]
}

/** La première ligne, ou NotFoundError. */
export async function one<T extends object>(db: Queryable, sql: string, args: unknown[] = []): Promise<T> {
  const row = await first<T>(db, sql, args)
  if (!row) throw new NotFoundError()
  return row
}

/** Exécute une écriture qui doit toucher au moins une ligne, sinon NotFoundError. */
export async function change(db: Queryable, sql: string, args: unknown[] = []): Promise<void> {
  const { rowCount } = await db.query(sql, args)
  if (!rowCount) throw new NotFoundError()
}
