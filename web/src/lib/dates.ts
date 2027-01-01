// Les horaires s'affichent toujours dans le fuseau de la soirée, pas dans celui du téléphone.

function parts(date: Date, tz: string, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: tz }).formatToParts(date))
    out[p.type] = p.value
  return out
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** { weekday: 'Vendredi', date: '15 janvier' } */
export function day(iso: string, tz: string): { weekday: string; date: string } {
  const p = parts(new Date(iso), tz, { weekday: 'long', day: 'numeric', month: 'long' })
  const d = p.day === '1' ? '1er' : p.day
  return { weekday: capital(p.weekday ?? ''), date: `${d} ${p.month}` }
}

/** « vendredi 15 janvier » */
export function dayText(iso: string, tz: string): string {
  const d = day(iso, tz)
  return `${d.weekday.toLowerCase()} ${d.date}`
}

/** « 20 h » ou « 20 h 30 », avec un décalage en minutes si besoin. */
export function hour(iso: string, tz: string, plus = 0): string {
  const p = parts(new Date(new Date(iso).getTime() + plus * 60_000), tz, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const h = Number(p.hour)
  return p.minute === '00' ? `${h} h` : `${h} h ${p.minute}`
}

/** Valeurs pour <input type="date"> et <input type="time">, à l'heure du téléphone. */
export function inputs(date: Date): { date: string; time: string } {
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  }
}

/** Début et fin à partir des champs. Une fin avant le début tombe le lendemain. */
export function span(date: string, from: string, to: string): { startsAt: string; endsAt: string } | null {
  const start = new Date(`${date}T${from}`)
  const end = new Date(`${date}T${to}`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  if (end <= start) end.setDate(end.getDate() + 1)
  return { startsAt: start.toISOString(), endsAt: end.toISOString() }
}

export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'

/** Le prochain vendredi à 20 h, valeur de départ d'une nouvelle soirée. */
export function nextFriday(now = new Date()): Date {
  const d = new Date(now)
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7))
  d.setHours(20, 0, 0, 0)
  return d
}

export type Moment = 'before' | 'tonight' | 'over'

/** La soirée passe en mode « ce soir » une demi-heure avant le début. */
export function moment(
  e: { startsAt: string; endsAt: string; dates?: { endsAt: string }[] | null },
  now = Date.now(),
): Moment {
  // Date à choisir : la soirée reste à venir tant qu'une des dates l'est.
  if (e.dates) return e.dates.some((d) => now < new Date(d.endsAt).getTime()) ? 'before' : 'over'
  if (now < new Date(e.startsAt).getTime() - 30 * 60_000) return 'before'
  return now < new Date(e.endsAt).getTime() + 4 * 3600_000 ? 'tonight' : 'over'
}
