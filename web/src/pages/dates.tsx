import { Check, Minus, X } from 'lucide-react'
import { useState } from 'react'
import { usePickDate } from '@/lib/api'
import { day, dayText, hour } from '@/lib/dates'
import { list } from '@/lib/text'
import type { Evening, ProposedDate, Vote } from '@/lib/types'
import { Primary, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'

const hours = (d: ProposedDate, tz: string) => `De ${hour(d.startsAt, tz)} à ${hour(d.endsAt, tz)}`

function Title({ date, tz }: { date: ProposedDate; tz: string }) {
  const d = day(date.startsAt, tz)
  return (
    <strong className="block text-strong">
      {d.weekday} {d.date}
    </strong>
  )
}

/** Les dates proposées, sur l'invitation. */
export function DateList({ dates, tz }: { dates: ProposedDate[]; tz: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {dates.map((d) => (
        <li key={d.id} className="rounded-row bg-hero-2 px-4.5 py-3">
          <Title date={d} tz={tz} />
          {hours(d, tz)}
        </li>
      ))}
    </ul>
  )
}

const REPLIES: { value: Vote; label: string; icon: typeof Check; on: string }[] = [
  { value: 2, label: 'Oui', icon: Check, on: 'bg-sun text-night' },
  { value: 1, label: 'Peut-être', icon: Minus, on: 'bg-lilac text-ink' },
  { value: 0, label: 'Non', icon: X, on: 'bg-ink text-bg' },
]

interface ChoicesProps {
  dates: ProposedDate[]
  tz: string
  value: Record<string, Vote>
  onChange: (value: Record<string, Vote>) => void
}

/** Oui, peut-être ou non, pour chaque date. */
export function DateChoices({ dates, tz, value, onChange }: ChoicesProps) {
  return (
    <div className="flex flex-col gap-2.5">
      {dates.map((d) => (
        // biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille
        <div key={d.id} role="group" aria-label={dayText(d.startsAt, tz)} className="rounded-row bg-soft p-2.5">
          <div className="px-2 pt-0.5 pb-2">
            <Title date={d} tz={tz} />
            <span className="text-sec">{hours(d, tz)}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {REPLIES.map(({ value: v, label, icon: Icon, on }) => (
              <button
                key={v}
                type="button"
                aria-pressed={value[d.id] === v}
                onClick={() => onChange({ ...value, [d.id]: v })}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-field text-body font-bold ${value[d.id] === v ? on : 'bg-bg text-ink'}`}
              >
                <Icon size={18} strokeWidth={2.6} /> {label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Les réponses reçues pour chaque date. L'hôte en retient une. */
export function DateResults({
  evening,
  dates,
  onPicked,
}: {
  evening: Evening
  dates: ProposedDate[]
  onPicked: () => void
}) {
  const pick = usePickDate(evening.slug)
  const toast = useToast()
  const [chosen, setChosen] = useState<string | null>(null)
  // Sans choix de l'hôte, la favorite est proposée.
  const selected = evening.isHost ? (dates.find((d) => d.id === chosen) ?? dates.find((d) => d.best)) : undefined
  return (
    <>
      <ul className="my-5 flex flex-col gap-2">
        {dates.map((d) => {
          const on = d.id === selected?.id
          const style = `block w-full rounded-row bg-hero-2 px-4.5 py-3 text-left text-white ring-sun ring-inset ${on ? 'ring-3' : ''}`
          const body = <Result evening={evening} date={d} />
          return (
            <li key={d.id}>
              {evening.isHost ? (
                <button type="button" aria-pressed={on} onClick={() => setChosen(d.id)} className={style}>
                  {body}
                </button>
              ) : (
                <div className={style}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {selected && (
        <Primary
          disabled={pick.isPending}
          onClick={() => pick.mutate(selected.id, { onSuccess: onPicked, onError: (e) => toast(e.message) })}
        >
          Retenir {dayText(selected.startsAt, evening.tz)}
        </Primary>
      )}
    </>
  )
}

function Result({ evening, date }: { evening: Evening; date: ProposedDate }) {
  const people = (ids: string[]) => evening.participants.filter((p) => ids.includes(p.id))
  const yes = people(date.votes?.yes ?? [])
  const maybe = people(date.votes?.maybe ?? [])
  const no = people(date.votes?.no ?? [])
  const summary = [
    `${yes.length} oui`,
    maybe.length > 0 && `${maybe.length} peut-être`,
    no.length > 0 && `sans ${list(no.map((p) => p.name))}`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <>
      <span className="flex items-start justify-between gap-2">
        <Title date={date} tz={evening.tz} />
        {date.best && (
          <span className="flex-none rounded-full bg-sun px-2.5 py-0.5 text-label font-bold text-night">
            La favorite
          </span>
        )}
      </span>
      <span className="block">{hours(date, evening.tz)}</span>
      {date.votes && (
        <>
          <span aria-hidden="true" className="mt-1.5 flex flex-wrap">
            {yes.map((p) => (
              <Pawn key={p.id} color={p.color} size={24} className="-mr-0.5" />
            ))}
            {maybe.map((p) => (
              <Pawn key={p.id} color={p.color} size={24} outline className="-mr-0.5" />
            ))}
          </span>
          <span className="block font-semibold">{summary}</span>
        </>
      )}
    </>
  )
}
