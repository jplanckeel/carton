import { day, dayText, hour } from './dates'
import { NAME } from './site'
import { list, plural } from './text'
import type { Evening, Person } from './types'

export const link = (e: Pick<Evening, 'slug'>, path = '') => `${location.origin}/s/${e.slug}${path}`

export const placeOf = (e: Pick<Evening, 'place' | 'hostName'>) => e.place || `Chez ${e.hostName}`

const inline = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const gameName = (e: Evening, id: string) => e.games.find((g) => g.id === id)?.name ?? ''
const person = (e: Evening, id: string) => e.participants.find((p) => p.id === id)

/** Ouvre WhatsApp avec le message prêt ; la personne choisit à qui l'envoyer. */
export const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export function invitationText(e: Evening): string {
  if (e.dates) {
    const dates = e.dates.map((d) => `• ${dayText(d.startsAt, e.tz)} à ${hour(d.startsAt, e.tz)}`)
    return `Soirée jeux ${inline(placeOf(e))} : quel soir t’arrange ?\n${dates.join('\n')}\nDonne tes dates et choisis tes jeux, sans créer de compte :\n${link(e)}`
  }
  return `Soirée jeux ${dayText(e.startsAt, e.tz)} à ${hour(e.startsAt, e.tz)}, ${inline(placeOf(e))}.\nDis si tu viens et choisis tes jeux, sans créer de compte :\n${link(e)}`
}

/** La date vient d'être choisie : à envoyer au groupe. */
export function pickedText(e: Evening): string {
  return `C’est décidé : soirée jeux ${dayText(e.startsAt, e.tz)} à ${hour(e.startsAt, e.tz)}, ${inline(placeOf(e))}.\nL’agenda, les votes et qui ramène quoi : ${link(e)}`
}

/** Toute la liste, pour le groupe WhatsApp. Les astérisques donnent du gras. */
export function listText(e: Evening): string {
  const d = day(e.startsAt, e.tz)
  const lines = [`*Soirée jeux, ${d.weekday.toLowerCase()} ${d.date}*`, '', '*Qui ramène quoi*']
  for (const b of e.plan?.bags ?? []) {
    lines.push(`• ${person(e, b.participantId)?.name} : ${list(b.gameIds.map((id) => gameName(e, id)))}`)
  }
  if (e.plan?.atHost.length) lines.push(`• Déjà sur place : ${list(e.plan.atHost.map((id) => gameName(e, id)))}`)
  lines.push('', '*Le programme*')
  for (const s of e.plan?.slots ?? []) lines.push(`${hour(e.startsAt, e.tz, s.start)}  ${gameName(e, s.gameId)}`)
  lines.push('', link(e, '/programme'))
  return lines.join('\n')
}

/** Le sac d'une seule personne. */
export function bagText(e: Evening, participantId: string): string {
  const games = e.plan?.bags.find((b) => b.participantId === participantId)?.gameIds ?? []
  const names = list(games.map((id) => gameName(e, id)))
  return `Salut ${person(e, participantId)?.name} ! Pour la soirée jeux de ${dayText(e.startsAt, e.tz)}, tu peux ramener ${names} ?\nLa liste à jour est là : ${link(e, '/sacs')}`
}

export function reminderText(e: Evening, late: Person[]): string {
  const names = list(late.map((p) => p.name))
  if (e.dates)
    return `${names}, quel soir ${late.length > 1 ? 'vous arrange' : 't’arrange'} pour la soirée jeux ?\nÇa prend une minute : ${link(e)}`
  return `${names}, il ne manque que ${late.length > 1 ? 'vos votes' : 'ton vote'} pour la soirée jeux de ${dayText(e.startsAt, e.tz)}.\nÇa prend une minute : ${link(e)}`
}

export function groupText(name: string, slug: string): string {
  return `Rejoins « ${name} » sur ${NAME}, on y partage nos jeux de société :\n${location.origin}/g/${slug}`
}

// ---- Agenda

const compact = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '')

function agenda(e: Evening) {
  const mine = e.plan?.bags.find((b) => b.participantId === e.me?.id)?.gameIds ?? []
  const bring = mine.length ? `À apporter pour l’instant : ${list(mine.map((id) => gameName(e, id)))}\n` : ''
  return {
    title: e.title || `Soirée jeux chez ${e.hostName}`,
    where: e.address || placeOf(e),
    details: `${bring}Programme et sacs à jour : ${link(e)}`,
  }
}

export function googleCalendar(e: Evening): string {
  const a = agenda(e)
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: a.title,
    dates: `${compact(e.startsAt)}/${compact(e.endsAt)}`,
    ctz: e.tz,
    location: a.where,
    details: a.details,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}

export function outlookCalendar(e: Evening): string {
  const a = agenda(e)
  // Outlook ne comprend pas « + » comme une espace : on encode à la main.
  const q = Object.entries({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: a.title,
    startdt: e.startsAt,
    enddt: e.endsAt,
    location: a.where,
    body: a.details,
  }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
  return `https://outlook.live.com/calendar/0/action/compose?${q.join('&')}`
}

/** Fichier d'agenda standard : iPhone, Mac, Samsung, Proton… */
export const icsFile = (e: Pick<Evening, 'slug'>) => `/s/${e.slug}/agenda.ics`

export const isApple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent)

// ---- Vote

/** « Tom et Maud doivent voter ». Tant que la date n'est pas choisie, on attend d'abord les dates. */
export function waiting(e: Evening): Person[] {
  if (e.dates) return e.participants.filter((p) => p.answer !== 'no' && !p.dated)
  return e.participants.filter((p) => p.answer !== 'no' && (p.answer === 'pending' || !p.voted) && p.id !== e.me?.id)
}

export const boxes = (n: number) => plural(n, 'boîte', 'boîtes')
