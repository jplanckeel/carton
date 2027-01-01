// Ce qui sort de Carton par le lien d'une soirée : agenda, image et balises d'aperçu.
import { Hono } from 'hono'
import { buildPlan } from '../domain/planner.ts'
import { isComing } from '../domain/rules.ts'
import { capital, spellDate } from '../share/date.ts'
import { toIcs } from '../share/ics.ts'
import { drawPreview } from '../share/preview.ts'
import { type Event, eventBySlug, eventDates, hostName } from '../store/events.ts'
import { clientIp, getVisitor, limit, type Services } from './context.ts'
import { bad } from './errors.ts'
import { loadEvening, planInput } from './evening.ts'
import { MINUTE } from './limit.ts'

const placeOf = (e: Event, host: string) => e.place || `Chez ${host}`
const titleOf = (e: Event, host: string) => e.title || `Soirée jeux chez ${host}`

export function shareRoutes(s: Services) {
  const app = new Hono()
  const { db } = s

  // La soirée pour l'agenda, avec ce que la personne doit apporter.
  app.get('/s/:slug/agenda.ics', async (c) => {
    const visitor = await getVisitor(c, s)
    const event = await eventBySlug(db, c.req.param('slug'))
    if (event.pickingDate) throw bad('La date n’est pas encore choisie.')
    const l = await loadEvening(db, event, visitor)
    const host = await hostName(db, event)
    const url = `${s.config.baseUrl}/s/${event.slug}`
    let location = placeOf(event, host)
    const description: string[] = []
    if (l.me && isComing(l.me.answer)) {
      location = event.address || location
      const bag = buildPlan(planInput(l)).bags.find((b) => b.participantId === l.me?.id)
      const names = bag?.gameIds.map((id) => l.games.find((g) => g.id === id)?.name)
      if (names) description.push(`À apporter pour l’instant : ${names.join(', ')}`)
    }
    description.push(`Programme et sacs à jour : ${url}`)
    const ics = toIcs({
      uid: `${event.id}@carton`,
      title: titleOf(event, host),
      location,
      description: description.join('\n'),
      url,
      start: event.startsAt,
      end: event.endsAt,
      updated: new Date(),
      sequence: event.sequence,
      cancelled: event.cancelled,
    })
    return c.body(ics, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="soiree-carton.ics"',
      'Cache-Control': 'private, no-store',
    })
  })

  // L'image affichée dans WhatsApp. Elle ne montre jamais l'adresse.
  app.get('/s/:slug/apercu.png', async (c) => {
    const event = await eventBySlug(db, c.req.param('slug'))
    const host = await hostName(db, event)
    limit(s, `preview:${clientIp(c, s)}`, 60, MINUTE)
    const when = spellDate(event.startsAt, event.tz)
    const choices = event.pickingDate ? (await eventDates(db, event.id)).length : 0
    const png = await drawPreview({
      kicker: event.cancelled ? 'Soirée annulée' : `${host} t’invite à jouer`,
      // « Vendredi » puis « 15 janvier », sans couper la date.
      title: choices ? 'Quel soir t’arrange\u00a0?' : `${capital(when.weekday)} ${when.day.replaceAll(' ', '\u00a0')}`,
      detail: `${placeOf(event, host)}, ${choices ? `${choices} dates au choix` : `à ${when.hour}`}`,
    })
    return c.body(new Uint8Array(png), 200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' })
  })

  return app
}

/** Les balises lues par WhatsApp, Messages et les autres pour afficher un aperçu du lien. */
export async function previewTags(s: Services, slug: string): Promise<string> {
  const e = await eventBySlug(s.db, slug)
  const host = await hostName(s.db, e)
  const when = spellDate(e.startsAt, e.tz)
  const url = `${s.config.baseUrl}/s/${e.slug}`
  const tags = {
    'og:type': 'website',
    'og:site_name': 'Carton',
    'og:locale': 'fr_FR',
    'og:title': titleOf(e, host),
    'og:description': e.cancelled
      ? 'Cette soirée est annulée.'
      : e.pickingDate
        ? 'Plusieurs dates sont proposées. Dis lesquelles te vont et choisis tes jeux, sans créer de compte.'
        : `${capital(when.weekday)} ${when.day} à ${when.hour}. Dis si tu viens et choisis tes jeux, sans créer de compte.`,
    'og:url': url,
    'og:image': `${url}/apercu.png?v=${e.sequence}`,
    'og:image:width': '1200',
    'og:image:height': '630',
    'twitter:card': 'summary_large_image',
  }
  return Object.entries(tags)
    .map(([name, value]) => `<meta property="${name}" content="${escapeHtml(value)}" />\n    `)
    .join('')
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
