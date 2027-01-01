import {
  ArrowLeft,
  Brain,
  Cake,
  ExternalLink,
  EyeOff,
  Heart,
  History,
  House,
  ListChecks,
  MonitorPlay,
  PencilLine,
  Rotate3d,
  ShoppingBag,
  Star,
  Timer,
  Users,
  X,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useDescribeGame, useLibrary, useOwnGame } from '@/lib/api'
import { dayText } from '@/lib/dates'
import { flavors, list, minutes, plural, range, rulesVideo, weightLabel } from '@/lib/text'
import type { Evening, Game, OwnedGame, User } from '@/lib/types'
import { Box, useSpin } from '@/ui/box'
import { Account } from '@/ui/gate'
import { Field, Loading, Primary, Problem, Round, Secondary, SecondaryLink, Sheet, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { RulesField, toSteps } from '@/ui/rules-field'
import { ScoreLinesSheet } from '@/ui/score-lines'
import { personOf } from './evening'

/** La fiche ouverte depuis la ludothèque. */
export function GamePage() {
  return <Account>{(user) => <LibraryGame user={user} />}</Account>
}

function LibraryGame({ user }: { user: User }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const library = useLibrary()
  const own = useOwnGame()
  const toast = useToast()
  const [writing, setWriting] = useState<'text' | 'score' | null>(null)
  if (library.isPending) return <Loading />
  const game = library.data?.find((g) => g.id === id)
  if (!game)
    return (
      <Problem message="Ce jeu n’est plus dans la ludothèque.">
        <SecondaryLink to="/jeux">Voir nos jeux</SecondaryLink>
      </Problem>
    )
  const others = game.owners.filter((o) => o.userId !== user.id).map((o) => o.name)
  const change = (to: boolean) =>
    own.mutate(
      { id: game.id, own: to },
      {
        onSuccess: () => {
          toast(to ? 'Il est dans ta collection' : 'Il n’est plus dans ta collection')
          if (!to && others.length === 0) navigate('/jeux', { replace: true })
        },
        onError: (e) => toast(e.message),
      },
    )
  return (
    <main className="min-h-dvh bg-bg">
      <Details
        game={game}
        onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/jeux'))}
        icon={<ArrowLeft size={22} />}
        label="Retour à la ludothèque"
      >
        {game.mine && (
          <Secondary onClick={() => setWriting('text')}>
            <PencilLine size={20} />
            {game.pitch || game.steps.length ? 'Modifier l’accroche et les règles' : 'Écrire l’accroche et les règles'}
          </Secondary>
        )}
        {game.mine && (
          <Secondary onClick={() => setWriting('score')}>
            <ListChecks size={20} />
            {game.scoreLines ? 'Modifier la fiche de score' : 'Écrire la fiche de score'}
          </Secondary>
        )}
        <Fact icon={<House size={22} />}>
          {game.mine ? (others.length ? `Chez toi, et chez ${list(others)}.` : 'Chez toi.') : `Chez ${list(others)}.`}
        </Fact>
      </Details>
      {writing === 'text' && <DescribeSheet game={game} onClose={() => setWriting(null)} />}
      {writing === 'score' && <ScoreLinesSheet game={game} onClose={() => setWriting(null)} />}
      <div className="sticky bottom-0 border-t border-line bg-bg px-5 pt-3 pb-[max(1.1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-lg">
          {game.mine ? (
            <Secondary className="w-full" disabled={own.isPending} onClick={() => change(false)}>
              Je ne l’ai plus
            </Secondary>
          ) : (
            <Primary disabled={own.isPending} onClick={() => change(true)}>
              Je l’ai aussi
            </Primary>
          )}
        </div>
      </div>
    </main>
  )
}

/** Le jeu raconté par la personne qui l'a : c'est ce que liront ses amis au moment de voter. */
function DescribeSheet({ game, onClose }: { game: OwnedGame; onClose: () => void }) {
  const [pitch, setPitch] = useState(game.pitch)
  const [rules, setRules] = useState(game.steps.join('\n'))
  const describe = useDescribeGame()
  const toast = useToast()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    describe.mutate(
      { id: game.id, pitch, steps: toSteps(rules) },
      {
        onSuccess: () => {
          toast('C’est noté, tes amis le liront en votant')
          onClose()
        },
      },
    )
  }
  return (
    <Sheet title={`Raconte ${game.name}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="En une phrase" value={pitch} onChange={(e) => setPitch(e.target.value)} maxLength={200} />
        <RulesField value={rules} onChange={setRules} />
        {describe.error && (
          <p role="alert" className="font-semibold">
            {describe.error.message}
          </p>
        )}
        <Primary type="submit" disabled={describe.isPending}>
          Enregistrer
        </Primary>
      </form>
    </Sheet>
  )
}

/** Les conditions de BoardGameGeek demandent de citer la source avec un lien. */
export function BggCredit({ id }: { id?: number }) {
  return (
    <a
      href={id ? `https://boardgamegeek.com/boardgame/${id}` : 'https://boardgamegeek.com'}
      target="_blank"
      rel="noreferrer"
      className="flex h-11 items-center gap-2 self-start font-semibold text-primary"
    >
      <ExternalLink size={18} /> Powered by BGG
    </a>
  )
}

/** La fiche ouverte pendant le vote, avec ce que le jeu donnera ce soir-là. */
export function GameSheet({ game, evening, onClose }: { game: Game; evening: Evening; onClose: () => void }) {
  const n = evening.players
  const owners = (evening.owners[game.id] ?? []).map((id) => personOf(evening, id)).filter((p) => p !== undefined)
  const played = evening.played[game.id] ?? 0
  const home = owners.some((p) => p.host)
  const names = owners.map((p) => (p.id === evening.me?.id ? 'toi' : p.name))
  const fans = evening.fans
    ? (evening.fans[game.id] ?? []).map((id) => (id === evening.me?.id ? 'toi' : (personOf(evening, id)?.name ?? '')))
    : null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={game.name}
      className="sheet-up fixed inset-0 z-30 overflow-y-auto bg-bg text-ink"
    >
      <Details game={game} onBack={onClose} icon={<X size={22} />} label="Fermer la fiche">
        <h2 className="mt-3.5 text-section">
          Pour {evening.dates ? 'cette soirée' : dayText(evening.startsAt, evening.tz)}
        </h2>
        <Fact icon={<Users size={22} />}>
          {game.bestPlayers.includes(n) ? `Vous serez ${n}, c’est le nombre idéal.` : `Vous serez ${n}, ça marche.`}
        </Fact>
        <Fact icon={<ShoppingBag size={22} />}>
          {home
            ? evening.isHost
              ? 'Il est déjà chez toi, rien à apporter.'
              : 'Il est déjà sur place.'
            : `${list(names)} ${names.length > 1 ? 'peuvent' : names[0] === 'toi' ? 'peux' : 'peut'} l’apporter.`}
        </Fact>
        {played > 0 && <Fact icon={<History size={22} />}>Tu y as déjà joué {plural(played, 'fois', 'fois')}.</Fact>}
        <Fact icon={fans ? <Heart size={22} /> : <EyeOff size={22} />}>
          {fans === null
            ? 'Vote d’abord. L’avis des autres s’affiche après, pour ne pas t’influencer.'
            : fans.length
              ? `Très envie : ${list(fans)}.`
              : 'Personne n’a encore coché « Très envie ».'}
        </Fact>
      </Details>
    </div>
  )
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex gap-3 text-body">
      <span className="flex-none">{icon}</span>
      <span>{children}</span>
    </p>
  )
}

function best(g: Game): string {
  const b = [...g.bestPlayers].sort((x, y) => x - y)
  if (b.length === 0) return ''
  if (b.length === 1) return `, idéal à ${b[0]}`
  return b.length > 2 ? `, idéal de ${b[0]} à ${b.at(-1)}` : `, idéal à ${b[0]} ou ${b[1]}`
}

interface DetailsProps {
  game: Game | OwnedGame
  onBack: () => void
  icon: ReactNode
  label: string
  children: ReactNode
}

function Details({ game: g, onBack, icon, label, children }: DetailsProps) {
  const spin = useSpin(-26, 180)
  const seats = Math.max(8, Math.min(g.maxPlayers, 10))
  return (
    <div className="lg:mx-auto lg:grid lg:max-w-5xl lg:grid-cols-2 lg:gap-8 lg:p-8">
      <div
        className="overflow-hidden rounded-b-panel px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-6.5 lg:self-start lg:rounded-panel"
        style={{ background: g.bg, color: g.fg }}
      >
        <div className="flex justify-between">
          <Round label={label} tone="white" onClick={onBack}>
            {icon}
          </Round>
          <button
            type="button"
            onClick={spin.turn}
            className="flex h-12 items-center gap-2 rounded-full bg-white/92 px-4.5 font-bold text-night"
          >
            <Rotate3d size={20} /> {spin.turned ? 'Voir le devant' : 'Voir le dos'}
          </button>
        </div>
        <div
          {...spin.handlers}
          className="relative flex h-78 cursor-grab touch-pan-y items-center justify-center select-none"
          style={{ perspective: 1100 }}
        >
          <div className="absolute bottom-2 left-1/2 -ml-31 h-6.5 w-62 rounded-[50%] bg-[rgb(10_4_24/0.42)] blur-md" />
          <Box
            game={g}
            size={248}
            alt={`Boîte du jeu ${g.name}`}
            transform={`rotateX(-7deg) rotateY(${spin.angle}deg)`}
            transition={spin.transition}
            back={
              <div className="flex flex-1 flex-col justify-between overflow-hidden p-4.5" aria-hidden={!spin.turned}>
                <div>
                  <p className="text-[min(27px,11cqmin)] leading-none font-extrabold">Dans la boîte</p>
                  <p className="mt-3 text-[min(18px,7.4cqmin)] leading-[1.3] font-semibold whitespace-pre-line">
                    {g.contents.length ? g.contents.slice(0, 5).join('\n') : 'De quoi passer une bonne soirée.'}
                  </p>
                </div>
                <p className="font-semibold">
                  {range(g.minPlayers, g.maxPlayers)}, {minutes(g.duration)}
                  {g.minAge > 0 && `, dès ${g.minAge} ans`}
                </p>
              </div>
            }
          />
        </div>
        <h1 className="mt-2 text-headline break-words">{g.name}</h1>
        {g.pitch && <p className="mt-2 text-lead leading-[1.3]">{g.pitch}</p>}
      </div>
      <div className="mx-auto flex w-full max-w-lg flex-col gap-2.5 px-5 pt-4.5 pb-5 lg:px-0 lg:pt-0">
        <div className="flex flex-col gap-3 rounded-row bg-soft px-4.5 py-4">
          <div aria-hidden="true" className="flex justify-between">
            {Array.from({ length: seats }, (_, i) => i + 1).map((n) => {
              const ok = n >= g.minPlayers && n <= g.maxPlayers
              const top = g.bestPlayers.includes(n)
              return (
                <div key={n} className="flex w-8 flex-col items-center gap-0.5">
                  <Pawn color={`var(--seat-${top ? 1 : ok ? 2 : 3})`} size={seats > 8 ? 26 : 30} />
                  <span
                    className={`text-detail ${top ? 'font-extrabold' : 'font-medium'} ${ok ? 'text-ink' : 'text-dim'}`}
                  >
                    {n}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="text-lead">
            <strong>{range(g.minPlayers, g.maxPlayers)}</strong>
            {best(g)}
          </p>
        </div>
        <div className="grid grid-cols-[1.25fr_1fr] gap-2.5">
          <div className="row-span-2 flex flex-col justify-between gap-3.5 rounded-row bg-sun p-4.5 text-night">
            <Timer size={28} />
            <div>
              <p className="text-headline">{minutes(g.duration)}</p>
              {g.learn > 0 && <p className="mt-1.5">et {g.learn} min pour expliquer les règles</p>}
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-row bg-soft px-4.5 py-3.75 text-strong">
            <Brain size={24} /> {weightLabel(g.weight)}
          </div>
          <div className="flex items-center gap-3 rounded-row bg-soft px-4.5 py-3.75 text-strong">
            <Cake size={24} /> {g.minAge > 0 ? `Dès ${g.minAge} ans` : 'Tout âge'}
          </div>
        </div>
        <ul aria-label="Ce qu’on y fait" className="flex flex-wrap gap-2">
          {flavors(g).map((f) => (
            <li key={f} className="rounded-full bg-soft px-4 py-2 font-bold">
              {f}
            </li>
          ))}
        </ul>
        {g.steps.length > 0 && (
          <>
            <h2 className="mt-3.5 text-section">Comment on joue</h2>
            <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5.5 text-body">
              {g.steps.map((s) => (
                <li key={s} className="pl-1.5">
                  {s}
                </li>
              ))}
            </ol>
          </>
        )}
        <a
          href={rulesVideo(g.name)}
          target="_blank"
          rel="noreferrer"
          className="flex h-11 items-center gap-2 self-start font-semibold text-primary"
        >
          <MonitorPlay size={18} /> Voir les règles en vidéo
        </a>
        {children}
        {g.rating && (
          <Fact icon={<Star size={22} />}>
            {g.rating.average.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} sur 10 sur BoardGameGeek, d’après{' '}
            {g.rating.voters.toLocaleString('fr-FR')} {g.rating.voters > 1 ? 'joueurs' : 'joueur'}.
          </Fact>
        )}
        {g.bggId && <BggCredit id={g.bggId} />}
      </div>
    </div>
  )
}
