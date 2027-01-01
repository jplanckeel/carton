// Ajoute des couvertures avec un faux BoardGameGeek.
import { expect, test } from 'vitest'
import type { ImportedGame } from '../src/bgg.ts'
import { addCovers } from '../src/covers.ts'
import type { CoverlessGame } from '../src/store/games.ts'

const COVER = 'https://cf.geekdo-images.com/x.jpg'

test('avance par lots de vingt, et signale les jeux restés sans couverture', async () => {
  const todo: CoverlessGame[] = Array.from({ length: 21 }, (_, i) => ({ bggId: i + 1, name: `Jeu ${i + 1}` }))
  const batches: number[] = []
  const saved: number[] = []
  const bgg = {
    games: async (ids: number[]) => {
      batches.push(ids.length)
      // Le 3 est inconnu, le 4 n'a pas d'image.
      return ids
        .filter((id) => id !== 3)
        .map((bggId) => ({ bggId, imageUrl: bggId === 4 ? '' : COVER }) as ImportedGame)
    },
  }
  const result = await addCovers(todo, bgg, async (g) => void saved.push(g.bggId ?? 0))
  expect(batches).toEqual([20, 1])
  expect(saved).toHaveLength(19)
  expect(result).toEqual({ done: 19, missing: ['Jeu 3', 'Jeu 4'] })
})
