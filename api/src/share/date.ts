/** La date et l'heure d'une soirée, en toutes lettres et dans son fuseau. */
export function spellDate(date: Date, timeZone: string): { weekday: string; day: string; hour: string } {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const day = Number.parseInt(get('day'), 10)
  const hour = Number.parseInt(get('hour'), 10)
  const minute = get('minute').padStart(2, '0')
  return {
    weekday: get('weekday'), // « vendredi »
    day: `${day === 1 ? '1er' : day} ${get('month')}`, // « 15 janvier »
    hour: minute === '00' ? `${hour} h` : `${hour} h ${minute}`, // « 20 h » ou « 20 h 30 »
  }
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
