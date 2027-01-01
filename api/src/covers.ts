// Ajoute leur couverture aux fiches déjà en base avec BoardGameGeek.
import type { Bgg, ImportedGame } from './bgg.ts'
import type { CoverlessGame } from './store/games.ts'

/** BoardGameGeek refuse les demandes de plus de vingt fiches. */
const BATCH = 20

/** Renvoie le nombre de couvertures ajoutées et les noms des jeux restés sans. */
export async function addCovers(
  todo: CoverlessGame[],
  bgg: Pick<Bgg, 'games'>,
  save: (game: ImportedGame) => Promise<void>,
): Promise<{ done: number; missing: string[] }> {
  const found = new Set<number | undefined>()
  for (let i = 0; i < todo.length; i += BATCH) {
    for (const game of await bgg.games(todo.slice(i, i + BATCH).map((g) => g.bggId))) {
      if (!game.imageUrl) continue
      await save(game)
      found.add(game.bggId)
    }
  }
  return { done: found.size, missing: todo.filter((g) => !found.has(g.bggId)).map((g) => g.name) }
}
