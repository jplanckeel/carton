import { beforeAll, describe, expect, it, vi } from 'vitest'
import { day, hour, moment, nextFriday, span } from './dates'
import { deviceOf } from './install'
import { filterLabel, leavesGames, readFilters, search, toggleFilter, understand, writeQuery } from './search'
import { bagText, googleCalendar, invitationText, listText, outlookCalendar, pickedText, whatsapp } from './share'
import { flavors, list, minutes, of, rulesVideo } from './text'
import type { Evening, Game, OwnedGame } from './types'

beforeAll(() => {
  vi.stubGlobal('location', { origin: 'https://carton.test' })
})

const game = (name: string, more: Partial<OwnedGame> = {}): OwnedGame => ({
  id: name,
  name,
  pitch: '',
  kind: 'ambiance',
  weight: 'facile',
  minPlayers: 2,
  maxPlayers: 6,
  bestPlayers: [],
  duration: 30,
  learn: 5,
  minAge: 8,
  steps: [],
  contents: [],
  tags: [],
  imageUrl: '',
  bg: '',
  fg: '',
  spine: '',
  spineFg: '',
  owners: [],
  mine: false,
  ...more,
})

const evening: Evening = {
  slug: 'abc',
  title: '',
  place: '',
  address: '12 rue des Lilas & fils',
  startsAt: '2027-01-15T19:00:00Z',
  endsAt: '2027-01-15T22:30:00Z',
  dates: null,
  tz: 'Europe/Paris',
  expectedPlayers: 4,
  players: 4,
  maxGameMin: 60,
  kinds: [],
  cancelled: false,
  hostName: 'Jérémy',
  isHost: false,
  me: {
    id: 'k',
    name: 'Karim',
    color: '',
    answer: 'yes',
    voted: true,
    dated: true,
    host: false,
    account: true,
    moods: [],
    brings: [],
    votes: {},
    dates: {},
  },
  participants: [
    { id: 'k', name: 'Karim', color: '', answer: 'yes', voted: true, dated: true, host: false, account: true },
  ],
  games: [game('Songes'), game('Virage'), game('Babel')] as Game[],
  candidates: [],
  owners: {},
  fans: null,
  plan: {
    slots: [
      { gameId: 'Songes', start: 0, end: 30, breakAfter: false, fans: 0 },
      { gameId: 'Babel', start: 35, end: 75, breakAfter: false, fans: 0 },
    ],
    end: 75,
    spare: 100,
    bags: [{ participantId: 'k', gameIds: ['Songes', 'Virage'] }],
    atHost: ['Babel'],
    freeHands: [],
    dropped: [],
  },
  pinned: false,
  plays: [],
  scores: {},
  played: {},
}

describe('texte', () => {
  it('énumère et accorde', () => {
    expect(list(['Karim', 'Léa', 'Tom'])).toBe('Karim, Léa et Tom')
    expect(of('Inès')).toBe('d’Inès')
    expect(of('Karim')).toBe('de Karim')
    expect(minutes(90)).toBe('1 h 30')
  })
})

describe('dates', () => {
  it('affiche l’heure de la soirée, quel que soit le téléphone', () => {
    expect(day(evening.startsAt, 'Europe/Paris')).toEqual({ weekday: 'Vendredi', date: '15 janvier' })
    expect(hour(evening.startsAt, 'Europe/Paris')).toBe('20 h')
    expect(hour(evening.startsAt, 'Europe/Paris', 245)).toBe('0 h 05')
    expect(day('2027-05-01T10:00:00Z', 'Europe/Paris').date).toBe('1er mai')
  })
  it('passe minuit', () => {
    const s = span('2027-01-15', '20:00', '00:30')
    expect(new Date(s?.endsAt ?? 0).getTime() - new Date(s?.startsAt ?? 0).getTime()).toBe(4.5 * 3600_000)
  })
  it('propose un vendredi à venir', () => {
    const f = nextFriday(new Date('2027-01-15T12:00:00'))
    expect([f.getDay(), f.getDate()]).toEqual([5, 22])
  })
  it('sait quand la soirée commence', () => {
    expect(moment(evening, Date.parse('2027-01-15T18:00:00Z'))).toBe('before')
    expect(moment(evening, Date.parse('2027-01-15T18:45:00Z'))).toBe('tonight')
    expect(moment(evening, Date.parse('2027-01-16T12:00:00Z'))).toBe('over')
  })
  it('attend la dernière date proposée', () => {
    const open = { ...evening, dates: [{ endsAt: evening.endsAt }, { endsAt: '2027-01-17T22:00:00Z' }] }
    expect(moment(open, Date.parse('2027-01-16T12:00:00Z'))).toBe('before')
    expect(moment(open, Date.parse('2027-01-18T12:00:00Z'))).toBe('over')
  })
})

describe('recherche', () => {
  const lea = { userId: 'l', name: 'Léa', color: '' }
  const games = [
    game('Pêle-Mêle', { duration: 20, maxPlayers: 8 }),
    game('Grand Virage', { kind: 'strategie', duration: 60, mine: true, tags: ['bluff', 'des'], owners: [lea] }),
    game('Le Phare', { kind: 'cooperatif', duration: 45, maxPlayers: 4, minAge: 0, tags: ['mots'] }),
  ]
  const names = (q: string) => search(games, understand(q)).map((g) => g.name)

  it.each([
    ['rigolo à 6 en 30 min', ['Pêle-Mêle']],
    ['stratégie à 4 en 1 h', ['Grand Virage']],
    ['on sera huit', ['Pêle-Mêle']],
    ['en équipe', ['Le Phare']],
    ['chez moi', ['Grand Virage']],
    ['pele', ['Pêle-Mêle']],
    ['le phare', ['Le Phare']],
    ['jeu pour 7 joueurs', ['Pêle-Mêle']],
    ['dès 8 ans', ['Pêle-Mêle', 'Grand Virage']],
    ['bluff', ['Grand Virage']],
    ['', ['Pêle-Mêle', 'Grand Virage', 'Le Phare']],
  ])('comprend « %s »', (q, want) => {
    expect(names(q)).toEqual(want)
  })
  it('montre les critères compris', () => {
    const { filters } = understand('Rigolo, à 6, en 1h30')
    expect(filters.map((f) => filterLabel(f, games))).toEqual(['1 h 30 max', 'À 6', 'Ambiance'])
  })

  const filtered = (url: string) => search(games, readFilters(new URLSearchParams(url))).map((g) => g.name)
  it.each([
    ['genre=ambiance&genre=cooperatif', ['Pêle-Mêle', 'Le Phare']],
    ['genre=ambiance&genre=cooperatif&duree=30', ['Pêle-Mêle']],
    ['motcle=bluff&motcle=mots', ['Grand Virage', 'Le Phare']],
    ['chez=l', ['Grand Virage']],
    ['age=8', ['Pêle-Mêle', 'Grand Virage']],
    ['q=phare&joueurs=4', ['Le Phare']],
    ['genre=inconnu&joueurs=abc', ['Pêle-Mêle', 'Grand Virage', 'Le Phare']],
  ])('filtre avec « %s »', (url, want) => {
    expect(filtered(url)).toEqual(want)
  })

  const toggle = (url: string, key: 'joueurs' | 'genre', value: string) =>
    decodeURIComponent(toggleFilter(new URLSearchParams(url), { key, value }).toString()).replaceAll('+', ' ')
  it('coche et décoche, même un critère écrit dans la phrase', () => {
    expect(toggle('', 'joueurs', '6')).toBe('joueurs=6')
    expect(toggle('joueurs=6', 'joueurs', '4')).toBe('joueurs=4')
    expect(toggle('joueurs=6', 'joueurs', '6')).toBe('')
    expect(toggle('genre=ambiance', 'genre', 'strategie')).toBe('genre=ambiance&genre=strategie')
    expect(toggle('q=phare rigolo à 6', 'joueurs', '4')).toBe('q=phare, rigolo&joueurs=4')
    expect(toggle('q=rigolo à 6', 'genre', 'ambiance')).toBe('q=à 6')
  })
  it('laisse la phrase remplacer le panneau', () => {
    expect(writeQuery(new URLSearchParams('joueurs=4&genre=ambiance'), 'à 6').get('joueurs')).toBeNull()
    expect(writeQuery(new URLSearchParams('genre=ambiance'), 'à 6').get('genre')).toBe('ambiance')
  })
  it('repère les choix qui ne laissent aucun jeu', () => {
    const now = readFilters(new URLSearchParams('joueurs=8&genre=ambiance'))
    expect(leavesGames(games, now, { key: 'genre', value: 'strategie' })).toBe(false)
    expect(leavesGames(games, now, { key: 'joueurs', value: '2' })).toBe(true)
  })
})

describe('partage', () => {
  it('écrit la liste pour WhatsApp', () => {
    expect(listText(evening)).toBe(
      [
        '*Soirée jeux, vendredi 15 janvier*',
        '',
        '*Qui ramène quoi*',
        '• Karim : Songes et Virage',
        '• Déjà sur place : Babel',
        '',
        '*Le programme*',
        '20 h  Songes',
        '20 h 35  Babel',
        '',
        'https://carton.test/s/abc/programme',
      ].join('\n'),
    )
    expect(bagText(evening, 'k')).toContain('tu peux ramener Songes et Virage ?')
    expect(whatsapp('Ça & là\n#1')).toBe('https://wa.me/?text=%C3%87a%20%26%20l%C3%A0%0A%231')
  })
  it('propose les dates, puis annonce celle choisie', () => {
    const option = (id: string, startsAt: string) => ({ id, startsAt, endsAt: startsAt, best: false, votes: null })
    const dates = [option('a', '2027-01-15T19:00:00Z'), option('b', '2027-01-17T13:30:00Z')]
    const text = invitationText({ ...evening, dates })
    expect(text).toContain('• vendredi 15 janvier à 20 h\n• dimanche 17 janvier à 14 h 30')
    expect(pickedText(evening)).toContain('C’est décidé : soirée jeux vendredi 15 janvier à 20 h')
  })
  it('remplit les agendas', () => {
    const g = new URL(googleCalendar(evening)).searchParams
    expect(g.get('dates')).toBe('20270115T190000Z/20270115T223000Z')
    expect(g.get('location')).toBe('12 rue des Lilas & fils')
    expect(g.get('details')).toContain('À apporter pour l’instant : Songes et Virage')
    expect(new URL(outlookCalendar(evening)).searchParams.get('subject')).toBe('Soirée jeux chez Jérémy')
  })
})

it('décrit un jeu en quelques mots', () => {
  expect(flavors(game('Renard', { tags: ['roles', 'bluff'] }))).toEqual(['Ambiance', 'Rôles secrets', 'Bluff'])
  expect(new URL(rulesVideo('Chat & Cie')).searchParams.get('search_query')).toBe('Chat & Cie règle du jeu')
})

describe('installation', () => {
  it('reconnaît un iPad, qui se présente comme un Mac', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15'
    expect(deviceOf(mac, 5)).toBe('apple')
    expect(deviceOf(mac, 0)).toBe('computer')
    expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)', 5)).toBe('apple')
    expect(deviceOf('Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0.0.0', 5)).toBe('android')
  })
})
