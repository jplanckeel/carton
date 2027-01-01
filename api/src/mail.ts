// Envoie les codes de connexion par email.
import { createTransport } from 'nodemailer'
import type { Config } from './config.ts'
import { log } from './log.ts'

/** Envoie un email en texte simple. */
export type SendMail = (to: string, subject: string, text: string) => Promise<void>

/** Écrit les emails dans le journal. Réservé au développement. */
export const logMail: SendMail = async (to, subject, body) => {
  log.info('email (non envoyé, mode dev)', { to, subject, body })
}

/** Envoie les emails par un relais, par exemple smtp-relay.brevo.com:587, toujours en connexion chiffrée. */
export function smtpMail({ smtp, mailFrom }: Config): SendMail {
  const implicitTls = smtp.port === 465
  const transport = createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: implicitTls,
    requireTLS: !implicitTls,
    tls: { minVersion: 'TLSv1.2' },
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 15_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
  return async (to, subject, text) => {
    await transport.sendMail({ from: mailFrom, to: { name: '', address: to }, subject, text })
  }
}
