import { randomInt } from 'node:crypto'
import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { z } from 'zod'
import { PAWN_COLORS } from '../domain/rules.ts'
import { log } from '../log.ts'
import { NAME } from '../site.ts'
import * as accounts from '../store/accounts.ts'
import { claimGuest } from '../store/events.ts'
import {
  cleanName,
  clientIp,
  GUEST,
  getUser,
  getVisitor,
  hash,
  isOneOf,
  limit,
  newToken,
  putCookie,
  readBody,
  SESSION,
  type Services,
} from './context.ts'
import { ApiError, bad } from './errors.ts'
import { HOUR, MINUTE } from './limit.ts'

const CODE_TTL = 10 * MINUTE

function cleanEmail(raw: string): string {
  const email = raw.trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:".]+(\.[^\s@<>()[\]\\,;:".]+)+$/.test(email))
    throw bad('Cette adresse email ne semble pas valide.')
  return email
}

export function accountRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  app.post('/auth/code', async (c) => {
    const email = cleanEmail((await readBody(c, z.strictObject({ email: z.string() }))).email)
    limit(s, `code-ip:${clientIp(c, s)}`, 20, HOUR)
    limit(s, `code:${email}`, 5, 15 * MINUTE)
    const code = String(randomInt(1_000_000)).padStart(6, '0')
    await accounts.saveLoginCode(db, email, hash(`${email}:${code}`), CODE_TTL)
    const text = `Bonjour,\n\nVoici ton code pour entrer dans ${NAME} : ${code}\n\nIl est valable 10 minutes. Si tu n'as rien demandé, ignore cet email.\n`
    try {
      await s.sendMail(email, `${code} est ton code ${NAME}`, text)
    } catch (err) {
      log.error("envoi d'email", { err })
      throw new ApiError(502, 'email', 'L’email n’est pas parti. Réessaie dans un instant.')
    }
    return c.json(s.config.dev ? { devCode: code } : {})
  })

  app.post('/auth/verify', async (c) => {
    const input = await readBody(c, z.strictObject({ email: z.string(), code: z.string() }))
    const email = cleanEmail(input.email)
    limit(s, `verify:${clientIp(c, s)}`, 30, 15 * MINUTE)
    const code = input.code.replace(/\s/g, '')
    if (!(await accounts.useLoginCode(db, email, hash(`${email}:${code}`))))
      throw new ApiError(401, 'code', 'Ce code n’est pas bon ou a expiré. Demande-en un nouveau.')
    const user = await accounts.upsertUser(db, email)
    const token = newToken()
    await accounts.createSession(db, hash(token), user.id, SESSION.ttl)
    putCookie(c, s, SESSION, token)
    // Les soirées suivies comme invité rejoignent le compte.
    const guest = getCookie(c, GUEST.name)
    if (guest) await claimGuest(db, user.id, hash(guest))
    return c.json(user)
  })

  app.post('/auth/logout', async (c) => {
    const session = getCookie(c, SESSION.name)
    if (session) await accounts.deleteSession(db, hash(session))
    putCookie(c, s, SESSION, '')
    return c.body(null, 204)
  })

  app.get('/me', async (c) => c.json({ user: (await getVisitor(c, s)).user }))

  app.patch('/me', async (c) => {
    const user = await getUser(c, s)
    const input = await readBody(c, z.strictObject({ name: z.string(), color: z.string() }))
    const name = cleanName(input.name)
    if (!isOneOf(PAWN_COLORS, input.color)) throw bad('Cette couleur de pion n’existe pas.')
    return c.json(await accounts.updateUser(db, user.id, name, input.color))
  })

  app.delete('/me', async (c) => {
    const user = await getUser(c, s)
    await accounts.deleteUser(db, user.id)
    putCookie(c, s, SESSION, '')
    return c.body(null, 204)
  })

  return app
}
