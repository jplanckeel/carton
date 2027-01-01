import { ArrowLeft, Hand, House, ListOrdered, Printer, Repeat2, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useAlternatives, useSetAnswer, useSetPlan } from '@/lib/api'
import { day, hour } from '@/lib/dates'
import { bagText, boxes, listText } from '@/lib/share'
import { NAME } from '@/lib/site'
import { kindLabel, list, minutes } from '@/lib/text'
import type { Evening, Game, Person, Slot } from '@/lib/types'
import { Cover } from '@/ui/cover'
import { Primary, PrimaryLink, RoundLink, Secondary, SecondaryLink, Segmented, Sheet, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { ShareSheet, WhatsAppIcon } from '@/ui/share'
import { Guests, gameOf, personOf, useCurrentEvening } from './evening'

const TABS = [
  {
    id: 'programme',
    label: (
      <>
        <ListOrdered size={20} /> Le programme
      </>
    ),
  },
  {
    id: 'sacs',
    label: (
      <>
        <ShoppingBag size={20} /> Les sacs
      </>
    ),
  },
] as const

type Tab = (typeof TABS)[number]['id']

export const PlanPage = () => <Screen tab="programme" />
export const BagsPage = () => <Screen tab="sacs" />

function Screen({ tab }: { tab: Tab }) {
  const evening = useCurrentEvening()
  const navigate = useNavigate()
  const d = day(evening.startsAt, evening.tz)
  // Sans date, on ne sait pas encore qui vient ni qui apporte quoi.
  if (evening.dates) return <Navigate to={`/s/${evening.slug}`} replace />
  return (
    <Guests evening={evening}>
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.4rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3.5 px-5">
          <RoundLink to={`/s/${evening.slug}`} label="Retour à la soirée">
            <ArrowLeft size={22} />
          </RoundLink>
          <h1 className="text-[28px] leading-none font-extrabold tracking-[-0.02em]">
            {d.weekday} {d.date}
          </h1>
        </header>
        <Segmented
          label="Affichage"
          className="mx-5 mt-3.5"
          options={TABS}
          value={tab}
          onChange={(t) => navigate(`/s/${evening.slug}/${t}`, { replace: true })}
        />
        {evening.plan?.slots.length === 0 ? (
          <p className="m-auto max-w-72 text-center text-lg text-sec">
            Rien à jouer pour l’instant. Le programme se remplit avec les jeux de ceux qui viennent, et vos votes.
          </p>
        ) : tab === 'programme' ? (
          <Programme evening={evening} />
        ) : (
          <Bags evening={evening} />
        )}
      </main>
    </Guests>
  )
}

function why(evening: Evening, slot: Slot, game: Game, at: number, total: number): string {
  const text =
    total > 1 && at === 0
      ? 'pour s’échauffer'
      : slot.fans > 1
        ? `${slot.fans} en ont très envie`
        : total > 1 && at === total - 1
          ? 'pour finir en douceur'
          : evening.fans
            ? 'ça va à tout le monde'
            : kindLabel(game.kind).toLowerCase()
  return `${minutes(game.duration)}, ${text}`
}

function Programme({ evening }: { evening: Evening }) {
  const plan = evening.plan
  const [swap, setSwap] = useState<string | null>(null)
  const set = useSetPlan(evening.slug)
  const toast = useToast()
  if (!plan) return null
  const at = (m: number) => hour(evening.startsAt, evening.tz, m)
  const lost = plan.dropped.map((id) => gameOf(evening, id)?.name).filter((n) => n !== undefined)
  return (
    <>
      {lost.length > 0 && (
        <p className="mx-5 mt-3.5 rounded-3xl bg-soft px-4.5 py-3">
          {list(lost)} {lost.length > 1 ? 'ne sont plus possibles' : 'n’est plus possible'} ce soir-là, le programme
          s’est adapté.
        </p>
      )}
      <ol className="flex flex-1 flex-col gap-1.75 px-5 pt-3.5 pb-3">
        {plan.slots.map((s, i) => {
          const g = gameOf(evening, s.gameId)
          if (!g) return null
          const length = Math.min(g.duration, 90)
          return (
            <li key={s.gameId} className="flex flex-col gap-1.75">
              <div className="flex gap-2.5">
                <span className="w-15.5 flex-none pt-3 font-bold">{at(s.start)}</span>
                <div
                  className="flex min-w-0 flex-1 items-center gap-2.75 rounded-[22px] p-2.25 transition-[height] duration-400 ease-out"
                  style={{ minHeight: 54 + length * 1.5, background: g.bg, color: g.fg }}
                >
                  <div className="flex-none" style={{ width: 40 + length }}>
                    <Cover game={g} className="w-full rounded-[13px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[19px] leading-[1.05] font-extrabold break-words">{g.name}</div>
                    <div className="mt-1 text-[15px] leading-[1.22]">{why(evening, s, g, i, plan.slots.length)}</div>
                  </div>
                  {evening.isHost && (
                    <button
                      type="button"
                      onClick={() => setSwap(g.id)}
                      aria-label={`Remplacer ${g.name}`}
                      className="flex size-11 flex-none items-center justify-center rounded-full bg-white/92 text-night"
                    >
                      <Repeat2 size={20} />
                    </button>
                  )}
                </div>
              </div>
              {s.breakAfter && (
                <div className="flex h-8 items-center gap-2.5">
                  <span className="w-15.5 flex-none font-bold">{at(s.end)}</span>
                  <span className="text-sec">Pause d’un quart d’heure</span>
                </div>
              )}
            </li>
          )
        })}
        <li className="flex h-8.5 items-center gap-2.5">
          <span className="w-15.5 flex-none font-bold">{at(plan.end)}</span>
          <span className="text-sec">
            {plan.spare >= 20 ? `Fin, avec ${minutes(plan.spare)} de marge` : 'Fin, sans traîner'}
          </span>
        </li>
      </ol>
      <div className="flex flex-col gap-2.5 px-5">
        {evening.isHost && evening.pinned && (
          <Secondary
            disabled={set.isPending}
            onClick={() => set.mutate([], { onSuccess: () => toast('Le programme suit à nouveau les votes') })}
          >
            Laisser {NAME} choisir
          </Secondary>
        )}
        <SecondaryLink to={`/s/${evening.slug}/scores`}>
          <Printer size={20} /> Imprimer les fiches de score
        </SecondaryLink>
        <PrimaryLink to={`/s/${evening.slug}/sacs`} replace>
          Voir qui ramène quoi
        </PrimaryLink>
      </div>
      {swap && <SwapSheet evening={evening} replace={swap} onClose={() => setSwap(null)} />}
    </>
  )
}

function SwapSheet({ evening, replace, onClose }: { evening: Evening; replace: string; onClose: () => void }) {
  const found = useAlternatives(evening.slug, replace)
  const set = useSetPlan(evening.slug)
  const ids = evening.plan?.slots.map((s) => s.gameId) ?? []
  return (
    <Sheet title={`À la place de ${gameOf(evening, replace)?.name}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {found.isPending && <p>Un instant…</p>}
        {found.data?.alternatives.length === 0 && <p>Aucun autre jeu ne convient pour cette soirée.</p>}
        {found.data?.alternatives.map((a) => {
          const g = found.data.games.find((x) => x.id === a.gameId)
          if (!g) return null
          const end = hour(evening.startsAt, evening.tz, a.end)
          const who = a.atHost
            ? evening.isHost
              ? 'Déjà chez toi'
              : 'Déjà sur place'
            : `${list(a.broughtBy.map((id) => personOf(evening, id)?.name ?? ''))} peut l’apporter`
          return (
            <button
              key={g.id}
              type="button"
              disabled={a.tooLong || set.isPending}
              onClick={() =>
                set.mutate(
                  ids.map((id) => (id === replace ? g.id : id)),
                  { onSuccess: onClose },
                )
              }
              className="flex items-center gap-3.25 rounded-[22px] bg-soft p-2 text-left leading-[1.3] text-ink disabled:opacity-50"
            >
              <Cover game={g} className="size-18.5 flex-none rounded-[14px]" />
              <span>
                <strong className="block text-lg leading-[1.15]">{g.name}</strong>
                {minutes(g.duration)}, {kindLabel(g.kind).toLowerCase()}
                <br />
                {a.tooLong ? `Trop long, fin à ${end}` : `${who}, fin à ${end}`}
              </span>
            </button>
          )
        })}
        {set.error && <p role="alert">{set.error.message}</p>}
      </div>
    </Sheet>
  )
}

// ---- Les sacs

function BagCard({
  evening,
  person,
  gameIds,
  tall,
  onSend,
}: {
  evening: Evening
  person: Person
  gameIds: string[]
  tall: boolean
  onSend: () => void
}) {
  const games = gameIds.map((id) => gameOf(evening, id)).filter((g): g is Game => Boolean(g))
  const many = games.length > 1
  const size = many ? 126 : 158
  const height = tall ? 324 : 302
  return (
    <div className="relative min-w-0" style={{ height }}>
      {games.map((g, i) => (
        <div
          key={g.id}
          className="absolute drop-shadow-[0_6px_8px_rgb(20_8_40/0.28)]"
          style={{
            left: many ? 3 + i * 40 : 6,
            top: Math.round(height - 154 - size * 0.84 + (many ? i * 18 : 0)),
            width: size,
            height: size,
            transform: `rotate(${many ? ([-7, 7, 2][i % 3] ?? 0) : -4}deg)`,
          }}
        >
          <Cover game={g} alt={g.name} className="size-full rounded-md" />
        </div>
      ))}
      <div
        className="absolute inset-x-0 bottom-0 flex h-39 flex-col justify-between overflow-hidden rounded-t-lg rounded-b-[32px] px-3.5 pt-3 pb-3.5 text-night"
        style={{ background: person.color }}
      >
        <svg width="78" height="34" viewBox="0 0 84 38" aria-hidden="true" className="flex-none self-center">
          <path
            d="M8 4v8c0 14 14 20 34 20s34-6 34-20V4"
            fill="none"
            stroke="#1C1433"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[26px] leading-[1.1] font-extrabold">
              {person.id === evening.me?.id ? 'Toi' : person.name}
            </div>
            <div className="mt-0.5 text-[15px] leading-[1.2]">{boxes(games.length)}</div>
          </div>
          {person.id !== evening.me?.id && (
            <button
              type="button"
              onClick={onSend}
              aria-label={`Envoyer sa liste à ${person.name}`}
              className="flex size-11 flex-none items-center justify-center rounded-full bg-night/12"
            >
              <WhatsAppIcon size={24} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const COUNT = ['Aucun sac', 'Un seul sac', 'Deux sacs', 'Trois sacs', 'Quatre sacs', 'Cinq sacs', 'Six sacs']

function Bags({ evening }: { evening: Evening }) {
  const plan = evening.plan
  const answer = useSetAnswer(evening.slug)
  const [sending, setSending] = useState<string | null>(null)
  const [note, setNote] = useState('')
  if (!plan) return null
  const n = plan.bags.length
  const name = (id: string) => gameOf(evening, id)?.name ?? ''
  const people = evening.participants.filter((p) => p.answer !== 'pending')

  const toggle = (p: Person) => {
    const before = plan.slots.map((s) => s.gameId)
    const leaving = p.answer !== 'no'
    answer.mutate(
      { id: p.id, answer: leaving ? 'no' : 'yes' },
      {
        onSuccess: (e) => {
          const after = e.plan?.slots.map((s) => s.gameId) ?? []
          const title = (id: string) => e.games.find((g) => g.id === id)?.name ?? name(id)
          const lost = before.filter((id) => !after.includes(id)).map(title)
          const added = after.filter((id) => !before.includes(id)).map(title)
          const change =
            lost.length && added.length
              ? `${list(added)} ${added.length > 1 ? 'remplacent' : 'remplace'} ${list(lost)}.`
              : lost.length
                ? `on se passe de ${list(lost)}.`
                : added.length
                  ? `${list(added)} ${added.length > 1 ? 'entrent' : 'entre'} au programme.`
                  : 'les jeux ne changent pas.'
          setNote(`${leaving ? `Sans ${p.name}` : `Avec ${p.name}`}, ${change}`)
        },
      },
    )
  }
  const summary =
    n === 0
      ? 'Tout est déjà sur place, personne n’a rien à porter.'
      : `${COUNT[n] ?? `${n} sacs`} ${n > 1 ? 'suffisent' : 'suffit'} pour la soirée.${evening.isHost ? ' Touche un pion si quelqu’un annule.' : ''}`

  return (
    <div className="flex flex-1 flex-col px-5 pt-3.5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(3.4rem,1fr))] gap-0.5">
        {people.map((p) => {
          const gone = p.answer === 'no'
          const body = (
            <>
              <Pawn color={gone ? 'var(--dim)' : p.color} size={36} outline={gone} />
              <span className={`max-w-full truncate ${gone ? 'text-dim line-through' : ''}`}>
                {p.id === evening.me?.id ? 'Toi' : p.name}
              </span>
            </>
          )
          const box =
            'flex h-17 min-w-0 max-w-22 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[15px] font-semibold'
          return evening.isHost && !p.host ? (
            <button
              key={p.id}
              type="button"
              aria-pressed={!gone}
              disabled={answer.isPending}
              onClick={() => toggle(p)}
              aria-label={
                gone
                  ? `${p.name} ne vient pas, toucher pour annuler`
                  : `${p.name} vient, toucher pour signaler son absence`
              }
              className={box}
            >
              {body}
            </button>
          ) : (
            <div key={p.id} className={box}>
              {body}
            </div>
          )
        })}
      </div>
      <p aria-live="polite" className="mt-2 min-h-11.5 text-[17px]">
        {note || summary}
      </p>
      {n > 0 && (
        <div
          className={`mt-2 grid gap-2.5 ${n === 1 ? 'mx-auto w-50 grid-cols-1' : 'grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(10.5rem,12.5rem))] sm:justify-center'}`}
        >
          {plan.bags.map((b) => {
            const p = personOf(evening, b.participantId)
            return (
              p && (
                <BagCard
                  key={p.id}
                  evening={evening}
                  person={p}
                  gameIds={b.gameIds}
                  tall={n < 3}
                  onSend={() => setSending(p.id)}
                />
              )
            )
          })}
        </div>
      )}
      <ul className="mt-4 mb-5 flex flex-col gap-2.25 text-[17px]">
        {plan.atHost.length > 0 && (
          <li className="flex gap-2.75">
            <House size={22} className="flex-none" />
            <span>
              <strong>{evening.isHost ? 'Déjà chez toi :' : 'Déjà sur place :'}</strong> {list(plan.atHost.map(name))}
            </span>
          </li>
        )}
        {plan.freeHands.length > 0 && (
          <li className="flex gap-2.75">
            <Hand size={22} className="flex-none" />
            <span>
              <strong>Les mains libres :</strong>{' '}
              {list(plan.freeHands.map((id) => (id === evening.me?.id ? 'toi' : (personOf(evening, id)?.name ?? ''))))}
            </span>
          </li>
        )}
      </ul>
      <Primary className="mt-auto" onClick={() => setSending('all')}>
        <WhatsAppIcon /> Envoyer la liste
      </Primary>
      {sending && (
        <ShareSheet
          title={sending === 'all' ? 'Envoyer la liste' : `Le sac de ${personOf(evening, sending)?.name}`}
          text={sending === 'all' ? listText(evening) : bagText(evening, sending)}
          onClose={() => setSending(null)}
        />
      )}
    </div>
  )
}
