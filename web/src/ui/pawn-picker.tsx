import { COLOR_NAMES, PAWN_COLORS, Pawn } from './pawn'

interface Props {
  value: string
  onChange: (color: string) => void
  /** Couleurs déjà prises, avec le prénom de leur propriétaire. */
  taken?: Record<string, string>
}

export function PawnPicker({ value, onChange, taken = {} }: Props) {
  // Au-delà de huit joueurs, les couleurs se répètent.
  const full = PAWN_COLORS.every((c) => taken[c])
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille
    <div role="group" aria-label="Couleur du pion" className="grid grid-cols-4 gap-2">
      {PAWN_COLORS.map((c) => {
        const owner = taken[c]
        const on = c === value
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            aria-label={`${COLOR_NAMES[c]}${owner ? `, déjà pris par ${owner}` : ''}`}
            disabled={Boolean(owner) && !on && !full}
            onClick={() => onChange(c)}
            className={`flex h-17 flex-col items-center justify-center gap-px rounded-slot border-3 bg-hero-2 text-label font-semibold text-white disabled:opacity-55 ${on ? 'border-sun' : 'border-transparent'}`}
          >
            <Pawn color={c} size={34} />
            {owner && !on && <span className="max-w-full truncate px-1">{owner}</span>}
          </button>
        )
      })}
    </div>
  )
}
