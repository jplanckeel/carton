// Ce dont les routes ont besoin : services, lecture des demandes, visiteur.
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import type { z } from 'zod'
import type { Bgg } from '../bgg.ts'
import type { Config } from '../config.ts'
import type { SendMail } from '../mail.ts'
import { sessionUser, upsertUser } from '../store/accounts.ts'
import type { Db } from '../store/db.ts'
import type { User } from '../types.ts'
import { bad, malformed, needsAccount, tooMany } from './errors.ts'
import { DAY, type Limiter } from './limit.ts'

export interface Services {
  config: Config
  db: Db
  sendMail: SendMail
  bgg: Bgg
  limiter: Limiter
}

// ---- Jetons et cookies

export const SESSION = { name: 'carton_session', ttl: 90 * DAY }
export const GUEST = { name: 'carton_invite', ttl: 365 * DAY }

export const hash = (s: string) => createHash('sha256').update(s).digest()
export const newToken = () => randomBytes(32).toString('base64url')

/** Un identifiant de lien impossible à deviner (près de 80 bits), sans caractères ambigus. */
export function newSlug(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join('')
}

/** Pose un cookie ; une valeur vide l'efface. */
export function putCookie(c: Context, s: Services, cookie: { name: string; ttl: number }, value: string) {
  setCookie(c, cookie.name, value, {
    path: '/',
    httpOnly: true,
    secure: !s.config.dev,
    sameSite: 'Lax',
    maxAge: value ? cookie.ttl / 1000 : 0,
  })
}

// ---- La personne en face

/** Un compte, un invité reconnu par son cookie, les deux, ou personne. */
export interface Visitor {
  user: User | null
  guest: Buffer | null
}

export async function getVisitor(c: Context, s: Services): Promise<Visitor> {
  const guest = getCookie(c, GUEST.name)
  const session = getCookie(c, SESSION.name)
  let user = (session && (await sessionUser(s.db, hash(session)))) || null
  if (!user && s.config.dev && s.config.devUser) user = await upsertUser(s.db, s.config.devUser)
  return { guest: guest ? hash(guest) : null, user }
}

/** Le compte de la personne, ou une erreur si elle n'est pas connectée. */
export async function getUser(c: Context, s: Services): Promise<User> {
  const { user } = await getVisitor(c, s)
  if (!user) throw needsAccount()
  return user
}

/**
 * L'adresse du visiteur. Derrière un proxy de confiance, c'est la dernière de
 * X-Forwarded-For : les précédentes peuvent être inventées.
 */
export function clientIp(c: Context, s: Services): string {
  const forwarded = s.config.trustProxy && c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim()
  return forwarded || (getConnInfo(c).remote.address ?? '')
}

export function limit(s: Services, key: string, max: number, per: number) {
  if (!s.limiter.allow(key, max, per)) throw tooMany()
}

// ---- Lecture et contrôle des données reçues

export async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> {
  const body = await c.req.json().catch((err) => {
    if (err instanceof SyntaxError) throw malformed()
    throw err
  })
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw malformed()
  return parsed.data
}

/** Enlève les espaces en trop. */
export const tidy = (s: string) => s.trim().replace(/\s+/g, ' ')

/** Vérifie la longueur d'un texte saisi. */
export function checkLength(s: string, max: number, what: string) {
  if ([...s].length > max) throw bad(`${what} est trop long (${max} caractères au plus).`)
}

export function cleanName(raw: string): string {
  const name = tidy(raw)
  if (!name) throw bad('Il manque le prénom.')
  checkLength(name, 30, 'Le prénom')
  return name
}

/** Vérifie qu'une valeur fait partie d'une liste, et précise son type. */
export const isOneOf = <T>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value)
