import { ArrowLeft, Check, Printer } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { day } from '@/lib/dates'
import { chunks } from '@/lib/text'
import type { Evening, Game, Person } from '@/lib/types'
import { Primary, RoundLink } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { Guests, gameOf, isComing, useCurrentEvening } from './evening'

/** Au-delà, les colonnes sont trop étroites pour écrire : on ajoute une fiche. */
const COLUMNS = 10
const ROUNDS = ['1', '2', '3', '4', '5', '6', '7', '8']
const TRIES = ['1', '2', '3', '4']

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

/** Les fiches de score du programme, à imprimer avec les noms des joueurs. */
export function ScoresPage() {
  const evening = useCurrentEvening()
  const [skipped, setSkipped] = useState<string[]>([])
  // On ne retient que les choix faits à la main : quelqu'un qui répond entre-temps s'ajoute tout seul.
  const [changed, setChanged] = useState<string[]>([])
  const d = day(evening.startsAt, evening.tz)
  const title = `Fiches de score, ${d.weekday.toLowerCase()} ${d.date}`

  // Le titre de la page devient le nom du PDF.
  useEffect(() => {
    const before = document.title
    document.title = title
    return () => {
      document.title = before
    }
  }, [title])

  // Comme le programme : tant que la date se vote, on ne sait pas encore qui vient.
  if (evening.dates) return <Navigate to={`/s/${evening.slug}`} replace />

  const games = (evening.plan?.slots ?? []).map((s) => gameOf(evening, s.gameId)).filter((g) => g !== undefined)
  const people = evening.participants.filter((p) => p.answer !== 'no')
  const players = people.filter((p) => isComing(p) !== changed.includes(p.id))
  const chosen = games.filter((g) => !skipped.includes(g.id))
  const ready = chosen.length > 0 && players.length > 0

  return (
    <Guests evening={evening}>
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-5 pt-[max(1rem,env(safe-area-inset-top))] print:block print:max-w-none print:p-0">
        <header className="flex items-center gap-3.5 print:hidden">
          <RoundLink to={`/s/${evening.slug}/programme`} label="Retour au programme">
            <ArrowLeft size={22} />
          </RoundLink>
          <h1 className="text-[28px] leading-none font-extrabold tracking-[-0.02em]">Fiches de score</h1>
        </header>
        {games.length === 0 ? (
          <p className="m-auto max-w-72 text-center text-lg text-sec">
            Le programme est vide. Reviens quand il y aura des jeux à jouer.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-4 print:hidden">
              <Choices title="Les jeux">
                {games.map((g) => (
                  <Choice
                    key={g.id}
                    on={!skipped.includes(g.id)}
                    onClick={() => setSkipped(toggle(skipped, g.id))}
                    icon={<span className="size-5 rounded-md" style={{ background: g.bg }} />}
                  >
                    {g.name}
                  </Choice>
                ))}
              </Choices>
              <Choices title="Les joueurs">
                {people.map((p) => (
                  <Choice
                    key={p.id}
                    on={players.includes(p)}
                    onClick={() => setChanged(toggle(changed, p.id))}
                    icon={<Pawn color={p.color} size={20} />}
                  >
                    {p.name}
                  </Choice>
                ))}
              </Choices>
            </div>
            <section aria-label="Aperçu" className="flex flex-col gap-3 print:block">
              {ready ? (
                chosen.flatMap((g) =>
                  chunks(players, COLUMNS).map((group) => (
                    <ScoreSheet key={`${g.id} ${group[0]?.id}`} game={g} players={group} evening={evening} />
                  )),
                )
              ) : (
                <p className="py-10 text-center text-lg text-sec">
                  {chosen.length === 0 ? 'Choisis au moins un jeu.' : 'Choisis au moins un joueur.'}
                </p>
              )}
            </section>
            <div className="sticky bottom-0 -mx-5 mt-auto border-t border-line bg-bg px-5 pt-3 pb-[max(1.1rem,env(safe-area-inset-bottom))] print:hidden">
              <Primary disabled={!ready} onClick={() => window.print()}>
                <Printer size={22} /> Imprimer
              </Primary>
            </div>
          </>
        )}
      </main>
    </Guests>
  )
}

function Choices({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-lg font-extrabold">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

function Choice({
  on,
  onClick,
  icon,
  children,
}: {
  on: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex min-h-11 max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-left font-bold ${on ? 'bg-soft text-ink' : 'text-dim line-through shadow-[inset_0_0_0_2px_var(--line)]'}`}
    >
      {icon}
      <span className="min-w-0 break-words">{children}</span>
      {on && <Check size={18} className="flex-none" />}
    </button>
  )
}

const CELL = 'border-[0.1em] border-night/45'

/**
 * Une fiche. Ses mesures sont en em, et un em vaut un soixantième de sa largeur :
 * l'aperçu sur le téléphone est la feuille en petit. Deux fiches courtes tiennent sur une page A4.
 */
function ScoreSheet({ game, players, evening }: { game: Game; players: Person[]; evening: Evening }) {
  const d = day(evening.startsAt, evening.tz)
  return (
    <article className="@container break-inside-avoid overflow-hidden rounded-2xl bg-white text-night ring-1 ring-line print:rounded-none print:ring-0">
      <div className="p-[3.4em] pb-[1.6em] text-[calc(100cqw/60)] leading-[1.2]">
        <header className="mb-[1em] flex items-end justify-between gap-[2em]">
          <h2 className="min-w-0 text-[2.3em] leading-none font-extrabold break-words">{game.name}</h2>
          <p className="flex-none text-[1.2em]">
            {d.weekday} {d.date}
          </p>
        </header>
        {game.kind === 'cooperatif' && !game.scoreLines ? (
          <Together players={players} />
        ) : (
          <Grid lines={game.scoreLines} players={players} />
        )}
      </div>
    </article>
  )
}

function Grid({ lines, players }: { lines: string[] | undefined; players: Person[] }) {
  const small = players.length > 6
  return (
    <table className="w-full table-fixed border-collapse text-[1em]">
      <thead>
        <tr>
          <th scope="col" className={`w-[12.5em] px-[0.6em] text-left align-bottom font-semibold ${CELL}`}>
            <span className="block pb-[0.5em] text-[1.1em]">{lines ? 'Points' : 'Manche'}</span>
          </th>
          {players.map((p) => (
            <th key={p.id} scope="col" className={`px-[0.2em] py-[0.4em] align-bottom ${CELL}`}>
              <Pawn color={p.color} className="mx-auto h-[1.9em] w-[1.8em]" />
              <span
                className={`mt-[0.2em] block leading-[1.1] font-bold break-words hyphens-auto ${small ? 'text-[1em]' : 'text-[1.3em]'}`}
              >
                {p.name}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(lines ?? ROUNDS).map((line) => (
          <tr key={line} className="h-[2.7em]">
            <th scope="row" className={`px-[0.6em] text-left leading-[1.05] font-medium ${CELL}`}>
              <span className="text-[1.1em]">{line}</span>
            </th>
            {players.map((p) => (
              <td key={p.id} className={CELL} />
            ))}
          </tr>
        ))}
        <tr className="h-[3em]">
          <th scope="row" className={`border-t-[0.25em] px-[0.6em] text-left font-extrabold ${CELL}`}>
            <span className="text-[1.3em]">Total</span>
          </th>
          {players.map((p) => (
            <td key={p.id} className={`border-t-[0.25em] ${CELL}`} />
          ))}
        </tr>
      </tbody>
    </table>
  )
}

/** Un jeu coopératif : pas de points, on gagne ou on perd ensemble. */
function Together({ players }: { players: Person[] }) {
  return (
    <>
      <ul className="mb-[1em] flex flex-wrap gap-x-[1.6em] gap-y-[0.5em]">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-[0.4em] font-bold">
            <Pawn color={p.color} className="h-[1.9em] w-[1.8em]" />
            <span className="text-[1.3em]">{p.name}</span>
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="h-[2.35em]">
            {['Partie', 'Gagnée', 'Perdue'].map((t) => (
              <th key={t} scope="col" className={`w-[6em] text-[1.1em] font-semibold ${CELL}`}>
                {t}
              </th>
            ))}
            <th scope="col" className={`px-[0.6em] text-left text-[1.1em] font-semibold ${CELL}`}>
              À retenir
            </th>
          </tr>
        </thead>
        <tbody>
          {TRIES.map((n) => (
            <tr key={n} className="h-[3.4em]">
              <th scope="row" className={`text-[1.1em] font-medium ${CELL}`}>
                {n}
              </th>
              <td className={CELL} />
              <td className={CELL} />
              <td className={CELL} />
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
