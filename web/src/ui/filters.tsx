import type { ReactNode } from 'react'
import { type Filter, type FilterKey, friends, leavesGames, ME, type readFilters } from '@/lib/search'
import { KINDS, minutes, plural, TAGS, WEIGHTS } from '@/lib/text'
import type { OwnedGame } from '@/lib/types'
import { Primary, Secondary, Sheet } from './kit'
import { Pawn } from './pawn'

interface Option {
  id: string
  label: ReactNode
}

const PLAYERS = [1, 2, 3, 4, 5, 6, 7, 8]
const DURATIONS = [30, 60, 90, 120]
const AGES = [6, 8, 10, 12]

interface FilterSheetProps {
  games: OwnedGame[]
  me: string
  criteria: ReturnType<typeof readFilters>
  /** Combien de jeux passent les filtres. */
  found: number
  onToggle: (filter: Filter) => void
  onClear: () => void
  onClose: () => void
}

/** Le panneau des filtres. Chaque choix s'applique tout de suite. */
export function FilterSheet({ games, me, criteria, found, onToggle, onClear, onClose }: FilterSheetProps) {
  const { filters } = criteria
  const isOn = (key: FilterKey, value: string) => filters.some((f) => f.key === key && f.value === value)
  /** Les valeurs habituelles, plus celle écrite dans la recherche. */
  const numbers = (key: FilterKey, usual: number[], label: (n: number) => string): Option[] =>
    [...new Set([...usual, ...filters.filter((f) => f.key === key).map((f) => Number(f.value))])]
      .sort((a, b) => a - b)
      .map((n) => ({ id: String(n), label: label(n) }))

  const group = (key: FilterKey, title: string, options: Option[], inline = false) => (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-lg font-bold">{title}</legend>
      <div className={inline ? 'grid auto-cols-fr grid-flow-col gap-1.5' : 'flex flex-wrap gap-2'}>
        {options.map((o) => {
          const on = isOn(key, o.id)
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              disabled={!on && !leavesGames(games, criteria, { key, value: o.id })}
              onClick={() => onToggle({ key, value: o.id })}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-[14px] font-semibold disabled:opacity-40 ${inline ? 'px-1' : 'px-4'} ${
                on ? 'bg-primary text-primary-ink' : 'bg-soft text-ink'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )

  const others = friends(games, me)
  const tags = TAGS.filter((t) => games.some((g) => g.tags.includes(t.id)))
  return (
    <Sheet title="Filtrer les jeux" onClose={onClose}>
      <div className="flex flex-col gap-5">
        {group('joueurs', 'Combien de joueurs', numbers('joueurs', PLAYERS, String), true)}
        {group('duree', 'Durée maximum', numbers('duree', DURATIONS, minutes), true)}
        {group('genre', 'Genre', KINDS)}
        {group('difficulte', 'Difficulté', WEIGHTS)}
        {group(
          'age',
          'Âge du plus jeune',
          numbers('age', AGES, (n) => `${n} ans`),
          true,
        )}
        {others.length > 0 &&
          group('chez', 'Chez qui', [
            { id: ME, label: 'Moi' },
            ...others.map((o) => ({
              id: o.userId,
              label: (
                <>
                  <Pawn color={o.color} size={20} /> {o.name}
                </>
              ),
            })),
          ])}
        {tags.length > 0 && group('motcle', 'Ce qu’on y fait', tags)}
      </div>
      {/* La barre recouvre la marge basse du panneau, sinon les choix dépassent dessous. */}
      <div className="sticky -bottom-(--edge) -mx-5 mt-2 -mb-(--edge) flex gap-2.5 bg-bg px-5 pt-3 pb-(--edge) [--edge:max(1.5rem,env(safe-area-inset-bottom))]">
        {(filters.length > 0 || criteria.words.length > 0) && (
          <Secondary className="h-15" onClick={onClear}>
            Tout effacer
          </Secondary>
        )}
        <Primary className="w-auto! flex-1!" onClick={onClose}>
          {found === 0 ? 'Aucun jeu' : `Voir ${plural(found, 'jeu', 'jeux')}`}
        </Primary>
      </div>
    </Sheet>
  )
}
