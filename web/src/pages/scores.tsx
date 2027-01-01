import { ArrowLeft, Check, PencilLine, Printer } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { day } from '@/lib/dates'
import { chunks, number } from '@/lib/text'
import type { Evening, Game, Person, ScoreSheet as Scores } from '@/lib/types'
import { Cover } from '@/ui/cover'
import { Primary, RoundLink, Secondary } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { LineName, ScoreLinesSheet } from '@/ui/score-lines'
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
  const [writing, setWriting] = useState<Game | null>(null)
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
  // Seule la personne qui a le jeu dans sa collection peut écrire ses lignes.
  const mine = (g: Game) => evening.me?.account && evening.owners[g.id]?.includes(evening.me.id)
  const ready = chosen.length > 0 && players.length > 0

  return (
    <Guests evening={evening}>
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-5 pt-[max(1rem,env(safe-area-inset-top))] print:block print:max-w-none print:p-0">
        <header className="flex items-center gap-3.5 print:hidden">
          <RoundLink to={`/s/${evening.slug}/programme`} label="Retour au programme">
            <ArrowLeft size={22} />
          </RoundLink>
          <h1 className="text-title">Fiches de score</h1>
        </header>
        {games.length === 0 ? (
          <p className="m-auto max-w-72 text-center text-lead text-sec">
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
                    icon={<span className="size-5 rounded-box" style={{ background: g.bg }} />}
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
                chosen.map((g) => (
                  <div key={g.id} className="flex flex-col gap-2.5 print:block">
                    {chunks(players, COLUMNS).map((group) => (
                      <ScoreSheet key={group[0]?.id} game={g} players={group} evening={evening} />
                    ))}
                    {mine(g) && (
                      <Secondary className="mb-4 print:hidden" onClick={() => setWriting(g)}>
                        <PencilLine size={20} /> {g.scoreLines ? 'Modifier les lignes' : 'Écrire les lignes de ce jeu'}
                      </Secondary>
                    )}
                  </div>
                ))
              ) : (
                <p className="py-10 text-center text-lead text-sec">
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
        {writing && <ScoreLinesSheet game={writing} onClose={() => setWriting(null)} />}
      </main>
    </Guests>
  )
}

function Choices({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-strong">{title}</legend>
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

/** Un filet assez foncé pour se voir une fois imprimé. */
const CELL = 'rounded-[0.5em] border-[0.13em] border-hero/40'

/**
 * Une fiche. Ses mesures sont en em, et un em vaut un soixantième de sa largeur :
 * l'aperçu sur le téléphone est la feuille en petit. Deux fiches courtes tiennent sur une page A4.
 */
function ScoreSheet({ game, players, evening }: { game: Game; players: Person[]; evening: Evening }) {
  const d = day(evening.startsAt, evening.tz)
  return (
    <article className="paper @container break-inside-avoid overflow-hidden rounded-thumb bg-bg text-ink ring-1 ring-line print:rounded-none print:ring-0">
      <div className="px-[3.2em] pt-[2.8em] pb-[0.6em] text-[calc(100cqw/60)] leading-[1.15]">
        <header
          className="mb-[0.8em] flex items-center gap-[1.2em] rounded-[1.5em] p-[0.7em] pr-[1.6em]"
          style={{ background: game.bg, color: game.fg }}
        >
          <Cover game={game} eager className="w-[4.3em] flex-none" />
          <div className="min-w-0">
            <h2 className="text-[2.3em] leading-none font-extrabold tracking-[-0.02em] text-balance break-words">
              {game.name}
            </h2>
            <p className="mt-[0.35em] text-[1.25em]">
              {d.weekday} {d.date}
            </p>
          </div>
        </header>
        {game.kind === 'cooperatif' && !game.scoreLines ? (
          <Together players={players} />
        ) : (
          <Grid sheet={evening.scores[game.id]} players={players} />
        )}
      </div>
    </article>
  )
}

/** Le pion d'une personne qui dépasse de son sac, comme dans le logo. */
function Player({ person, small = false }: { person: Person; small?: boolean }) {
  return (
    <span className="flex flex-col items-center">
      <Pawn
        color={person.color}
        className="-mb-[0.7em] h-[2.6em] w-[2.4em] overflow-visible [&>path:first-child]:stroke-night/25"
      />
      <span
        className="relative flex min-h-[2.1em] w-full items-center justify-center rounded-t-[0.35em] rounded-b-[0.9em] border-[0.08em] border-night/20 px-[0.15em] py-[0.3em] text-night"
        style={{ background: person.color }}
      >
        <span
          className={`min-w-0 text-center leading-[1.05] font-extrabold break-words hyphens-auto ${small ? 'text-[0.95em]' : 'text-[1.3em]'}`}
        >
          {person.name}
        </span>
      </span>
    </span>
  )
}

/** Les points déjà notés dans l'app s'impriment aussi. */
const Points = ({ n }: { n: number | undefined }) =>
  n === undefined ? null : <span className="block text-center text-[1.3em]">{number(n)}</span>

function Grid({ sheet, players }: { sheet: Scores | undefined; players: Person[] }) {
  // Sur le papier, on laisse la place pour huit manches.
  const lines = sheet && !(sheet.rounds && sheet.lines.length < ROUNDS.length) ? sheet.lines : ROUNDS
  return (
    <table className="w-full table-fixed border-separate border-spacing-[0.3em] text-[1em]">
      <thead>
        <tr>
          <th scope="col" className="w-[13.5em] pb-[0.4em] pl-[0.8em] text-left align-bottom font-normal text-sec">
            <span className="text-[1.1em]">{sheet?.rounds ? 'Manche' : 'Points'}</span>
          </th>
          {players.map((p) => (
            <th key={p.id} scope="col" className="p-0 align-bottom">
              <Player person={p} small={players.length > 6} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line} className="h-[2.4em]">
            <th scope="row" className="rounded-[0.5em] bg-soft px-[0.8em] py-0 text-left leading-[1.05]">
              <LineName text={line} worth="text-[0.9em]" className="text-[1.15em]" />
            </th>
            {players.map((p) => (
              <td key={p.id} className={CELL}>
                <Points n={sheet?.points[line]?.[p.id]} />
              </td>
            ))}
          </tr>
        ))}
        <tr className="h-[3.1em]">
          <th scope="row" className="rounded-[0.5em] bg-hero px-[0.8em] py-0 text-left text-white">
            <span className="text-[1.4em] font-extrabold">Total</span>
          </th>
          {players.map((p) => (
            <td key={p.id} className="rounded-[0.5em] border-[0.22em] border-hero font-extrabold">
              <Points n={sheet?.totals[p.id]} />
            </td>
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
      <ul className="mx-[0.3em] mb-[0.3em] flex flex-wrap gap-[0.3em]">
        {players.map((p) => (
          <li key={p.id} className="min-w-[6.2em]">
            <Player person={p} />
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed border-separate border-spacing-[0.3em]">
        <thead>
          <tr className="text-sec">
            {['Partie', 'Gagnée', 'Perdue'].map((t) => (
              <th key={t} scope="col" className="w-[6em] font-normal">
                <span className="text-[1.1em]">{t}</span>
              </th>
            ))}
            <th scope="col" className="pl-[0.8em] text-left font-normal">
              <span className="text-[1.1em]">À retenir</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {TRIES.map((n) => (
            <tr key={n} className="h-[3.2em]">
              <th scope="row" className="rounded-[0.5em] bg-soft">
                <span className="text-[1.3em] font-extrabold">{n}</span>
              </th>
              {['gagnée', 'perdue'].map((t) => (
                <td key={t}>
                  <span className="mx-auto block size-[2em] rounded-full border-[0.16em] border-hero" />
                </td>
              ))}
              <td className={CELL} />
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
