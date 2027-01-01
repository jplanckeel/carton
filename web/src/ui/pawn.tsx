const BODY = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
const SHADE = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'

interface Props {
  color: string
  size?: number
  /** Contour en pointillés : la personne n'a pas encore répondu ou voté. */
  outline?: boolean
  className?: string
}

/** Un pion de jeu : c'est ainsi que Sacajou représente une personne. */
export function Pawn({ color, size = 30, outline = false, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={Math.round(size * 1.07)}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`block flex-none ${className}`}
    >
      {outline ? (
        <path d={BODY} fill="none" stroke={color} strokeWidth="1.3" strokeDasharray="2.2 1.6" />
      ) : (
        <>
          <path d={BODY} fill={color} />
          <path d={SHADE} fill="#1C0E3B" opacity="0.11" />
        </>
      )}
    </svg>
  )
}

export const COLOR_NAMES: Record<string, string> = {
  '#FFC93C': 'Jaune',
  '#FF8A6B': 'Corail',
  '#5FD0C5': 'Turquoise',
  '#8FB0FF': 'Bleu',
  '#A9DB7C': 'Vert',
  '#F0A6DC': 'Rose',
  '#E9853B': 'Orange',
  '#F5F1FF': 'Blanc',
}

export const PAWN_COLORS = Object.keys(COLOR_NAMES)
export const DEFAULT_COLOR = '#FFC93C'
export const WHITE = '#F5F1FF'
