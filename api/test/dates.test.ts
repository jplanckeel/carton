import { expect, test } from 'vitest'
import { bestDate, type DateOption } from '../src/domain/dates.ts'
import type { Vote } from '../src/types.ts'

const now = new Date('2027-01-10T12:00:00Z')
const option = (id: string, day: number, votes: Vote[]): DateOption => ({
  id,
  startsAt: new Date(Date.UTC(2027, 0, day, 19)),
  votes,
})

test('la date qui arrange le plus de monde gagne', () => {
  expect(bestDate([option('ven', 15, [2, 0, 1]), option('sam', 16, [2, 2, 0])], now)).toBe('sam')
})

test('à égalité, le plus de oui, puis la plus proche', () => {
  expect(bestDate([option('ven', 15, [1, 1]), option('sam', 16, [2, 0])], now)).toBe('sam')
  expect(bestDate([option('sam', 16, [2]), option('ven', 15, [2])], now)).toBe('ven')
})

test('ni une date passée, ni une date que personne ne veut', () => {
  expect(bestDate([option('hier', 9, [2, 2]), option('ven', 15, [1])], now)).toBe('ven')
  expect(bestDate([option('ven', 15, [0, 0]), option('sam', 16, [])], now)).toBeNull()
})
