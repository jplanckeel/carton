// Le choix de la date, sans dépendance à la base de données ni au web.
import type { Vote } from '../types.ts'

/** Une date proposée et les réponses des invités. */
export interface DateOption {
  id: string
  startsAt: Date
  votes: Vote[]
}

/**
 * La date qui arrange le plus de monde : un oui compte double d'un peut-être,
 * puis le plus de oui, puis la plus proche. Renvoie null si aucune date à
 * venir n'arrange un invité.
 */
export function bestDate(options: DateOption[], now: Date): string | null {
  const ranked = options
    .filter((o) => o.startsAt > now)
    .map((o) => ({
      ...o,
      score: o.votes.reduce<number>((sum, v) => sum + v, 0),
      yes: o.votes.filter((v) => v === 2).length,
    }))
    .filter((o) => o.score > 0)
    .sort((a, b) => b.score - a.score || b.yes - a.yes || a.startsAt.getTime() - b.startsAt.getTime())
  return ranked[0]?.id ?? null
}
