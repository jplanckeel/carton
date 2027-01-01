import { useState, useSyncExternalStore } from 'react'
import { flat } from '@/lib/text'
import type { Game } from '@/lib/types'

type CoverGame = Pick<Game, 'name' | 'imageUrl' | 'bg' | 'fg' | 'spine'>

interface Props {
  game: CoverGame
  className?: string
  alt?: string
  /** Charge l'image sans attendre qu'elle soit à l'écran, pour l'imprimer. */
  eager?: boolean
}

// Largeur sur hauteur de chaque image, connue une fois chargée. Gardée d'un
// écran à l'autre pour que les boîtes ne changent pas de forme sous les yeux.
const ratios = new Map<string, number>()
const watchers = new Set<() => void>()
const watch = (fn: () => void) => {
  watchers.add(fn)
  return () => watchers.delete(fn)
}

/** La place que prend une image entière dans un carré de côté 1. */
export function useShape(imageUrl: string): { w: number; h: number } {
  const ratio = useSyncExternalStore(watch, () => ratios.get(imageUrl) ?? 1)
  return { w: Math.min(1, ratio), h: Math.min(1, 1 / ratio) }
}

/**
 * L'image de la boîte, entière et jamais recadrée, au milieu d'un carré. Une
 * couverture dessinée quand le jeu n'en a pas.
 */
export function Cover({ game, className = '', alt = '', eager = false }: Props) {
  const [broken, setBroken] = useState('')
  const { w, h } = useShape(game.imageUrl)
  if (game.imageUrl && broken !== game.imageUrl) {
    return (
      <span className={`relative block aspect-square ${className}`}>
        <img
          src={game.imageUrl}
          alt={alt}
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          onLoad={({ currentTarget: img }) => {
            ratios.set(game.imageUrl, img.naturalWidth / img.naturalHeight || 1)
            for (const fn of watchers) fn()
          }}
          onError={() => setBroken(game.imageUrl)}
          className="absolute inset-0 m-auto block rounded-box object-contain"
          style={{ width: `${w * 100}%`, height: `${h * 100}%` }}
        />
      </span>
    )
  }
  return <DrawnCover game={game} className={className} alt={alt} />
}

function hash(s: string) {
  let h = 7
  for (const c of flat(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Coupe le titre en lignes courtes, pour qu'il remplisse la boîte. */
function lines(name: string): string[] {
  const out: string[] = []
  for (const w of name.trim().split(/\s+/)) {
    const last = out.at(-1)
    if (last !== undefined && last.length + w.length < 9) out[out.length - 1] = `${last} ${w}`
    else out.push(w)
  }
  return out.length > 4 ? [...out.slice(0, 3), out.slice(3).join(' ')] : out
}

function DrawnCover({ game, className, alt }: Required<Omit<Props, 'eager'>>) {
  const h = hash(game.name)
  const title = lines(game.name || 'Ton jeu')
  const longest = Math.max(...title.map((l) => l.length))
  const size = Math.min(46, 330 / longest, 124 / title.length)
  const spin = (h % 8) * 45
  return (
    <svg
      viewBox="0 0 200 200"
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`block aspect-square ${className}`}
    >
      <rect width="200" height="200" fill={game.bg} />
      <g fill={game.spine} transform={`rotate(${spin} 142 58)`}>
        {h % 4 === 0 && <circle cx="142" cy="58" r="66" />}
        {h % 4 === 1 && (
          <>
            <rect x="84" y="0" width="116" height="26" rx="13" />
            <rect x="104" y="38" width="116" height="26" rx="13" />
            <rect x="84" y="76" width="116" height="26" rx="13" />
          </>
        )}
        {h % 4 === 2 && <path d="M142-20 216 58 142 136 68 58z" />}
        {h % 4 === 3 &&
          [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <circle key={i} cx={96 + (i % 3) * 46} cy={12 + Math.floor(i / 3) * 46} r="17" />
          ))}
      </g>
      <text fill={game.fg} fontSize={size} fontWeight="800" letterSpacing="-0.02em">
        {title.map((l, i) => (
          <tspan key={l + i} x="14" y={186 - (title.length - 1 - i) * size * 0.94}>
            {l}
          </tspan>
        ))}
      </text>
    </svg>
  )
}
