import { NAME } from '@/lib/site'

const PAWN = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H3.7c1-6.9 2.6-11.4 5.6-13.1A4.2 4.2 0 0 1 12 1.5z'
const HALF = 'M12 1.5a4.2 4.2 0 0 1 2.7 7.4c3 1.7 4.6 6.2 5.6 13.1H12z'

/** Le pion qui sort du carton. Source : brand/generer.py */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="50 56 412 400" role="img" aria-label={NAME} className={className}>
      <path d="M70 214L150 176 256 214 176 256z" fill="#E2A81C" />
      <path d="M442 214L362 176 256 214 336 256z" fill="#E2A81C" />
      <g transform="translate(148 52) scale(9)">
        <path d={PAWN} fill="#fff" />
        <path d={HALF} fill="#1C0E3B" opacity=".13" />
      </g>
      <path d="M104 250H408V430a22 22 0 0 1-22 22H126a22 22 0 0 1-22-22z" fill="#FFC93C" />
      <path d="M256 250H408V430a22 22 0 0 1-22 22H256z" fill="#1C0E3B" opacity=".12" />
      <path d="M104 250L52 306H208L256 250z" fill="#FFDB7A" />
      <path d="M408 250L460 306H304L256 250z" fill="#F2BC2E" />
    </svg>
  )
}
