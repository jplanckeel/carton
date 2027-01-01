import { ArrowLeft, Brain, Check, Heart, Rotate3d, Sparkles, Timer, Undo2, Users, X } from 'lucide-react'
import { type PointerEvent, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useVotes } from '@/lib/api'
import { flavors, minutes, plural, weightLabel } from '@/lib/text'
import type { Evening, Game, Vote } from '@/lib/types'
import { Box } from '@/ui/box'
import { Cover } from '@/ui/cover'
import { Primary, PrimaryLink, Problem, Round, SecondaryLink, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { Guests, gameOf, personOf, useCurrentEvening } from './evening'
import { GameSheet } from './game'

const LABELS = ['Pas ce soir', 'Ça me va', 'Très envie'] as const
const COLORS = ['bg-ink text-bg', 'bg-lilac text-ink', 'bg-sun text-night'] as const

type Votes = Record<string, Vote>

// Un vote interrompu reprend où il en était, même après avoir fermé l'onglet.
const draftKey = (e: Evening) => `carton:votes:${e.slug}`
function readDraft(e: Evening): Votes {
  try {
    return JSON.parse(localStorage.getItem(draftKey(e)) ?? '{}')
  } catch {
    return {}
  }
}
function writeDraft(e: Evening, votes: Votes | null) {
  try {
    if (votes) localStorage.setItem(draftKey(e), JSON.stringify(votes))
    else localStorage.removeItem(draftKey(e))
  } catch {
    // Stockage indisponible (navigation privée) : on vote sans brouillon.
  }
}

export function VotePage() {
  const evening = useCurrentEvening()
  return (
    <Guests evening={evening}>
      <VoteFlow evening={evening} />
    </Guests>
  )
}

function VoteFlow({ evening }: { evening: Evening }) {
  const save = useVotes(evening.slug)
  const toast = useToast()
  const [votes, setVotes] = useState<Votes>(() => ({ ...readDraft(evening), ...evening.me?.votes }))
  // La liste est figée à l'ouverture : une réponse qui arrive ne change pas la carte en cours.
  const [deck] = useState(() =>
    evening.candidates
      .filter((id) => evening.me?.votes[id] === undefined)
      .map((id) => gameOf(evening, id))
      .filter((g): g is Game => Boolean(g)),
  )
  const [at, setAt] = useState(() => {
    const first = deck.findIndex((g) => votes[g.id] === undefined)
    return first < 0 ? deck.length : first
  })

  const send = (next: Votes) => {
    const known = Object.fromEntries(Object.entries(next).filter(([id]) => evening.candidates.includes(id)))
    save.mutate(known, { onSuccess: () => writeDraft(evening, null), onError: (e) => toast(e.message) })
  }
  const cast = (game: Game, value: Vote) => {
    const next = { ...votes, [game.id]: value }
    setVotes(next)
    writeDraft(evening, next)
    setAt(at + 1)
    if (at + 1 >= deck.length) send(next)
  }

  if (evening.candidates.length === 0)
    return (
      <Problem message="Il n’y a pas encore de jeu à voter.">
        <p className="text-sec">Les jeux arrivent quand leurs propriétaires confirment leur venue.</p>
        <SecondaryLink to={`/s/${evening.slug}`}>Revenir à la soirée</SecondaryLink>
      </Problem>
    )
  const game = deck[at]
  if (game)
    return (
      <Card
        key={game.id}
        evening={evening}
        game={game}
        next={deck[at + 1]}
        at={at}
        total={deck.length}
        onVote={(v) => cast(game, v)}
        onUndo={() => setAt(at - 1)}
      />
    )
  return (
    <Recap
      evening={evening}
      votes={votes}
      failed={save.isError}
      onChange={(id, v) => {
        const next = { ...votes, [id]: v }
        setVotes(next)
        send(next)
      }}
      onRetry={() => send(votes)}
    />
  )
}

interface CardProps {
  evening: Evening
  game: Game
  next?: Game
  at: number
  total: number
  onVote: (v: Vote) => void
  onUndo: () => void
}

/** Une boîte à glisser : à droite très envie, à gauche pas ce soir, en haut ça me va. */
function Card({ evening, game, next, at, total, onVote, onUndo }: CardProps) {
  const navigate = useNavigate()
  const [back, setBack] = useState(false)
  const [open, setOpen] = useState(false)
  const [move, setMove] = useState({ x: 0, y: 0 })
  const [phase, setPhase] = useState<'rest' | 'drag' | 'fly'>('rest')
  const start = useRef<{ x: number; y: number } | null>(null)

  const cast = (v: Vote) => {
    if (phase === 'fly') return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onVote(v)
    setPhase('fly')
    setMove({ x: v === 2 ? 480 : v === 0 ? -480 : 0, y: v === 1 ? -640 : 0 })
    setTimeout(() => onVote(v), 260)
  }
  const wish: Vote | null = move.y < -80 && Math.abs(move.x) < 90 ? 1 : move.x > 70 ? 2 : move.x < -70 ? 0 : null
  const far = Math.min(1, Math.max(Math.abs(move.x), Math.abs(move.y)) / 160)
  const slide =
    phase === 'drag' ? 'none' : phase === 'fly' ? 'transform 0.26s ease-in' : 'transform 0.35s cubic-bezier(.16,1,.3,1)'

  const release = () => {
    if (!start.current) return
    start.current = null
    if (Math.abs(move.x) < 8 && Math.abs(move.y) < 8) {
      setPhase('rest')
      setMove({ x: 0, y: 0 })
      setBack(!back)
    } else if (wish !== null) cast(wish)
    else {
      setPhase('rest')
      setMove({ x: 0, y: 0 })
    }
  }
  const drag = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (phase === 'fly' || (e.target as HTMLElement).closest('button')) return
      start.current = { x: e.clientX, y: e.clientY }
      e.currentTarget.setPointerCapture(e.pointerId)
      setPhase('drag')
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (start.current) setMove({ x: e.clientX - start.current.x, y: Math.min(20, e.clientY - start.current.y) })
    },
    onPointerUp: release,
    onPointerCancel: release,
  }
  // Sur une boîte jaune, le bouton jaune se perdrait.
  const yellow = /^#f[c-f][bcd]/i.test(game.bg)
  const action = 'token flex h-22 flex-col items-center justify-center gap-1.25 text-base font-bold'

  return (
    <main
      className="flex min-h-dvh flex-col overflow-hidden px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.4rem,env(safe-area-inset-bottom))] transition-colors duration-350"
      style={{ background: game.bg, color: game.fg }}
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col select-none">
        <div className="flex items-center gap-3.5">
          <Round
            label={at === 0 ? 'Retour à la soirée' : 'Revenir au jeu précédent'}
            tone="white"
            onClick={() => (at === 0 ? navigate(`/s/${evening.slug}`) : onUndo())}
          >
            {at === 0 ? <ArrowLeft size={22} /> : <Undo2 size={22} />}
          </Round>
          <div aria-hidden="true" className="flex flex-1 gap-1">
            {Array.from({ length: total }, (_, i) => (
              <div key={i} className="h-2 flex-1 rounded bg-current" style={{ opacity: i <= at ? 1 : 0.3 }} />
            ))}
          </div>
          <span className="font-bold">
            {at + 1} sur {total}
          </span>
        </div>

        <div className="relative mt-3 h-88">
          {next && (
            <div
              className="absolute top-8.5 left-1/2 -ml-35 size-70"
              style={{
                transform: `rotate(${6 - far * 6}deg) scale(${0.94 + far * 0.06})`,
                opacity: 0.4 + far * 0.6,
                transition: slide,
              }}
            >
              <Cover game={next} className="size-full rounded" />
            </div>
          )}
          <div
            {...drag}
            className="absolute top-6 left-1/2 -ml-37.5 h-82 w-75 cursor-grab touch-none"
            style={{
              perspective: 1200,
              transform: `translate(${move.x}px,${move.y}px) rotate(${move.x / 24}deg)`,
              transition: slide,
            }}
          >
            <div className="absolute inset-x-5 bottom-0.5 h-6.5 rounded-[50%] bg-[rgb(10_4_24/0.45)] blur-md" />
            <Box
              game={game}
              size={300}
              alt={`Boîte du jeu ${game.name}`}
              transform={`rotateX(-4deg) rotateY(${back ? 180 : -14 + move.x * 0.12}deg)`}
              transition={phase === 'rest' ? 'transform 0.5s cubic-bezier(.16,1,.3,1)' : 'none'}
              back={<Rules game={game} onMore={() => setOpen(true)} hidden={!back} />}
            />
            {wish !== null && phase === 'drag' && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -top-5 left-1/2 flex h-12 items-center rounded-full px-5.5 text-xl font-extrabold whitespace-nowrap ${['bg-night text-white', 'bg-white text-night', 'bg-sun text-night'][wish]}`}
                style={{ transform: `translateX(calc(-50% + ${[72, 0, -72][wish]}px))` }}
              >
                {LABELS[wish]}
              </span>
            )}
          </div>
        </div>

        <h1 className="mt-1 text-4xl leading-none font-extrabold tracking-[-0.02em]">{game.name}</h1>
        {game.pitch && <p className="mt-2 line-clamp-2 text-lg leading-[1.3]">{game.pitch}</p>}
        <div className="mt-3 flex items-center gap-4.5 font-semibold">
          <span className="flex items-center gap-1.5">
            <Timer size={20} /> {minutes(game.duration)}
          </span>
          <span className="flex items-center gap-1.5">
            <Brain size={20} /> {weightLabel(game.weight)}
          </span>
          <button
            type="button"
            onClick={() => setBack(!back)}
            className="ml-auto flex h-11 items-center gap-1.75 rounded-full border-2 border-current px-3.5 font-bold"
          >
            <Rotate3d size={19} /> {back ? 'Devant' : 'Règles'}
          </button>
        </div>
        <div className="mt-2 flex items-start gap-4.5 font-semibold">
          <span className="flex flex-none items-center gap-1.5">
            <Users size={20} /> {game.bestPlayers.includes(evening.players) ? 'Idéal' : 'Jouable'} à {evening.players}
          </span>
          <span className="flex min-w-0 gap-1.5">
            <Sparkles size={20} className="flex-none" /> {flavors(game).join(', ')}
          </span>
        </div>
        <p className="mt-auto mb-2 pt-2 text-center text-[15px]">
          {at === 0 ? 'Glisse à droite si ça te tente, à gauche sinon' : 'Les autres votes s’affichent à la fin'}
        </p>
        <div className="grid grid-cols-[1fr_1fr_1.35fr] gap-2">
          <button type="button" onClick={() => cast(0)} className={`${action} rounded-[28px] bg-night text-white`}>
            <X size={24} strokeWidth={2.4} />
            {LABELS[0]}
          </button>
          <button type="button" onClick={() => cast(1)} className={`${action} rounded-[28px] bg-white text-night`}>
            <Check size={24} strokeWidth={2.4} />
            {LABELS[1]}
          </button>
          <button
            type="button"
            onClick={() => cast(2)}
            className={`${action} rounded-[44px] text-lg ${yellow ? 'bg-[#35246b] text-white' : 'bg-sun text-night'}`}
          >
            <Heart size={26} strokeWidth={2.4} />
            {LABELS[2]}
          </button>
        </div>
      </div>
      {open && <GameSheet game={game} evening={evening} onClose={() => setOpen(false)} />}
    </main>
  )
}

function Rules({ game, onMore, hidden }: { game: Game; onMore: () => void; hidden: boolean }) {
  return (
    <div className="flex flex-1 flex-col justify-between gap-2 overflow-hidden px-[5cqmin] py-4" inert={hidden}>
      {game.steps.length > 0 ? (
        <ol className="m-0 flex list-decimal flex-col gap-[3cqmin] pl-5.5 text-[clamp(14px,7cqmin,18px)] leading-[1.24] font-semibold">
          {game.steps.slice(0, 3).map((s) => (
            <li key={s}>
              <span className="line-clamp-3">{s}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-lg font-semibold">Personne n’a encore résumé la règle de ce jeu.</p>
      )}
      <button
        type="button"
        onClick={onMore}
        className="h-11 flex-none rounded-full bg-white text-base font-bold text-night"
      >
        Fiche complète
      </button>
    </div>
  )
}

interface RecapProps {
  evening: Evening
  votes: Votes
  failed: boolean
  onChange: (id: string, v: Vote) => void
  onRetry: () => void
}

/** Après le vote : l'avis de tout le monde. */
function Recap({ evening, votes, failed, onChange, onRetry }: RecapProps) {
  const games = useMemo(() => {
    const fans = (id: string) => evening.fans?.[id]?.length ?? 0
    const planned = new Set(evening.plan?.slots.map((s) => s.gameId))
    return evening.candidates
      .map((id) => gameOf(evening, id))
      .filter((g): g is Game => Boolean(g))
      .sort((a, b) => fans(b.id) - fans(a.id) || Number(planned.has(b.id)) - Number(planned.has(a.id)))
  }, [evening])
  const top = games[0]
  const wanted = top ? (evening.fans?.[top.id]?.length ?? 0) : 0
  const voters = evening.participants.filter((p) => p.voted && p.answer !== 'no').length
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1.6rem,env(safe-area-inset-top))] pb-[max(1.4rem,env(safe-area-inset-bottom))]">
      <h1 className="text-[38px] leading-none font-extrabold tracking-[-0.02em]">
        {failed
          ? 'Tes votes ne sont pas partis'
          : top && wanted > 1
            ? `${top.name} fait envie à ${wanted} d’entre vous`
            : voters > 1
              ? 'Vos envies sont partagées'
              : 'C’est noté'}
      </h1>
      <p className="mt-2.5 mb-3.5 text-[17px] text-sec">
        {failed
          ? 'Ils sont gardés sur ton téléphone. Réessaie quand tu as du réseau.'
          : voters > 1
            ? `L’avis de ${plural(voters, 'personne', 'personnes')}. Touche ton vote pour le changer.`
            : 'Tu es la première personne à voter. Touche ton vote pour le changer.'}
      </p>
      <ul className="flex flex-col gap-2.5 pb-5">
        {games.map((g) => {
          const mine = votes[g.id] ?? 1
          const fans = (evening.fans?.[g.id] ?? []).map((id) => personOf(evening, id)).filter((p) => p !== undefined)
          return (
            <li key={g.id} className="flex items-center gap-3">
              <Cover game={g} className="size-15.5 flex-none rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="text-[17px] leading-[1.15] font-bold">{g.name}</div>
                <div className="flex h-6.5 items-center text-[15px] text-sec">
                  {fans.slice(0, 6).map((p) => (
                    <Pawn key={p.id} color={p.color} size={22} className="-mr-0.75" />
                  ))}
                  {fans.length === 0 ? (
                    'Pas de grande envie'
                  ) : (
                    <span className="sr-only">{fans.map((p) => p.name).join(', ')}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label={`${g.name} : ${LABELS[mine]}. Changer mon vote`}
                onClick={() => onChange(g.id, ((mine + 2) % 3) as Vote)}
                className={`token h-11.5 w-26 flex-none rounded-full text-[15px] font-bold ${COLORS[mine]}`}
              >
                {LABELS[mine]}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-[max(1.4rem,env(safe-area-inset-bottom))] mt-auto">
        {failed ? (
          <Primary onClick={onRetry}>Renvoyer mes votes</Primary>
        ) : (
          <PrimaryLink to={`/s/${evening.slug}${evening.dates ? '' : '/programme'}`}>
            {evening.dates ? 'Voir la soirée' : 'Voir le programme'}
          </PrimaryLink>
        )}
      </div>
    </main>
  )
}
