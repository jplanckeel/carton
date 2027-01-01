import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  Dices,
  ListOrdered,
  PackagePlus,
  Pencil,
  PencilLine,
  ShoppingBag,
  Trophy,
  UserPlus,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate, useOutletContext, useParams } from 'react-router'
import { useEvening, useSavePlay, useUndoPlay } from '@/lib/api'
import { day, hour, moment } from '@/lib/dates'
import { invitationText, pickedText, placeOf, reminderText, waiting } from '@/lib/share'
import { list, number, plural } from '@/lib/text'
import type { Evening, Game, Person } from '@/lib/types'
import { Pile } from '@/ui/box'
import { Loading, Primary, PrimaryLink, Problem, Round, RoundLink, SecondaryLink } from '@/ui/kit'
import { Nav } from '@/ui/nav'
import { Pawn } from '@/ui/pawn'
import { CalendarSheet, ShareSheet } from '@/ui/share'
import { DateResults } from './dates'
import { InvitationPage } from './invitation'

export const useCurrentEvening = () => useOutletContext<Evening>()

export const isComing = (p: { answer: string } | null) => p?.answer === 'yes' || p?.answer === 'maybe'
export const gameOf = (e: Evening, id: string) => e.games.find((g) => g.id === id)
export const personOf = (e: Evening, id: string) => e.participants.find((p) => p.id === id)
const planGames = (e: Evening) =>
  (e.plan?.slots ?? []).map((s) => gameOf(e, s.gameId)).filter((g): g is Game => Boolean(g))

/** Charge la soirée une fois pour tous ses écrans. */
export function EveningLayout() {
  const { slug = '' } = useParams()
  const evening = useEvening(slug)
  if (evening.isPending) return <Loading />
  if (!evening.data)
    return (
      <Problem
        message={
          evening.error?.code === 'introuvable' ? 'Cette soirée n’existe pas ou plus.' : (evening.error?.message ?? '')
        }
      >
        <SecondaryLink to="/">Revenir à l’accueil</SecondaryLink>
      </Problem>
    )
  return <Outlet context={evening.data} />
}

/** Réserve un écran à ceux qui viennent ; les autres retrouvent l'invitation. */
export function Guests({ evening, children }: { evening: Evening; children: ReactNode }) {
  if (evening.cancelled || !isComing(evening.me)) return <Navigate to={`/s/${evening.slug}`} replace />
  return children
}

export function EveningIndex() {
  const evening = useCurrentEvening()
  if (evening.cancelled && !evening.isHost)
    return (
      <Problem
        message={
          evening.dates
            ? 'Cette soirée est annulée.'
            : `La soirée du ${day(evening.startsAt, evening.tz).date} est annulée.`
        }
      >
        <SecondaryLink to="/">Voir mes soirées</SecondaryLink>
      </Problem>
    )
  if (!isComing(evening.me)) return <InvitationPage evening={evening} />
  return (
    <>
      <EveningView evening={evening} />
      <Nav />
    </>
  )
}

const TILE =
  'flex min-h-29 flex-col justify-between gap-2.5 rounded-row bg-soft px-4 py-3.5 text-left leading-[1.3] text-ink no-underline'

function Tile({
  icon,
  title,
  text,
  to,
  onClick,
}: {
  icon: ReactNode
  title: string
  text: string
  to?: string
  onClick?: () => void
}) {
  const body = (
    <>
      {icon}
      <span>
        <strong className="block text-strong">{title}</strong>
        {text}
      </span>
    </>
  )
  if (to)
    return (
      <Link to={to} className={TILE}>
        {body}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={TILE}>
        {body}
      </button>
    )
  return <div className={TILE}>{body}</div>
}

/** Une soirée où l'on va : avant, pendant, après. */
export function EveningView({ evening, children }: { evening: Evening; children?: ReactNode }) {
  const now = moment(evening)
  const games = planGames(evening)
  const live = now === 'tonight' && games.length > 0 && !evening.cancelled
  return (
    <main className="pb-32 lg:mx-auto lg:grid lg:max-w-5xl lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-8 lg:pt-8">
      <section className="overflow-hidden rounded-b-panel bg-hero px-5 pt-[max(1.1rem,env(safe-area-inset-top))] pb-5.5 text-white lg:rounded-panel">
        <div className="mx-auto max-w-lg">
          {live ? <Tonight evening={evening} games={games} /> : <Before evening={evening} games={games} />}
        </div>
      </section>
      <div className="mx-auto flex max-w-xl flex-col gap-6 px-5 pt-3.5 lg:w-full lg:pt-0">
        <div className="flex flex-col gap-2.5">
          <Tiles evening={evening} live={live} />
          {now !== 'over' && !live && <BringTile evening={evening} />}
        </div>
        <WhoComes evening={evening} />
        {children}
      </div>
    </main>
  )
}

function Before({ evening, games }: { evening: Evening; games: Game[] }) {
  const here = useLocation()
  const navigate = useNavigate()
  const [sheet, setSheet] = useState<'invite' | 'calendar' | 'picked' | null>(here.state?.invite ? 'invite' : null)
  // Sans cela, recharger la page rouvrirait l'invitation.
  const closeInvite = () => {
    setSheet(null)
    if (here.state?.invite) navigate(here.pathname, { replace: true, state: null })
  }
  const d = day(evening.startsAt, evening.tz)
  const expected = evening.participants.filter((p) => p.answer !== 'no')
  const crowd = expected.length > 4
  const base = `/s/${evening.slug}`
  const toVote = evening.me?.voted === false && evening.candidates.length > 0
  const mine = evening.owners && Object.values(evening.owners).some((o) => evening.me && o.includes(evening.me.id))
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 gap-px overflow-hidden">
          {expected.slice(0, crowd ? 5 : 4).map((p) => (
            <Pawn
              key={p.id}
              color={p.color}
              size={crowd ? 26 : 30}
              outline={p.answer === 'pending' || !(evening.dates ? p.dated : p.voted)}
            />
          ))}
          {expected.length > 5 && <span className="self-end pl-0.5 font-bold">+{expected.length - 5}</span>}
        </div>
        <div className="flex gap-2">
          {!evening.dates && (
            <Round label="Ajouter à mon agenda" tone="hero" onClick={() => setSheet('calendar')}>
              <CalendarPlus size={21} />
            </Round>
          )}
          <button
            type="button"
            onClick={() => setSheet('invite')}
            className="flex h-12 items-center gap-2 rounded-full bg-hero-2 px-4.5 font-bold text-white"
          >
            <UserPlus size={20} /> Inviter
          </button>
        </div>
      </div>
      {evening.title && <p className="mt-4 -mb-1 text-strong">{evening.title}</p>}
      <h1 className="mt-3 text-display">
        {evening.dates ? 'Quel soir' : d.weekday}
        <br />
        {evening.dates ? 'vous arrange ?' : d.date}
      </h1>
      <p className="mt-2 text-lead">
        {evening.cancelled
          ? 'Cette soirée est annulée.'
          : evening.dates
            ? `${evening.isHost && !evening.place ? 'Chez toi' : placeOf(evening)}. ${evening.isHost ? 'Touche la date à retenir' : `${evening.hostName} choisira la date`}.`
            : `${evening.isHost && !evening.place ? 'Chez toi' : placeOf(evening)}, de ${hour(evening.startsAt, evening.tz)} à ${hour(evening.endsAt, evening.tz)}`}
      </p>
      {evening.address && <p className="mt-0.5">{evening.address}</p>}
      {evening.dates ? (
        !evening.cancelled && (
          <DateResults evening={evening} dates={evening.dates} onPicked={() => setSheet('picked')} />
        )
      ) : games.length > 0 ? (
        <Pile games={games} label={`La pile de la soirée, dans l’ordre : ${list(games.map((g) => g.name))}`} />
      ) : (
        <p className="my-10 text-action">
          {evening.candidates.length
            ? 'Aucun jeu ne fait l’unanimité pour l’instant. Le programme se remplira avec les votes.'
            : 'La pile est vide. Elle se remplira avec les jeux des personnes qui viennent.'}
        </p>
      )}
      {evening.dates ? (
        !evening.cancelled && !evening.me?.dated && <PrimaryLink to={`${base}/reponse`}>Donner mes dates</PrimaryLink>
      ) : toVote ? (
        <PrimaryLink to={`${base}/vote`}>Voter pour les jeux</PrimaryLink>
      ) : games.length > 0 ? (
        <PrimaryLink to={`${base}/sacs`}>Voir qui ramène quoi</PrimaryLink>
      ) : (
        !mine && (
          <PrimaryLink to={evening.me?.account ? '/jeux/ajouter' : `${base}/apporter`}>Ajouter mes jeux</PrimaryLink>
        )
      )}
      {sheet === 'invite' && (
        <ShareSheet title="Inviter à la soirée" text={invitationText(evening)} onClose={closeInvite} />
      )}
      {sheet === 'picked' && (
        <ShareSheet title="Annoncer la date" text={pickedText(evening)} onClose={() => setSheet(null)} />
      )}
      {sheet === 'calendar' && <CalendarSheet evening={evening} onClose={() => setSheet(null)} />}
    </>
  )
}

/** Le soir même : la partie en cours, puis qui a gagné. */
function Tonight({ evening, games }: { evening: Evening; games: Game[] }) {
  const here = useLocation()
  // « Partie terminée », touché depuis la feuille de score.
  const [asking, setAsking] = useState(Boolean(here.state?.finished))
  const navigate = useNavigate()
  // Sans cela, recharger la page reposerait la question.
  useEffect(() => {
    if (here.state?.finished) navigate(here.pathname, { replace: true, state: null })
  }, [here, navigate])
  const save = useSavePlay(evening.slug)
  const undo = useUndoPlay(evening.slug)
  const slots = evening.plan?.slots ?? []
  const played = new Set(evening.plays.map((p) => p.gameId))
  const at = slots.findIndex((s) => !played.has(s.gameId))
  const slot = slots[at]
  const game = slot && gameOf(evening, slot.gameId)
  const last = evening.plays.at(-1)
  const totals = game && evening.scores[game.id]?.totals
  const finish = (winnerId: string | null) => {
    if (game) save.mutate({ gameId: game.id, winnerId }, { onSettled: () => setAsking(false) })
  }
  return (
    <>
      <div className="flex h-12 items-center justify-between">
        <span className="text-control">{game ? `Partie ${at + 1} sur ${slots.length}` : 'La soirée est finie'}</span>
        <RoundLink to={`/s/${evening.slug}/sacs`} label="Voir les sacs" tone="hero">
          <ShoppingBag size={22} />
        </RoundLink>
      </div>
      <h1 className="mt-3 text-display">{game ? game.name : 'Merci, et à bientôt'}</h1>
      <p className="mt-2 text-lead">
        {slot
          ? `Fin prévue vers ${hour(evening.startsAt, evening.tz, slot.end)}${slot.breakAfter ? ', puis une pause' : ''}`
          : `${plural(evening.plays.length, 'partie jouée', 'parties jouées')} ce soir`}
      </p>
      <div aria-hidden="true" className="mt-3.5 flex gap-1.25">
        {slots.map((s, i) => (
          <div
            key={s.gameId}
            className="h-3 overflow-hidden rounded-full bg-hero-2"
            style={{ flex: `${s.end - s.start} 1 0` }}
          >
            <div
              className="h-full rounded-full bg-sun transition-[width] duration-500 ease-out"
              style={{ width: played.has(s.gameId) ? '100%' : i === at ? '40%' : '0%' }}
            />
          </div>
        ))}
      </div>
      <Pile
        games={game ? games.filter((g) => !played.has(g.id)) : games}
        label={
          game
            ? `Encore à jouer : ${list(games.filter((g) => !played.has(g.id)).map((g) => g.name))}`
            : 'Les jeux de la soirée'
        }
      />
      {game && !asking && (
        <div className="flex flex-col gap-2.5">
          <Primary onClick={() => setAsking(true)}>Partie terminée</Primary>
          {evening.scores[game.id] && (
            <Link
              to={`/s/${evening.slug}/scores/${game.id}`}
              className="flex h-13 items-center justify-center gap-2 rounded-full bg-hero-2 text-control text-white no-underline"
            >
              <PencilLine size={20} /> Noter les scores
            </Link>
          )}
        </div>
      )}
      {game && asking && (
        <div className="flex flex-col gap-2">
          <strong className="text-action">Qui a gagné ?</strong>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3.6rem,1fr))] gap-1">
            {evening.participants.filter(isComing).map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={save.isPending}
                onClick={() => finish(p.id)}
                className="flex min-h-18 min-w-0 flex-col items-center justify-center gap-0.75 rounded-field bg-hero-2 px-1 py-1.5 text-label font-semibold text-white"
              >
                <Pawn color={p.color} />
                <span className="max-w-full truncate">{p.name}</span>
                {totals?.[p.id] !== undefined && <strong className="text-control">{number(totals[p.id] ?? 0)}</strong>}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => finish(null)}
            disabled={save.isPending}
            className="h-12 rounded-full bg-hero-2 font-bold text-white"
          >
            {game.kind === 'cooperatif' ? 'Tout le monde, ou personne' : 'Pas de gagnant'}
          </button>
        </div>
      )}
      {last && !asking && (
        <button
          type="button"
          disabled={undo.isPending}
          onClick={() => undo.mutate(last.gameId)}
          className="mt-2 h-12 w-full font-semibold text-white underline underline-offset-4"
        >
          Annuler la fin de {gameOf(evening, last.gameId)?.name}
        </button>
      )}
    </>
  )
}

/** Celles et ceux qui ont le plus de victoires. */
function leaders(e: Evening): { names: string[]; wins: number } {
  const wins = new Map<string, number>()
  for (const p of e.plays) if (p.winnerId) wins.set(p.winnerId, (wins.get(p.winnerId) ?? 0) + 1)
  const best = Math.max(0, ...wins.values())
  const ids = [...wins].filter(([, n]) => n === best).map(([id]) => id)
  return { names: ids.map((id) => (id === e.me?.id ? 'toi' : (personOf(e, id)?.name ?? ''))), wins: best }
}

function Tiles({ evening, live }: { evening: Evening; live: boolean }) {
  const [nudging, setNudging] = useState(false)
  const base = `/s/${evening.slug}`
  const plan = evening.plan
  const late = waiting(evening)
  if (!plan || evening.cancelled) return null
  const relaunch = (verb: [one: string, many: string]) => (
    <Tile
      icon={<BellRing size={24} />}
      title="Relancer"
      text={
        late.length > 2
          ? `${late.length} personnes ${verb[1]}`
          : `${list(late.map((p) => p.name))} ${late.length > 1 ? verb[1] : verb[0]}`
      }
      onClick={() => setNudging(true)}
    />
  )
  const nudge = nudging && (
    <ShareSheet title="Relancer" text={reminderText(evening, late)} onClose={() => setNudging(false)} />
  )

  if (evening.dates)
    return (
      <div className="grid grid-cols-2 gap-2.5">
        <Tile
          icon={<Dices size={24} />}
          title="Les jeux"
          text={
            evening.candidates.length === 0
              ? 'Pas encore de jeu à voter'
              : evening.me?.voted
                ? 'Revoir tes votes'
                : `Vote déjà parmi ${plural(evening.candidates.length, 'jeu', 'jeux')}`
          }
          to={`${base}/vote`}
        />
        {evening.isHost ? (
          late.length > 0 ? (
            relaunch(['doit donner ses dates', 'doivent donner leurs dates'])
          ) : (
            <Tile
              icon={<CalendarDays size={24} />}
              title="Les dates"
              text="En ajouter ou en retirer"
              to={`${base}/modifier`}
            />
          )
        ) : (
          <Tile icon={<CalendarDays size={24} />} title="Tes dates" text="Changer ta réponse" to={`${base}/reponse`} />
        )}
        {nudge}
      </div>
    )

  const played = new Set(evening.plays.map((p) => p.gameId))
  const left = plan.slots.filter((s) => !played.has(s.gameId))
  const next = left[1]
  const at = (m: number) => hour(evening.startsAt, evening.tz, m)
  const programme = live
    ? next
      ? { title: 'Ensuite', text: gameOf(evening, next.gameId)?.name ?? '' }
      : {
          title: left.length ? 'Dernière partie' : 'Le programme',
          text: left.length ? `Fin vers ${at(plan.end)}` : 'Tout est joué',
        }
    : {
        title: 'Le programme',
        text: plan.slots.length
          ? `${plural(plan.slots.length, 'jeu', 'jeux')}, fin à ${at(plan.end)}`
          : 'Rien de prévu pour l’instant',
      }

  let second: ReactNode
  if (live) {
    const top = leaders(evening)
    const me = top.names.length === 1 && top.names[0] === 'toi'
    second = (
      <Tile
        icon={<Trophy size={24} />}
        title={
          top.wins === 0 ? 'Qui mène ?' : me ? 'Tu mènes' : top.names.length > 1 ? 'Égalité' : `${top.names[0]} mène`
        }
        text={
          top.wins === 0
            ? 'Personne, pour l’instant'
            : top.names.length > 1
              ? `Entre ${list(top.names)}`
              : plural(top.wins, 'victoire', 'victoires')
        }
      />
    )
  } else if (evening.isHost && late.length > 0) {
    second = relaunch(['doit voter', 'doivent voter'])
  } else {
    const bag = plan.bags.find((b) => b.participantId === evening.me?.id)
    second = (
      <Tile
        icon={<ShoppingBag size={24} />}
        title={evening.isHost ? 'Les sacs' : bag ? 'Ton sac' : 'Les mains libres'}
        text={
          evening.isHost
            ? plan.bags.length
              ? list(plan.bags.map((b) => personOf(evening, b.participantId)?.name ?? ''))
              : 'Personne n’a rien à porter'
            : bag
              ? list(bag.gameIds.map((id) => gameOf(evening, id)?.name ?? ''))
              : 'Tu n’as rien à apporter'
        }
        to={`${base}/sacs`}
      />
    )
  }
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Tile icon={<ListOrdered size={24} />} title={programme.title} text={programme.text} to={`${base}/programme`} />
      {second}
      {nudge}
    </div>
  )
}

/** Un invité sans compte n'a pas de collection : il propose ses jeux ici. */
function BringTile({ evening }: { evening: Evening }) {
  const { me } = evening
  if (!me || me.account || evening.cancelled) return null
  const names = me.brings.map((id) => gameOf(evening, id)?.name ?? '')
  return (
    <Link
      to={`/s/${evening.slug}/apporter`}
      className="flex items-center gap-3.5 rounded-row bg-soft px-4 py-3.5 leading-[1.3] text-ink no-underline"
    >
      <PackagePlus size={24} className="flex-none" />
      <span className="min-w-0">
        <strong className="block text-strong">J’apporte aussi</strong>
        {names.length === 0
          ? 'Propose un de tes jeux'
          : names.length > 3
            ? `Tu proposes ${names.length} jeux`
            : `Tu proposes ${list(names)}`}
      </span>
    </Link>
  )
}

function status(p: Person, picking: boolean): string {
  if (p.host) return 'reçoit'
  if (p.answer === 'pending') return 'n’a pas répondu'
  if (p.answer === 'no') return picking && p.dated ? 'aucune date possible' : 'ne vient pas'
  if (picking) return p.dated ? 'a donné ses dates' : 'n’a pas donné ses dates'
  const vote = p.voted ? 'a voté' : 'n’a pas voté'
  return p.answer === 'maybe' ? `peut-être, ${vote}` : vote
}

function WhoComes({ evening }: { evening: Evening }) {
  const yes = evening.participants.filter(isComing)
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-section">
        {yes.length > 1 && !evening.dates ? `${yes.length} personnes viennent` : 'Qui vient ?'}
      </h2>
      <ul className="flex flex-col">
        {evening.participants.map((p) => (
          <li key={p.id} className="flex min-h-12 items-center gap-3">
            <Pawn
              color={p.answer === 'no' ? 'var(--dim)' : p.color}
              size={28}
              outline={p.answer === 'pending' || p.answer === 'no'}
            />
            <span className={`text-strong ${p.answer === 'no' ? 'text-dim line-through' : ''}`}>
              {p.name}
              {p.id === evening.me?.id && ' (toi)'}
            </span>
            <span className="ml-auto text-sec">{status(p, evening.dates !== null)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex flex-wrap gap-2">
        {evening.isHost ? (
          <SecondaryLink to={`/s/${evening.slug}/modifier`}>
            <Pencil size={18} /> Modifier la soirée
          </SecondaryLink>
        ) : (
          <SecondaryLink to={`/s/${evening.slug}/reponse`}>Changer ma réponse</SecondaryLink>
        )}
        {evening.me?.voted && <SecondaryLink to={`/s/${evening.slug}/vote`}>Revoir mes votes</SecondaryLink>}
      </div>
    </section>
  )
}
