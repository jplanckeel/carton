import { expect, test } from 'vitest'
import { nextFridayEvening } from '../src/demo/seed.ts'
import { spellDate } from '../src/share/date.ts'
import { type Invite, toIcs } from '../src/share/ics.ts'
import { drawPreview } from '../src/share/preview.ts'

const start = new Date('2027-01-15T19:00:00Z')
const invite: Invite = {
  uid: 'abc@carton',
  title: 'Soirée jeux, chez Jérémy',
  location: '12 rue des Lilas; Lyon',
  description:
    'Tu apportes : Grand Virage\nhttps://carton.example.fr/s/abc et une très longue suite pour vérifier le pliage des lignes accentuées éééé',
  url: '',
  start,
  end: new Date('2027-01-15T22:30:00Z'),
  updated: start,
  sequence: 2,
  cancelled: false,
}

test('écrit un fichier d’agenda valide', () => {
  const ics = toIcs(invite)
  const unfolded = ics.replaceAll('\r\n ', '')
  for (const line of [
    'DTSTART:20270115T190000Z\r\n',
    'DTEND:20270115T223000Z\r\n',
    'SEQUENCE:2\r\n',
    'SUMMARY:Soirée jeux\\, chez Jérémy',
    'LOCATION:12 rue des Lilas\\; Lyon',
    'Tu apportes : Grand Virage\\nhttps',
    'TRIGGER:-PT2H',
  ])
    expect(unfolded).toContain(line)
  for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
})

test('retire de l’agenda une soirée annulée, sans rappel', () => {
  const ics = toIcs({ ...invite, cancelled: true })
  expect(ics).toContain('METHOD:CANCEL')
  expect(ics).not.toContain('VALARM')
})

test('écrit les dates en français, dans le fuseau de la soirée', () => {
  const date = new Date('2027-02-01T19:30:00Z')
  expect(spellDate(date, 'Europe/Paris')).toEqual({ weekday: 'lundi', day: '1er février', hour: '20 h 30' })
  expect(spellDate(start, 'UTC').hour).toBe('19 h')
  expect(spellDate(new Date('2027-02-01T00:05:00Z'), 'UTC').hour).toBe('0 h 05')
})

test('dessine l’aperçu du lien', async () => {
  const png = await drawPreview({
    kicker: 'Jérémy t’invite à jouer',
    title: 'Vendredi 15 janvier',
    detail: 'Chez Jérémy, à 20 h',
  })
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
})

test('la démo tombe un vendredi à 20 h, été comme hiver', () => {
  expect(nextFridayEvening(new Date('2027-01-01T10:00:00Z')).toISOString()).toBe('2027-01-08T19:00:00.000Z')
  expect(nextFridayEvening(new Date('2027-06-30T23:00:00Z')).toISOString()).toBe('2027-07-02T18:00:00.000Z')
})
