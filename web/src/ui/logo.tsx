import { NAME } from '@/lib/site'

const PAWN = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
const HALF = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'

const PAWNS = [
  { color: '#FF8A6B', place: 'translate(172 306) rotate(-12) scale(8.8)' },
  { color: '#5FD0C5', place: 'translate(340 306) rotate(12) scale(8.8)' },
  { color: '#FFFFFF', place: 'translate(256 300) scale(10.4)' },
]

/** Trois pions qui dépassent d'un sac, pour un fond violet. Source : brand/generer.py */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="46 42 420 424" role="img" aria-label={NAME} className={className}>
      <path d="M150 260V166a106 106 0 0 1 212 0V260" fill="none" stroke="#FFC93C" strokeWidth="28" />
      {PAWNS.map((p) => (
        <g key={p.color} transform={`${p.place} translate(-12 -22)`}>
          <path d={PAWN} fill={p.color} />
          <path d={HALF} fill="#1C0E3B" opacity=".13" />
        </g>
      ))}
      <path d="M66 246H446L420 428a36 36 0 0 1-36 32H128a36 36 0 0 1-36-32z" fill="#FFC93C" />
      <path d="M66 246H446L440 286H72z" fill="#1C0E3B" opacity=".24" />
    </svg>
  )
}
