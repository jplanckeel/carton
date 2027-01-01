import { NAME } from '../site.ts'
/** Une soirée prête à être ajoutée à un agenda. */
export interface Invite {
  uid: string
  title: string
  location: string
  description: string
  url: string
  start: Date
  end: Date
  updated: Date
  sequence: number
  cancelled: boolean
}

/** Renvoie la soirée au format iCalendar (RFC 5545), lu par Apple Calendrier, Google Agenda, Outlook et les autres. */
export function toIcs(i: Invite): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${NAME}//Soirees jeux//FR`,
    'CALSCALE:GREGORIAN',
    `METHOD:${i.cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${i.uid}`,
    `DTSTAMP:${utc(i.updated)}`,
    `DTSTART:${utc(i.start)}`,
    `DTEND:${utc(i.end)}`,
    `SEQUENCE:${i.sequence}`,
    `STATUS:${i.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escapeText(i.title)}`,
  ]
  if (i.location) lines.push(`LOCATION:${escapeText(i.location)}`)
  if (i.description) lines.push(`DESCRIPTION:${escapeText(i.description)}`)
  if (i.url) lines.push(`URL:${i.url}`)
  if (!i.cancelled)
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT2H', `DESCRIPTION:${escapeText(i.title)}`, 'END:VALARM')
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.map((l) => `${fold(l)}\r\n`).join('')
}

/** « 20270115T190000Z » */
const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '')

const escapeText = (s: string) =>
  s
    .replace(/[\\;,]/g, (c) => `\\${c}`)
    .replace(/\r?\n/g, '\\n')
    .replaceAll('\r', '')

/** Coupe les lignes à 75 octets sans casser un caractère accentué. */
function fold(line: string): string {
  let out = ''
  let bytes = 0
  for (const char of line) {
    const size = Buffer.byteLength(char)
    if (bytes + size > 75) {
      out += '\r\n '
      bytes = 1
    }
    out += char
    bytes += size
  }
  return out
}
