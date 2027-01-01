import { type CSSProperties, type PointerEvent, type ReactNode, useRef, useState } from 'react'
import { minutes } from '@/lib/text'
import type { Game } from '@/lib/types'
import { Cover } from './cover'

/** L'épaisseur d'une boîte dit la durée du jeu. */
export const depth = (g: Pick<Game, 'duration'>) => Math.round(26 + Math.min(g.duration, 120) * 0.55)

const EASE = 'transform 0.6s cubic-bezier(.16,1,.3,1)'
const hidden: CSSProperties = { position: 'absolute', backfaceVisibility: 'hidden' }
const shade = (o: number) => <span className="absolute inset-0" style={{ background: `rgb(20 8 40 / ${o})` }} />

/** Fait tourner un objet au doigt, puis le remet sur une face. */
export function useSpin(rest: number, step: number) {
  const [angle, setAngle] = useState(rest)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; angle: number } | null>(null)
  const snap = (a: number) => Math.round((a - rest) / step) * step + rest
  const stop = () => {
    if (!start.current) return
    start.current = null
    setDragging(false)
    setAngle(snap)
  }
  return {
    angle,
    turn: () => setAngle((a) => snap(a) + step),
    turned: Math.abs(Math.round((angle - rest) / step)) % 2 === 1,
    transition: dragging ? 'none' : EASE,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        start.current = { x: e.clientX, angle }
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true)
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (start.current) setAngle(start.current.angle + (e.clientX - start.current.x) * 0.7)
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    },
  }
}

interface BoxProps {
  game: Game
  size: number
  transform: string
  transition?: string
  back?: ReactNode
  alt?: string
}

/** Une boîte de jeu debout, en volume. À poser dans un parent avec `perspective`. */
export function Box({ game, size, transform, transition, back, alt = '' }: BoxProps) {
  const d = Math.round((depth(game) * size) / 250)
  const inset = (size - d) / 2
  const side: CSSProperties = {
    ...hidden,
    top: 0,
    left: inset,
    width: d,
    height: size,
    background: game.spine,
    color: game.spineFg,
  }
  const label = (
    <span
      className="font-extrabold whitespace-nowrap"
      style={{
        writingMode: 'vertical-rl',
        textOrientation: 'sideways',
        fontSize: Math.min(d * 0.42, (size * 1.45) / game.name.length),
      }}
    >
      {game.name}
    </span>
  )
  return (
    <div
      className="relative"
      style={{ width: size, height: size, transformStyle: 'preserve-3d', transform, transition }}
    >
      <div style={{ ...hidden, inset: 0, transform: `translateZ(${d / 2}px)` }}>
        <Cover game={game} alt={alt} className="size-full rounded-[3px]" />
      </div>
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{ ...side, transform: `rotateY(90deg) translateZ(${size / 2}px)` }}
      >
        {label}
        {shade(0.24)}
      </div>
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{ ...side, transform: `rotateY(-90deg) translateZ(${size / 2}px)` }}
      >
        {label}
        {shade(0.1)}
      </div>
      <div
        style={{
          ...hidden,
          left: 0,
          top: inset,
          width: size,
          height: d,
          background: game.spine,
          transform: `rotateX(90deg) translateZ(${size / 2}px)`,
        }}
      />
      {back && (
        <div
          className="flex flex-col rounded-[3px]"
          style={{
            ...hidden,
            inset: 0,
            background: game.spine,
            color: game.spineFg,
            transform: `rotateY(180deg) translateZ(${d / 2}px)`,
          }}
        >
          {back}
        </div>
      )}
    </div>
  )
}

const JITTER = [5, -4, 3, -6]

interface PileProps {
  /** Dans l'ordre de jeu : la première partie est sur le dessus. */
  games: Game[]
  label: string
  size?: number
  height?: number
}

/** La pile de la soirée : les boîtes couchées, dans l'ordre où on les ouvrira. */
export function Pile({ games, label, size = 204, height = 306 }: PileProps) {
  const spin = useSpin(-34, 90)
  const total = games.reduce((s, g) => s + depth(g) * 0.92, 0)
  // Une grande pile rétrécit pour rester dans son cadre.
  const scale = Math.min(1, (height - 116) / Math.max(total, 1))
  let y = 0
  const boxes = [...games].reverse().map((g, i) => {
    const h = Math.round(depth(g) * 0.92)
    const box = { game: g, h, y: y - h / 2, r: JITTER[(games.length - i) % 4] }
    y -= h
    return box
  })
  return (
    <div
      {...spin.handlers}
      role="img"
      aria-label={label}
      className="relative cursor-grab touch-pan-y select-none"
      style={{ height, perspective: 1500 }}
    >
      <div
        className="absolute left-1/2"
        style={{
          top: height - 82,
          transformStyle: 'preserve-3d',
          transform: `rotateX(-27deg) rotateY(${spin.angle}deg) scale3d(${scale},${scale},${scale})`,
          transition: spin.transition,
        }}
      >
        <div
          className="absolute"
          style={{
            left: -size * 0.69,
            top: -size * 0.69,
            width: size * 1.38,
            height: size * 1.38,
            transform: 'rotateX(90deg)',
            background: 'radial-gradient(closest-side, rgb(10 4 24 / 0.55), rgb(10 4 24 / 0))',
          }}
        />
        {boxes.map((b) => (
          <div
            key={b.game.id}
            className="absolute top-0 left-0"
            style={{
              transformStyle: 'preserve-3d',
              transform: `translateY(${b.y}px) rotateY(${b.r}deg)`,
              transition: EASE,
            }}
          >
            {[0, 90, 180, 270].map((a) => (
              <div
                key={a}
                className="flex items-center justify-between gap-2 px-3"
                style={{
                  ...hidden,
                  left: -size / 2,
                  top: -b.h / 2,
                  width: size,
                  height: b.h,
                  background: b.game.spine,
                  color: b.game.spineFg,
                  transform: `rotateY(${a}deg) translateZ(${size / 2}px)`,
                }}
              >
                <span
                  className="truncate font-extrabold"
                  style={{ fontSize: Math.min(20, b.h * 0.6, Math.max(11, 222 / b.game.name.length)) }}
                >
                  {b.game.name}
                </span>
                <span className="flex-none text-sm font-semibold">{minutes(b.game.duration)}</span>
                {shade([0, 0.26, 0.2, 0.14][a / 90] ?? 0)}
              </div>
            ))}
            <div
              style={{
                position: 'absolute',
                left: -size / 2,
                top: -size / 2,
                width: size,
                height: size,
                transform: `rotateX(90deg) translateZ(${b.h / 2}px)`,
              }}
            >
              <Cover game={b.game} className="size-full rounded-[2px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
