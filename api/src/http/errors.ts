import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import pg from 'pg'
import { BggBusyError, BggDisabledError } from '../bgg.ts'
import { log, redact } from '../log.ts'
import { NotFoundError } from '../store/db.ts'

/** Une erreur montrée à la personne. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: string

  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const bad = (message: string) => new ApiError(400, 'invalide', message)
export const malformed = () => bad('La demande est mal formée.')
export const notFound = () => new ApiError(404, 'introuvable', 'Cette page n’existe pas ou plus.')
export const needsAccount = () => new ApiError(401, 'connexion', 'Connecte-toi pour continuer.')
export const hostOnly = () => new ApiError(403, 'hote', 'Seul l’hôte peut faire ce changement.')
export const needsReply = () => new ApiError(403, 'reponse', 'Réponds d’abord à l’invitation.')
export const tooMany = () => new ApiError(429, 'patience', 'Trop d’essais. Attends quelques minutes.')
export const cancelled = () => new ApiError(409, 'annulee', 'Cette soirée est annulée.')
export const tooBig = () => new ApiError(413, 'taille', 'Le contenu envoyé est trop gros.')

/** Traduit une erreur interne en message pour la personne ; undefined si elle est imprévue. */
function translate(err: unknown): ApiError | undefined {
  if (err instanceof ApiError) return err
  if (err instanceof NotFoundError) return notFound()
  if (err instanceof BggDisabledError)
    return new ApiError(501, 'bgg', 'La recherche BoardGameGeek n’est pas activée ici.')
  if (err instanceof BggBusyError)
    return new ApiError(503, 'bgg', 'BoardGameGeek est occupé. Réessaie dans un instant.')
  if (err instanceof pg.DatabaseError)
    switch (err.code) {
      case '23505':
        return new ApiError(409, 'existe', 'C’est déjà enregistré.')
      case '22P02': // identifiant mal formé
      case '23503': // ou qui ne pointe sur rien
        return notFound()
      case '22021': // caractère refusé par la base
        return malformed()
    }
}

export function respondError(err: unknown, c: Context) {
  let e = translate(err)
  if (!e) {
    log.error('erreur interne', { path: redact(c.req.path), err })
    e = new ApiError(500, 'interne', 'Un problème est survenu de notre côté. Réessaie.')
  }
  return c.json({ code: e.code, message: e.message }, e.status)
}
