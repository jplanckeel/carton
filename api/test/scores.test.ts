import { expect, test } from 'vitest'
import { scoreLines, scoreSheet } from '../src/domain/scores.ts'

test('un jeu connu a ses propres lignes, quelle que soit la façon de l’écrire', () => {
  expect(scoreLines('7 Wonders')).toContain('Guildes')
  expect(scoreLines(' les aventuriers du rail : EUROPE ')).toContain('Gares restantes (4 chacune)')
  expect(scoreLines('CATAN')).toEqual(scoreLines('Les colons de Catane'))
})

test('un jeu inconnu, ou dont le nom ressemble, n’en a pas', () => {
  expect(scoreLines('Songes')).toBeUndefined()
  expect(scoreLines('7 Wonders Architects')).toBeUndefined()
  expect(scoreLines('')).toBeUndefined()
})

const mark = (line: string, participantId: string, points: number) => ({ gameId: 'g', line, participantId, points })

test('les totaux suivent les lignes de la fiche', () => {
  const game = { id: 'g', kind: 'strategie' as const, scoreLines: ['Cartes', 'Malus'] }
  const marks = [
    mark('Cartes', 'lea', 12),
    mark('Malus', 'lea', -3),
    mark('Cartes', 'tom', 0),
    mark('Retirée', 'tom', 50),
  ]
  const sheet = scoreSheet(game, [...marks, { ...mark('Cartes', 'lea', 99), gameId: 'autre' }])
  expect(sheet).toEqual({
    rounds: false,
    lines: ['Cartes', 'Malus'],
    points: { Cartes: { lea: 12, tom: 0 }, Malus: { lea: -3 } },
    totals: { lea: 9, tom: 0 },
  })
})

test('sans lignes connues, il y a toujours une manche d’avance', () => {
  const game = { id: 'g', kind: 'ambiance' as const }
  expect(scoreSheet(game, [])).toMatchObject({ rounds: true, lines: ['1', '2', '3'], totals: {} })
  expect(scoreSheet(game, [mark('3', 'lea', 4)])?.lines).toHaveLength(4)
  expect(scoreSheet(game, [mark('30', 'lea', 4)])?.lines).toHaveLength(30)
})

test('un coopératif n’a une feuille que si on lui a écrit des lignes', () => {
  expect(scoreSheet({ id: 'g', kind: 'cooperatif' }, [])).toBeUndefined()
  expect(scoreSheet({ id: 'g', kind: 'cooperatif', scoreLines: ['Étoiles'] }, [])?.lines).toEqual(['Étoiles'])
})
