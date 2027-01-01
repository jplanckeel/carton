import { CalendarPlus, LibraryBig } from 'lucide-react'
import { Link } from 'react-router'
import { useEvenings, useMe } from '@/lib/api'
import { day, hour, moment } from '@/lib/dates'
import { placeOf } from '@/lib/share'
import { firstVisit, NAME } from '@/lib/site'
import type { Evening } from '@/lib/types'
import { Loading, Page, PrimaryLink, Problem, Secondary, SecondaryLink } from '@/ui/kit'
import { Logo } from '@/ui/logo'
import { Nav } from '@/ui/nav'
import { Pawn } from '@/ui/pawn'
import { EveningView, isComing } from './evening'

function Row({ evening }: { evening: Evening }) {
  const d = day(evening.startsAt, evening.tz)
  const answer = evening.me?.answer
  return (
    <Link
      to={`/s/${evening.slug}`}
      className="flex items-center gap-3 rounded-3xl bg-soft px-4.5 py-3.5 text-ink no-underline"
    >
      <span className="min-w-0 flex-1">
        <strong className="block text-lg leading-tight">
          {evening.dates ? 'Date à choisir' : `${d.weekday} ${d.date}`}
        </strong>
        <span className="text-sec">
          {evening.cancelled
            ? 'Annulée'
            : answer === 'pending'
              ? `${evening.hostName} attend ta réponse`
              : answer === 'no'
                ? 'Tu n’y vas pas'
                : evening.dates
                  ? `${evening.isHost && !evening.place ? 'Chez toi' : placeOf(evening)}, ${evening.dates.length} dates proposées`
                  : `${evening.isHost && !evening.place ? 'Chez toi' : placeOf(evening)}, à ${hour(evening.startsAt, evening.tz)}`}
        </span>
      </span>
      <span className="flex flex-none">
        {evening.participants
          .filter(isComing)
          .slice(0, 5)
          .map((p) => (
            <Pawn key={p.id} color={p.color} size={24} className="-mr-1" />
          ))}
      </span>
    </Link>
  )
}

function Rows({ title, evenings }: { title: string; evenings: Evening[] }) {
  if (evenings.length === 0) return null
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {evenings.map((e) => (
        <Row key={e.slug} evening={e} />
      ))}
    </section>
  )
}

export function HomePage() {
  const me = useMe()
  const evenings = useEvenings()
  // Le serveur a déjà affiché l'accueil : on le garde pendant le chargement.
  if (me.isPending || evenings.isPending) return firstVisit && !me.data ? <Landing /> : <Loading />
  if (!evenings.data)
    return (
      <Problem message={evenings.error?.message ?? ''}>
        <Secondary onClick={() => evenings.refetch()}>Réessayer</Secondary>
      </Problem>
    )
  const sorted = [...evenings.data].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const coming = sorted.filter((e) => moment(e) !== 'over')
  const past = sorted.filter((e) => moment(e) === 'over').reverse()
  const next = coming.find((e) => !e.cancelled && isComing(e.me))
  const others = coming.filter((e) => e !== next)

  if (next)
    return (
      <>
        <EveningView evening={next}>
          <Rows title="Aussi au calendrier" evenings={others} />
          <Rows title="Déjà jouées" evenings={past.slice(0, 5)} />
        </EveningView>
        <Nav />
      </>
    )
  if (!me.data && sorted.length === 0) return <Landing />
  return (
    <>
      <Page title="Mes soirées">
        <Rows title="À venir" evenings={others} />
        <div className="flex flex-col gap-4 rounded-[34px] bg-hero px-5 pt-6 pb-5 text-white">
          <CalendarPlus size={34} />
          <p className="text-3xl leading-none font-extrabold tracking-[-0.02em]">Et si on jouait ce week-end ?</p>
          <p className="text-lg">Choisis une date, envoie le lien. Chacun vote, {NAME} dit qui ramène quoi.</p>
          <PrimaryLink to="/soirees/nouvelle">Organiser une soirée</PrimaryLink>
        </div>
        <SecondaryLink to="/jeux">
          <LibraryBig size={20} /> Ranger mes jeux
        </SecondaryLink>
        <Rows title="Déjà jouées" evenings={past.slice(0, 5)} />
      </Page>
      <Nav />
    </>
  )
}

/** Première visite, sans compte ni invitation. */
export function Landing() {
  return (
    <main className="flex min-h-dvh flex-col bg-hero px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-8">
        <p className="text-3xl font-extrabold tracking-[-0.02em]">{NAME}</p>
        <Logo className="mx-auto w-[min(76vw,20rem)]" />
        <div className="flex flex-col gap-4">
          <h1 className="text-[44px] leading-[0.94] font-extrabold tracking-[-0.03em]">
            Qui vient, à quoi on joue, qui ramène quoi
          </h1>
          <p className="text-lg">
            Mettez vos jeux de société en commun. Pour chaque soirée, tout le monde vote et {NAME} prépare les sacs.
          </p>
          <PrimaryLink to="/connexion">Commencer</PrimaryLink>
          <p className="text-center">Tu as reçu un lien ? Ouvre-le, tu n’as pas besoin de compte.</p>
          <Link
            to="/comment-ca-marche"
            className="flex h-12 items-center justify-center font-bold text-white underline underline-offset-4"
          >
            Voir comment ça marche
          </Link>
        </div>
      </div>
    </main>
  )
}
