// Lit la configuration dans les variables d'environnement.

export interface Config {
  port: number
  databaseUrl: string
  /** Adresse publique, sans / final. */
  baseUrl: string
  /** Dossier de l'app compilée ; vide en développement. */
  webDir: string
  /** Affiche le code de connexion, cookies sans Secure. */
  dev: boolean
  /** En développement, email du compte ouvert d'office, sans code de connexion. */
  devUser: string
  /** Lit X-Forwarded-For (derrière Traefik). */
  trustProxy: boolean
  smtp: { host: string; port: number; user: string; pass: string }
  mailFrom: string
  bggToken: string
}

export function loadConfig(vars: NodeJS.ProcessEnv = process.env): Config {
  const env = (key: string, fallback = '') => vars[key]?.trim() || fallback
  const port = (key: string, fallback: string) => {
    const n = Number(env(key, fallback))
    if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`${key} doit être un numéro de port`)
    return n
  }
  const config: Config = {
    port: port('PORT', '8080'),
    databaseUrl: env('DATABASE_URL'),
    baseUrl: env('BASE_URL', 'http://localhost:5173').replace(/\/+$/, ''),
    webDir: env('WEB_DIR'),
    dev: env('APP_ENV', 'production') === 'dev',
    devUser: env('DEV_USER').toLowerCase(),
    trustProxy: env('TRUST_PROXY') === 'true',
    smtp: { host: env('SMTP_HOST'), port: port('SMTP_PORT', '587'), user: env('SMTP_USER'), pass: env('SMTP_PASS') },
    mailFrom: env('MAIL_FROM'),
    bggToken: env('BGG_TOKEN'),
  }
  if (!config.databaseUrl) throw new Error('DATABASE_URL est obligatoire')
  if (!/^https?:\/\//.test(config.baseUrl) || !URL.canParse(config.baseUrl))
    throw new Error('BASE_URL doit être une adresse complète, par exemple https://carton.example.fr')
  if (!config.dev && config.devUser)
    throw new Error('DEV_USER ouvre un compte sans code : retire-le, il est réservé à APP_ENV=dev')
  if (!config.dev && (!config.smtp.host || !config.mailFrom))
    throw new Error(
      'SMTP_HOST et MAIL_FROM sont obligatoires en production : sans email, personne ne peut se connecter',
    )
  return config
}
