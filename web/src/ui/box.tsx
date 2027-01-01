import { type CSSProperties, type PointerEvent, type ReactNode, useRef, useState } from 'react'
import { minutes } from '@/lib/text'
import type { Game } from '@/lib/types'
import { Cover, useShape } from './cover'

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

/** Une boîte de jeu debout, en volume, aux proportions de son image. À poser dans un parent avec `perspective`. */
export function Box({ game, size, transform, transition, back, alt = '' }: BoxProps) {
  const d = Math.round((depth(game) * size) / 250)
  const shape = useShape(game.imageUrl)
  const w = Math.round(size * shape.w)
  const h = Math.round(size * shape.h)
  const side: CSSProperties = {
    ...hidden,
    top: (size - h) / 2,
    left: (size - d) / 2,
    width: d,
    height: h,
    background: game.spine,
    color: game.spineFg,
  }
  const label = (
    <span
      className="font-extrabold whitespace-nowrap"
      style={{
        writingMode: 'vertical-rl',
        textOrientation: 'sideways',
        fontSize: Math.min(d * 0.42, (h * 1.45) / game.name.length),
      }}
    >
      {game.name}
    </span>
  )
  return (
    <div
      className="relative"
      style={{
        width: size,
        height: size,
        transformStyle: 'preserve-3d',
        // Une boîte plus large que haute reste posée au sol.
        transform: `${transform} translateY(${(size - h) / 2}px)`,
        transition,
      }}
    >
      <div style={{ ...hidden, inset: 0, transform: `translateZ(${d / 2}px)` }}>
        <Cover game={game} alt={alt} className="size-full rounded-[3px]" />
      </div>
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{ ...side, transform: `rotateY(90deg) translateZ(${w / 2}px)` }}
      >
        {label}
        {shade(0.24)}
      </div>
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{ ...side, transform: `rotateY(-90deg) translateZ(${w / 2}px)` }}
      >
        {label}
        {shade(0.1)}
      </div>
      <div
        style={{
          ...hidden,
          left: (size - w) / 2,
          top: (size - d) / 2,
          width: w,
          height: d,
          background: game.spine,
          transform: `rotateX(90deg) translateZ(${h / 2}px)`,
        }}
      />
      {back && (
        <div
          className="@container-size flex flex-col rounded-[3px]"
          style={{
            ...hidden,
            left: (size - w) / 2,
            top: (size - h) / 2,
            width: w,
            height: h,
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
            <Lying game={b.game} h={b.h} size={size} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Une boîte couchée, son long côté devant pour que le nom soit lisible. */
function Lying({ game, h, size }: { game: Game; h: number; size: number }) {
  const shape = useShape(game.imageUrl)
  const short = Math.round(size * Math.min(shape.w, shape.h))
  return (
    <>
      {[0, 90, 180, 270].map((a) => {
        const long = a % 180 === 0
        const width = long ? size : short
        return (
          <div
            key={a}
            className="flex items-center justify-between gap-2 px-3"
            style={{
              ...hidden,
              left: -width / 2,
              top: -h / 2,
              width,
              height: h,
              background: game.spine,
              color: game.spineFg,
              transform: `rotateY(${a}deg) translateZ(${(long ? short : size) / 2}px)`,
            }}
          >
            <span
              className="truncate font-extrabold"
              style={{ fontSize: Math.min(20, h * 0.6, Math.max(11, (width * 1.09) / game.name.length)) }}
            >
              {game.name}
            </span>
            {width > size * 0.8 && <span className="flex-none text-sm font-semibold">{minutes(game.duration)}</span>}
            {shade([0, 0.26, 0.2, 0.14][a / 90] ?? 0)}
          </div>
        )
      })}
      <div
        style={{
          position: 'absolute',
          left: -size / 2,
          top: -size / 2,
          width: size,
          height: size,
          transform: `rotateX(90deg) translateZ(${h / 2}px) rotateZ(${shape.w < shape.h ? 90 : 0}deg)`,
        }}
      >
        <Cover game={game} className="size-full rounded-[2px]" />
      </div>
    </>
  )
}
