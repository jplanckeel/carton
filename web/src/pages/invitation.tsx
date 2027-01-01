import { ArrowLeft, Brain, CalendarPlus, Clock, Handshake, House, PartyPopper } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useMe, useReply } from '@/lib/api'
import { day, hour } from '@/lib/dates'
import { list, plural } from '@/lib/text'
import type { Answer, Evening, Kind, Vote } from '@/lib/types'
import { Box } from '@/ui/box'
import { Field, Primary, RoundLink, useToast } from '@/ui/kit'
import { PAWN_COLORS, Pawn } from '@/ui/pawn'
import { PawnPicker } from '@/ui/pawn-picker'
import { CalendarSheet } from '@/ui/share'
import { DateChoices, DateList } from './dates'
import { useCurrentEvening } from './evening'

// Trois boîtes dessinées : tant qu'on n'a pas répondu, les vrais jeux restent secrets.
const box = (name: string, duration: number, bg: string, fg: string, spine: string, spineFg: string) => ({
  id: name,
  name,
  duration,
  bg,
  fg,
  spine,
  spineFg,
  imageUrl: '',
  pitch: '',
  kind: 'ambiance' as const,
  weight: 'facile' as const,
  minPlayers: 2,
  maxPlayers: 6,
  bestPlayers: [],
  learn: 0,
  minAge: 0,
  steps: [],
  tags: [],
  contents: [],
})
const SCENE = [
  {
    game: box('Encore une', 45, '#0a5568', '#ffffff', '#c93a20', '#ffffff'),
    size: 178,
    at: 'translate3d(-192px,-92px,-90px) rotateY(34deg)',
  },
  {
    game: box('Ta revanche', 40, '#f47b20', '#17324d', '#17324d', '#fff3dc'),
    size: 178,
    at: 'translate3d(18px,-92px,-90px) rotateY(-36deg)',
  },
  {
    game: box('On joue ?', 60, '#ffc421', '#231942', '#f2542d', '#231942'),
    size: 204,
    at: 'translate3d(-102px,-84px,46px) rotateY(-16deg)',
  },
]

/** Ce que voit une personne qui ouvre le lien. */
export function InvitationPage({ evening }: { evening: Evening }) {
  const navigate = useNavigate()
  const toast = useToast()
  const me = useMe()
  const reply = useReply(evening.slug)
  const [declining, setDeclining] = useState(false)
  const [name, setName] = useState(evening.me?.name ?? me.data?.name ?? '')
  const d = evening.dates ? { weekday: 'Quel soir', date: 't’arrange ?' } : day(evening.startsAt, evening.tz)
  const coming = evening.participants.filter((p) => (p.answer === 'yes' || p.answer === 'maybe') && !p.host)
  const declined = evening.me?.answer === 'no'

  const decline = (e: FormEvent) => {
    e.preventDefault()
    const color = evening.me?.color ?? me.data?.color ?? PAWN_COLORS[4] ?? '#A9DB7C'
    reply.mutate(
      { name, color, answer: 'no', moods: [] },
      {
        onSuccess: () => {
          setDeclining(false)
          toast(`${evening.hostName} est au courant`)
        },
      },
    )
  }

  return (
    <main className="flex min-h-dvh flex-col bg-hero px-5 pt-[max(1.9rem,env(safe-area-inset-top))] pb-6 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <p className="text-[21px] font-semibold">{evening.hostName} t’invite à jouer</p>
        <h1
          className="mt-2.5 leading-[0.88] font-extrabold tracking-[-0.04em] whitespace-nowrap"
          // La plus longue des deux lignes occupe toute la largeur, sans passer à la ligne.
          style={{ fontSize: `min(76px, calc((100vw - 40px) / ${Math.max(d.weekday.length, d.date.length) * 0.5}))` }}
        >
          {d.weekday}
          <br />
          {d.date}
        </h1>
        <div aria-hidden="true" className="relative -mx-5 mt-2 h-86 overflow-hidden" style={{ perspective: 1100 }}>
          <div
            className="absolute top-46 left-1/2"
            style={{ transformStyle: 'preserve-3d', transform: 'rotateX(-10deg)' }}
          >
            {SCENE.map((s) => (
              <div key={s.game.id} className="absolute top-0 left-0" style={{ transformStyle: 'preserve-3d' }}>
                <Box game={s.game} size={s.size} transform={s.at} />
              </div>
            ))}
          </div>
        </div>
        <ul className="flex flex-col gap-2 text-lg font-medium">
          {evening.dates ? (
            <li className="mb-1.5">
              <DateList dates={evening.dates} tz={evening.tz} />
            </li>
          ) : (
            <li className="flex items-center gap-2.5">
              <Clock size={22} /> De {hour(evening.startsAt, evening.tz)} à {hour(evening.endsAt, evening.tz)}
            </li>
          )}
          <li className="flex items-center gap-2.5">
            <House size={22} /> {evening.place || `Chez ${evening.hostName}`}
          </li>
          {coming.length > 0 && (
            <li className="flex items-center gap-2.5">
              <span className="flex">
                {coming.slice(0, 4).map((p) => (
                  <Pawn key={p.id} color={p.color} size={24} className="-mr-1" />
                ))}
              </span>
              <span className="pl-1">
                {evening.dates
                  ? plural(coming.length, 'personne a déjà répondu', 'personnes ont déjà répondu')
                  : coming.length > 3
                    ? `${plural(coming.length, 'personne vient', 'personnes viennent')}`
                    : `${list(coming.map((p) => p.name))} ${coming.length > 1 ? 'viennent' : 'vient'}`}
              </span>
            </li>
          )}
        </ul>
        <div className="mt-auto flex flex-col gap-2.5 pt-6">
          {declining ? (
            <form onSubmit={decline} className="flex flex-col gap-2.5">
              <Field
                label="Ton prénom, pour prévenir"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={30}
                required
                autoComplete="given-name"
              />
              {reply.error && <p role="alert">{reply.error.message}</p>}
              <Primary type="submit" disabled={reply.isPending}>
                Prévenir {evening.hostName}
              </Primary>
              <button type="button" onClick={() => setDeclining(false)} className="h-12 font-bold text-white">
                Finalement, je viens
              </button>
            </form>
          ) : (
            <>
              {declined && (
                <p className="text-lg font-semibold">
                  {evening.dates && evening.me?.dated
                    ? 'Aucune de ces dates ne te va. Si ça change, redonne tes dates.'
                    : 'Tu as répondu que tu ne venais pas.'}
                </p>
              )}
              <Primary onClick={() => navigate(`/s/${evening.slug}/reponse`)}>
                {evening.dates ? 'Donner mes dates' : declined ? 'Finalement, je viens' : 'Je viens'}
              </Primary>
              {!declined && (
                <button
                  type="button"
                  onClick={() => setDeclining(true)}
                  className="h-14 rounded-full bg-hero-2 text-[17px] font-bold text-white"
                >
                  Pas cette fois
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}

const WISHES: { id: Kind; label: string; icon: typeof Brain }[] = [
  { id: 'ambiance', label: 'Rigoler', icon: PartyPopper },
  { id: 'strategie', label: 'Réfléchir', icon: Brain },
  { id: 'cooperatif', label: 'Coopérer', icon: Handshake },
]

/** « Je viens » : un pion, un prénom, une envie. Puis les votes. */
export function ReplyPage() {
  const evening = useCurrentEvening()
  const navigate = useNavigate()
  const user = useMe()
  const reply = useReply(evening.slug)
  const me = evening.me
  const taken: Record<string, string> = {}
  for (const p of evening.participants) if (p.id !== me?.id && p.answer !== 'no') taken[p.color] = p.name
  const wanted = me?.color ?? user.data?.color
  const free = PAWN_COLORS.find((c) => !taken[c]) ?? '#FFC93C'

  const [picked, setPicked] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [moods, setMoods] = useState<Kind[]>(me?.moods ?? [])
  const [dates, setDates] = useState<Record<string, Vote>>(me?.dates ?? {})
  const [missing, setMissing] = useState(false)
  const [calendar, setCalendar] = useState<Evening | null>(null)
  const color = picked ?? (wanted && !taken[wanted] ? wanted : free)
  const name = typed ?? me?.name ?? user.data?.name ?? ''
  const already = me?.answer === 'yes' || me?.answer === 'maybe'

  if (evening.cancelled) return <Navigate to={`/s/${evening.slug}`} replace />

  const next = (e: Evening) =>
    navigate(e.candidates.length > 0 && !e.me?.voted ? `/s/${e.slug}/vote` : `/s/${e.slug}`, { replace: true })
  const send = (answer: Answer) => {
    // Une date retirée entre-temps par l'hôte ne part pas.
    const known = evening.dates?.filter((d) => dates[d.id] !== undefined).map((d) => [d.id, dates[d.id] as Vote])
    const incomplete = answer !== 'no' && known !== undefined && known.length < (evening.dates?.length ?? 0)
    setMissing(incomplete)
    if (incomplete) return
    reply.mutate(
      { name, color, answer, moods, ...(known && answer !== 'no' && { dates: Object.fromEntries(known) }) },
      {
        onSuccess: (e) => {
          if (e.me?.answer === 'no' || already) navigate(`/s/${e.slug}`, { replace: true })
          else setCalendar(e)
        },
      },
    )
  }

  return (
    <main className="flex min-h-dvh flex-col bg-hero text-white">
      <div className="mx-auto w-full max-w-md px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <RoundLink to={`/s/${evening.slug}`} label="Retour à l’invitation" tone="hero">
          <ArrowLeft size={22} />
        </RoundLink>
        <div className="-mt-9 flex flex-col items-center">
          <Pawn color={color} size={132} />
          <h1 className="mt-1 text-[34px] leading-none font-extrabold tracking-[-0.02em]">Choisis ton pion</h1>
        </div>
        <div className="mt-3.5 mb-4.5">
          <PawnPicker value={color} onChange={setPicked} taken={taken} />
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send('yes')
        }}
        className="flex-1 rounded-t-[36px] bg-bg px-5 pt-5 pb-[max(1.4rem,env(safe-area-inset-bottom))] text-ink"
      >
        <div className="mx-auto flex h-full w-full max-w-md flex-col gap-3.5">
          <Field
            label="Ton prénom"
            value={name}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={30}
            required
            autoComplete="given-name"
          />
          {evening.dates && (
            <>
              <span className="text-xl font-bold">Quel soir t’arrange ?</span>
              <div className="-mt-1">
                <DateChoices dates={evening.dates} tz={evening.tz} value={dates} onChange={setDates} />
              </div>
            </>
          )}
          <span className="text-xl font-bold">Ce soir-là, tu as envie de…</span>
          {/* biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille */}
          <div role="group" aria-label="Tes envies" className="-mt-1 grid grid-cols-3 gap-2">
            {WISHES.map(({ id, label, icon: Icon }) => {
              const on = moods.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMoods(on ? moods.filter((m) => m !== id) : [...moods, id])}
                  className={`token flex h-21 flex-col items-center justify-center gap-1.5 text-base font-bold ${on ? 'rounded-[18px] bg-sun text-night' : 'rounded-[34px] bg-soft text-ink'}`}
                >
                  <Icon size={26} />
                  {label}
                </button>
              )
            })}
          </div>
          {(missing || reply.error) && (
            <p role="alert" className="font-semibold">
              {missing ? 'Réponds pour chaque date proposée.' : reply.error?.message}
            </p>
          )}
          <div className="mt-auto flex flex-col gap-1 pt-3">
            <Primary type="submit" disabled={reply.isPending}>
              {already ? 'Enregistrer' : evening.dates ? 'Envoyer mes dates' : 'Je viens'}
            </Primary>
            <div className="grid auto-cols-fr grid-flow-col">
              {!evening.dates && (
                <button
                  type="button"
                  disabled={reply.isPending || !name.trim()}
                  onClick={() => send('maybe')}
                  className="h-12 font-bold disabled:opacity-50"
                >
                  Peut-être
                </button>
              )}
              <button
                type="button"
                disabled={reply.isPending || !name.trim()}
                onClick={() => send('no')}
                className="h-12 font-bold disabled:opacity-50"
              >
                Je ne viens pas
              </button>
            </div>
            {!user.data && <p className="text-center text-sec">Pas besoin de créer un compte</p>}
          </div>
        </div>
      </form>
      {calendar && <Confirmed evening={calendar} onNext={() => next(calendar)} />}
    </main>
  )
}

/** Juste après « Je viens » : le bon moment pour noter la date. */
function Confirmed({ evening, onNext }: { evening: Evening; onNext: () => void }) {
  const [sheet, setSheet] = useState(false)
  const d = day(evening.startsAt, evening.tz)
  const vote = evening.candidates.length > 0
  return (
    <div className="fixed inset-0 z-10 flex flex-col overflow-y-auto bg-hero px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-6 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="mx-auto my-auto py-6">
          <Pawn color={evening.me?.color ?? '#FFC93C'} size={210} />
        </div>
        <h2 className="text-[44px] leading-[0.95] font-extrabold tracking-[-0.03em]">
          {evening.dates ? 'C’est noté' : `À ${d.weekday.toLowerCase()}`}, {evening.me?.name}
        </h2>
        <p className="mt-3 text-lg">
          {evening.dates
            ? `${evening.hostName} choisira la date. Reviens par le même lien pour la voir et la mettre dans ton agenda.`
            : `${evening.hostName} t’attend le ${d.date} à ${hour(evening.startsAt, evening.tz)}.`}
          {evening.address && ` C’est au ${evening.address}.`}
        </p>
        {evening.dates ? (
          <div className="h-6" />
        ) : (
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="mt-6 mb-2.5 flex h-15 items-center justify-center gap-2.5 rounded-full bg-hero-2 text-[19px] font-bold text-white"
          >
            <CalendarPlus size={22} /> Ajouter à mon agenda
          </button>
        )}
        <Primary onClick={onNext}>{vote ? 'Choisir mes jeux' : 'Voir la soirée'}</Primary>
      </div>
      {sheet && <CalendarSheet evening={evening} onClose={() => setSheet(false)} />}
    </div>
  )
}
