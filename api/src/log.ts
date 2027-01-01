// Journal : une ligne JSON par évènement.
import { inspect } from 'node:util'

type Level = 'INFO' | 'WARN' | 'ERROR'

function write(level: Level, msg: string, data: Record<string, unknown> = {}) {
  const fields = Object.entries(data).map(([k, v]) => [k, v instanceof Error ? inspect(v) : v])
  console.log(JSON.stringify({ time: new Date(), level, msg, ...Object.fromEntries(fields) }))
}

export const log = {
  info: (msg: string, data?: Record<string, unknown>) => write('INFO', msg, data),
  warn: (msg: string, data?: Record<string, unknown>) => write('WARN', msg, data),
  error: (msg: string, data?: Record<string, unknown>) => write('ERROR', msg, data),
}

/** Masque les liens secrets dans le journal. */
export function redact(path: string): string {
  const secretAfter = new Set(['s', 'g', 'events', 'groups'])
  return path
    .split('/')
    .map((part, i, all) => (secretAfter.has(all[i - 1] ?? '') && part.length > 4 ? `${part.slice(0, 4)}…` : part))
    .join('/')
}
