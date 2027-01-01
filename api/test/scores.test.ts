import { expect, test } from 'vitest'
import { scoreLines } from '../src/domain/scores.ts'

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
