import { ArrowLeft, Delete, Printer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useMark } from '@/lib/api'
import { number } from '@/lib/text'
import type { Person, ScoreSheet } from '@/lib/types'
import { Primary, PrimaryLink, RoundLink, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { LineName } from '@/ui/score-lines'
import { Guests, gameOf, isComing, useCurrentEvening } from './evening'

interface Cell {
  line: string
  personId: string
}

/** La feuille de score d'une partie. Tout le monde peut la remplir, chacun sur son téléphone. */
export function MarksPage() {
  const evening = useCurrentEvening()
  const navigate = useNavigate()
  const { gameId = '' } = useParams()
  const mark = useMark(evening.slug)
  const toast = useToast()
  const [cell, setCell] = useState<Cell | null>(null)
  /** Ce qu'on tape. null : la case n'a pas encore été touchée. */
  const [draft, setDraft] = useState<string | null>(null)

  const game = gameOf(evening, gameId)
  const sheet = evening.scores[gameId]
  // Quelqu'un qui a dû partir garde ses points.
  const players = evening.participants.filter((p) => isComing(p) || sheet?.totals[p.id] !== undefined)
  const current = evening.plan?.slots.find((s) => !evening.plays.some((p) => p.gameId === s.gameId))?.gameId === gameId

  const save = () => {
    if (!cell || draft === null) return
    const points = draft === '' || draft === '-' ? null : Number(draft)
    if (points === (sheet?.points[cell.line]?.[cell.personId] ?? null)) return
    mark.mutate({ gameId, line: cell.line, participantId: cell.personId, points }, { onError: (e) => toast(e.message) })
  }
  const go = (to: Cell | null) => {
    save()
    setCell(to)
    setDraft(null)
  }
  const next = () => {
    if (!cell || !sheet) return
    const row = sheet.lines.indexOf(cell.line)
    const person = players[players.findIndex((p) => p.id === cell.personId) + 1]
    const line = sheet.lines[row + 1]
    if (person) go({ line: cell.line, personId: person.id })
    else go(line && players[0] ? { line, personId: players[0].id } : null)
  }
  const press = (key: string) => {
    if (!cell) return
    const before = String(sheet?.points[cell.line]?.[cell.personId] ?? '')
    if (key === '-') {
      const text = draft ?? before
      setDraft(text.startsWith('-') ? text.slice(1) : `-${text}`)
    } else if (key === 'Backspace') setDraft((draft ?? '').slice(0, -1))
    else {
      const text = `${draft ?? ''}${key}`.replace(/^(-?)0+(?=\d)/, '$1')
      if (text.replace('-', '').length <= 5) setDraft(text)
    }
  }

  // Le clavier d'un ordinateur marche aussi.
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (/^[0-9]$/.test(e.key) || e.key === '-' || e.key === 'Backspace') press(e.key)
    else if (e.key === 'Escape') go(null)
    else if (e.key === 'Enter' && !(e.target as Element).closest('[data-keypad]')) next()
    else return
    e.preventDefault()
  }
  const keys = useRef(onKey)
  useEffect(() => {
    keys.current = onKey
  })
  const open = cell !== null
  useEffect(() => {
    if (!open) return
    const listen = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [open])

  if (evening.dates || !game || !sheet) return <Navigate to={`/s/${evening.slug}`} replace />
  const person = cell && players.find((p) => p.id === cell.personId)

  return (
    <Guests evening={evening}>
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="flex items-center gap-3.5 px-5">
          <RoundLink to={`/s/${evening.slug}`} label="Retour à la soirée">
            <ArrowLeft size={22} />
          </RoundLink>
          <h1 className="min-w-0 flex-1 text-title break-words">{game.name}</h1>
          <RoundLink to={`/s/${evening.slug}/scores`} label="Imprimer les fiches de score">
            <Printer size={22} />
          </RoundLink>
        </header>
        <p className="px-5 text-sec">
          {sheet.rounds ? 'Touche une case pour noter une manche.' : 'Touche une case pour noter des points.'} Chacun
          peut le faire sur son téléphone.
        </p>
        <Grid sheet={sheet} players={players} cell={cell} draft={draft} onPick={go} />
        <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-bg px-5 pt-3 pb-[max(1.1rem,env(safe-area-inset-bottom))]">
          {cell && person ? (
            <Keypad
              title={`${person.id === evening.me?.id ? 'Toi' : person.name}, ${sheet.rounds ? `manche ${cell.line}` : cell.line.replace(/\s*\(.*\)$/, '')}`}
              onKey={press}
              onNext={next}
              onClose={() => go(null)}
            />
          ) : current ? (
            <Primary onClick={() => navigate(`/s/${evening.slug}`, { state: { finished: true } })}>
              Partie terminée
            </Primary>
          ) : (
            <PrimaryLink to={`/s/${evening.slug}`}>Revenir à la soirée</PrimaryLink>
          )}
        </div>
      </main>
    </Guests>
  )
}

interface GridProps {
  sheet: ScoreSheet
  players: Person[]
  cell: Cell | null
  draft: string | null
  onPick: (cell: Cell) => void
}

/** À plus de cinq, les colonnes défilent et le nom des lignes reste en place. */
function Grid({ sheet, players, cell, draft, onPick }: GridProps) {
  const me = useCurrentEvening().me?.id
  const picked = useRef<HTMLButtonElement>(null)
  // La case choisie doit rester visible au-dessus du pavé.
  useEffect(() => {
    picked.current?.scrollIntoView({ block: 'center', inline: 'center' })
  }, [cell?.line, cell?.personId])
  return (
    <div className="no-scrollbar overflow-x-auto pr-4">
      <table className="w-full border-separate border-spacing-1">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 w-27 min-w-27 bg-bg pl-4 text-left align-bottom text-detail text-sec"
            >
              {sheet.rounds ? 'Manche' : 'Points'}
            </th>
            {players.map((p) => (
              <th key={p.id} scope="col" className="min-w-12 align-bottom text-label leading-tight font-bold">
                <Pawn color={p.color} size={28} className="mx-auto" />
                <span className="block max-w-20 break-words hyphens-auto">{p.id === me ? 'Toi' : p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.lines.map((line) => (
            <tr key={line}>
              <th scope="row" className="sticky left-0 z-10 bg-bg py-0 pl-4 text-left leading-tight">
                <LineName text={line} className="text-detail hyphens-auto break-words" worth="text-label" />
              </th>
              {players.map((p) => {
                const on = cell?.line === line && cell.personId === p.id
                const n = sheet.points[line]?.[p.id]
                const text = on && draft !== null ? draft.replace('-', '−') : n === undefined ? '' : number(n)
                return (
                  <td key={p.id} className="p-0">
                    <button
                      ref={on ? picked : undefined}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${p.name}, ${sheet.rounds ? `manche ${line}` : line} : ${text || 'vide'}`}
                      onClick={() => onPick({ line, personId: p.id })}
                      className={`flex h-12 w-full items-center justify-center rounded-thumb px-1 text-strong tabular-nums ${on ? 'bg-primary text-primary-ink' : 'bg-soft text-ink'}`}
                    >
                      {text}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="sticky left-0 z-10 bg-bg pl-4 text-left text-strong">
              Total
            </th>
            {players.map((p) => (
              <td key={p.id} className="h-13 rounded-thumb bg-hero text-center text-strong text-white tabular-nums">
                {sheet.totals[p.id] === undefined ? (
                  <span className="sr-only">vide</span>
                ) : (
                  <output aria-label={`Total de ${p.name}, ${number(sheet.totals[p.id] ?? 0)} points`}>
                    {number(sheet.totals[p.id] ?? 0)}
                  </output>
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

interface KeypadProps {
  title: string
  onKey: (key: string) => void
  onNext: () => void
  onClose: () => void
}

/** Le pavé de chiffres de l'app : celui de l'iPhone n'a pas de signe moins. */
function Keypad({ title, onKey, onNext, onClose }: KeypadProps) {
  const key = 'flex h-12 items-center justify-center rounded-thumb bg-soft text-action text-ink active:bg-lilac'
  return (
    <section data-keypad aria-label="Pavé de chiffres" className="mx-auto flex max-w-lg flex-col gap-2.5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <strong aria-live="polite" className="min-w-0 truncate text-strong">
          {title}
        </strong>
        <button type="button" onClick={onClose} className="h-11 flex-none px-2 text-control text-primary">
          Fermer
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
          <button key={n} type="button" className={key} onClick={() => onKey(n)}>
            {n}
          </button>
        ))}
        <button type="button" className={key} aria-label="Changer le signe" onClick={() => onKey('-')}>
          +/−
        </button>
        <button type="button" className={key} onClick={() => onKey('0')}>
          0
        </button>
        <button type="button" className={key} aria-label="Effacer" onClick={() => onKey('Backspace')}>
          <Delete size={22} />
        </button>
      </div>
      <Primary onClick={onNext}>Suivant</Primary>
    </section>
  )
}
