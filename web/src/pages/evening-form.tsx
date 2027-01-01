import { ArrowLeft, CalendarPlus, Minus, Plus, Trash2, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import {
  useAddPerson,
  useCreateEvening,
  useDeleteEvening,
  useGroups,
  useLibrary,
  useRemovePerson,
  useUpdateEvening,
} from '@/lib/api'
import { deviceTz, inputs, nextFriday, span } from '@/lib/dates'
import { KINDS, minutes } from '@/lib/text'
import type { DateSpan, Evening, EveningInput, Group, Kind } from '@/lib/types'
import { Cover } from '@/ui/cover'
import { Account } from '@/ui/gate'
import { Field, Page, Primary, Round, RoundLink, Secondary, Segmented, Sheet, useToast } from '@/ui/kit'
import { PAWN_COLORS, Pawn } from '@/ui/pawn'
import { useCurrentEvening } from './evening'

interface Slot {
  /** Repère stable pour l'affichage. */
  key: number
  date: string
  from: string
  to: string
}

interface Form {
  title: string
  place: string
  address: string
  /** Une date fixée, ou plusieurs soumises au vote. */
  slots: Slot[]
  players: number
  max: number
  kinds: Kind[]
  groupId: string | null
}

const TIMES = [30, 45, 60, 120]
const MAX_DATES = 8

function toInput(f: Form, tz: string): EveningInput | null {
  const spans = f.slots.map((s) => span(s.date, s.from, s.to)).filter((s): s is DateSpan => s !== null)
  const [first] = spans
  if (!first || spans.length < f.slots.length) return null
  return {
    title: f.title,
    place: f.place,
    address: f.address,
    ...(spans.length > 1 ? { dates: spans } : first),
    tz,
    expectedPlayers: f.players,
    maxGameMin: f.max,
    kinds: f.kinds,
  }
}

/** Le lendemain, aux mêmes heures : il ne reste souvent que le jour à changer. */
function nextSlot(slots: Slot[]): Slot {
  const last = [...slots].sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  const d = new Date(`${last?.date}T12:00`)
  d.setDate(d.getDate() + 1)
  return {
    key: Math.max(...slots.map((s) => s.key)) + 1,
    date: Number.isNaN(d.getTime()) ? '' : inputs(d).date,
    from: last?.from ?? '20:00',
    to: last?.to ?? '23:30',
  }
}

function Slots({ slots, onChange }: { slots: Slot[]; onChange: (slots: Slot[]) => void }) {
  const several = slots.length > 1
  const change = (key: number, more: Partial<Slot>) =>
    onChange(slots.map((s) => (s.key === key ? { ...s, ...more } : s)))
  return (
    <>
      {slots.map((s, i) => (
        // biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille
        <div
          key={s.key}
          role="group"
          aria-label={several ? `Date ${i + 1}` : 'Date et heures'}
          className="grid grid-cols-2 gap-2"
        >
          <div className="col-span-2 flex items-center gap-2">
            <Field
              label={several ? `Date ${i + 1}` : 'Date'}
              type="date"
              value={s.date}
              onChange={(e) => change(s.key, { date: e.target.value })}
              required
              className="flex-1"
            />
            {several && (
              <Round label={`Retirer la date ${i + 1}`} onClick={() => onChange(slots.filter((x) => x !== s))}>
                <X size={20} />
              </Round>
            )}
          </div>
          <Field
            label="Début"
            type="time"
            value={s.from}
            onChange={(e) => change(s.key, { from: e.target.value })}
            required
          />
          <Field
            label="Fin"
            type="time"
            value={s.to}
            onChange={(e) => change(s.key, { to: e.target.value })}
            required
          />
        </div>
      ))}
      {slots.length < MAX_DATES && (
        <Secondary onClick={() => onChange([...slots, nextSlot(slots)])}>
          <CalendarPlus size={20} /> Proposer une autre date
        </Secondary>
      )}
      {several && <p className="-mt-1 text-sec">Les invités votent, puis tu choisis la date.</p>}
    </>
  )
}

function Fields({ form, set, groups }: { form: Form; set: (more: Partial<Form>) => void; groups?: Group[] }) {
  const pawns = Math.max(8, form.players)
  const times = TIMES.includes(form.max) ? TIMES : [...TIMES, form.max].sort((a, b) => a - b)
  return (
    <>
      <Slots slots={form.slots} onChange={(slots) => set({ slots })} />
      <Field
        label="Chez qui, ou dans quel lieu"
        placeholder="Chez toi"
        value={form.place}
        onChange={(e) => set({ place: e.target.value })}
        maxLength={60}
      />
      <Field
        label="Adresse (visible seulement par ceux qui viennent)"
        placeholder="Facultatif"
        value={form.address}
        onChange={(e) => set({ address: e.target.value })}
        maxLength={200}
        autoComplete="street-address"
      />
      <div className="mt-1 -mb-1 flex items-center justify-between">
        <span className="text-xl font-bold">Vous serez {form.players}</span>
        <span className="flex gap-1.5">
          <Round
            label="Un joueur de moins"
            disabled={form.players <= 2}
            onClick={() => set({ players: form.players - 1 })}
            className="disabled:opacity-40"
          >
            <Minus size={20} strokeWidth={2.6} />
          </Round>
          <Round
            label="Un joueur de plus"
            disabled={form.players >= 20}
            onClick={() => set({ players: form.players + 1 })}
            className="disabled:opacity-40"
          >
            <Plus size={20} strokeWidth={2.6} />
          </Round>
        </span>
      </div>
      <div className="-mx-1 grid grid-cols-8">
        {Array.from({ length: pawns }, (_, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => set({ players: Math.max(2, i + 1) })}
            className="flex h-13 items-center justify-center"
          >
            <Pawn
              color={
                i < form.players
                  ? PAWN_COLORS[i % 8] === '#F5F1FF'
                    ? '#C9BBFF'
                    : (PAWN_COLORS[i % 8] ?? '')
                  : 'var(--seat-3)'
              }
              size={40}
            />
          </button>
        ))}
      </div>
      <span className="-mb-2 text-xl font-bold">Une partie dure au plus</span>
      <Segmented
        label="Durée maximale d’une partie"
        options={times.map((t) => ({ id: t, label: minutes(t) }))}
        value={form.max}
        onChange={(max) => set({ max })}
      />
      <span className="-mb-2 text-xl font-bold">Plutôt quel genre ?</span>
      {/* biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille */}
      <div role="group" aria-label="Genres" className="flex gap-2">
        {KINDS.map((k) => {
          const on = form.kinds.includes(k.id)
          return (
            <button
              key={k.id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ kinds: on ? form.kinds.filter((x) => x !== k.id) : [...form.kinds, k.id] })}
              className={`token h-12.5 flex-1 px-1 text-base font-bold ${on ? 'rounded-[14px] bg-sun text-night' : 'rounded-[25px] bg-soft text-ink'}`}
            >
              {k.label}
            </button>
          )
        })}
      </div>
      {groups && groups.length > 0 && (
        <>
          <span className="-mb-2 text-xl font-bold">Qui est invité ?</span>
          <div className="flex flex-col gap-2">
            {[
              ...groups.map((g) => ({
                id: g.id as string | null,
                name: g.name,
                note: `${g.members.length} personnes`,
              })),
              { id: null, name: 'Seulement avec le lien', note: '' },
            ].map((g) => {
              const on = form.groupId === g.id
              return (
                <button
                  key={g.id ?? 'lien'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ groupId: g.id })}
                  className={`flex min-h-13 items-center justify-between gap-3 rounded-[20px] px-4.5 text-left text-[17px] font-bold ${on ? 'bg-primary text-primary-ink' : 'bg-soft text-ink'}`}
                >
                  {g.name}
                  <span className="text-[15px] font-medium">{g.note}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

export function NewEveningPage() {
  return <Account>{() => <NewEvening />}</Account>
}

function NewEvening() {
  const navigate = useNavigate()
  const groups = useGroups()
  const library = useLibrary()
  const create = useCreateEvening()
  const [error, setError] = useState('')
  const [form, setForm] = useState<Form>(() => {
    const start = inputs(nextFriday())
    return {
      title: '',
      place: '',
      address: '',
      slots: [{ key: 0, date: start.date, from: start.time, to: '23:30' }],
      players: 6,
      max: 60,
      kinds: [],
      groupId: null,
    }
  })
  const set = (more: Partial<Form>) => setForm((f) => ({ ...f, ...more }))

  const group = groups.data?.find((g) => g.id === form.groupId)
  const members = new Set(group?.members.map((m) => m.userId))
  const shelf = (library.data ?? []).filter((g) => g.mine || g.owners.some((o) => members.has(o.userId)))
  const fits = new Set(
    shelf
      .filter((g) => g.minPlayers <= form.players && g.maxPlayers >= form.players && g.duration <= form.max)
      .map((g) => g.id),
  )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = toInput(form, deviceTz())
    if (!input) return setError('Vérifie la date et les heures.')
    create.mutate(
      { ...input, groupId: form.groupId },
      { onSuccess: (evening) => navigate(`/s/${evening.slug}`, { replace: true, state: { invite: true } }) },
    )
  }
  return (
    <form onSubmit={submit}>
      <Page
        title="Nouvelle soirée"
        back={
          <Round label="Annuler" onClick={() => navigate(-1)}>
            <X size={22} />
          </Round>
        }
      >
        <Fields form={form} set={set} groups={groups.data} />
        {(error || create.error) && (
          <p role="alert" className="font-semibold">
            {error || create.error?.message}
          </p>
        )}
        <div className="-mx-5 mt-2 -mb-32 flex flex-col gap-3.25 rounded-t-[36px] bg-hero px-5 pt-4.5 pb-[max(1.4rem,env(safe-area-inset-bottom))] text-white sm:mx-0 sm:mb-0 sm:rounded-[36px]">
          <p aria-live="polite" className="text-[21px] font-bold">
            {shelf.length === 0
              ? 'Les invités ajouteront leurs jeux'
              : fits.size === 0
                ? 'Aucun jeu ne convient, élargis un critère'
                : `${fits.size} ${fits.size > 1 ? 'jeux conviennent' : 'jeu convient'} sur ${shelf.length}`}
          </p>
          {shelf.length > 0 && (
            <div className="grid grid-cols-6 gap-2">
              {shelf.slice(0, 12).map((g) => (
                <div
                  key={g.id}
                  className="transition duration-300 ease-out"
                  style={fits.has(g.id) ? undefined : { opacity: 0.2, transform: 'scale(0.8)' }}
                >
                  <Cover game={g} alt={g.name} className="w-full rounded-md" />
                </div>
              ))}
            </div>
          )}
          <Primary type="submit" disabled={create.isPending}>
            Créer et inviter
          </Primary>
        </div>
      </Page>
    </form>
  )
}

export function EditEveningPage() {
  const evening = useCurrentEvening()
  if (!evening.isHost) return <Navigate to={`/s/${evening.slug}`} replace />
  return <EditEvening evening={evening} />
}

function EditEvening({ evening }: { evening: Evening }) {
  const navigate = useNavigate()
  const toast = useToast()
  const update = useUpdateEvening(evening.slug)
  const remove = useDeleteEvening(evening.slug)
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<Form>(() => {
    const slots = (evening.dates ?? [evening]).map((d, key) => {
      const start = inputs(new Date(d.startsAt))
      return { key, date: start.date, from: start.time, to: inputs(new Date(d.endsAt)).time }
    })
    return {
      title: evening.title,
      place: evening.place,
      address: evening.address,
      slots,
      players: evening.expectedPlayers,
      max: evening.maxGameMin,
      kinds: evening.kinds,
      groupId: null,
    }
  })
  const back = `/s/${evening.slug}`
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = toInput(form, deviceTz())
    if (!input) return setError('Vérifie la date et les heures.')
    update.mutate(input, {
      onSuccess: () => {
        toast('La soirée est à jour')
        navigate(back)
      },
    })
  }
  return (
    <>
      <Page
        title="Modifier la soirée"
        back={
          <RoundLink to={back} label="Retour à la soirée">
            <ArrowLeft size={22} />
          </RoundLink>
        }
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field
            label="Titre (facultatif)"
            placeholder="Soirée jeux"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            maxLength={80}
          />
          <Fields form={form} set={(more) => setForm((f) => ({ ...f, ...more }))} />
          {(error || update.error) && (
            <p role="alert" className="font-semibold">
              {error || update.error?.message}
            </p>
          )}
          <Primary type="submit" disabled={update.isPending}>
            Enregistrer
          </Primary>
        </form>
        <People evening={evening} />
        <section className="mt-4 flex flex-col gap-2.5">
          {evening.cancelled ? (
            <Secondary
              disabled={update.isPending}
              onClick={() => update.mutate({ cancelled: false }, { onSuccess: () => navigate(back) })}
            >
              Finalement, elle a lieu
            </Secondary>
          ) : (
            <Secondary onClick={() => setConfirm('cancel')}>Annuler la soirée</Secondary>
          )}
          <Secondary onClick={() => setConfirm('delete')}>
            <Trash2 size={20} /> Supprimer la soirée
          </Secondary>
        </section>
      </Page>
      {confirm && (
        <Sheet
          title={confirm === 'cancel' ? 'Annuler la soirée ?' : 'Supprimer la soirée ?'}
          onClose={() => setConfirm(null)}
        >
          <p className="mb-4 text-lg">
            {confirm === 'cancel'
              ? 'Le lien dira que la soirée est annulée. Pense à prévenir le groupe.'
              : 'Le lien ne marchera plus. Les réponses et les votes seront effacés, sans retour possible.'}
          </p>
          <div className="flex flex-col gap-2.5">
            <Primary
              disabled={update.isPending || remove.isPending}
              onClick={() =>
                confirm === 'cancel'
                  ? update.mutate({ cancelled: true }, { onSuccess: () => navigate(back) })
                  : remove.mutate(undefined, { onSuccess: () => navigate('/', { replace: true }) })
              }
            >
              {confirm === 'cancel' ? 'Annuler la soirée' : 'Supprimer la soirée'}
            </Primary>
            <Secondary onClick={() => setConfirm(null)}>La garder</Secondary>
          </div>
        </Sheet>
      )}
    </>
  )
}

/** Ajouter quelqu'un sans téléphone, ou retirer un doublon. */
function People({ evening }: { evening: Evening }) {
  const add = useAddPerson(evening.slug)
  const remove = useRemovePerson(evening.slug)
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    add.mutate({ name }, { onSuccess: () => setName('') })
  }
  return (
    <section className="mt-4 flex flex-col gap-2">
      <h2 className="text-2xl font-extrabold">Les invités</h2>
      <ul className="flex flex-col">
        {evening.participants.map((p) => (
          <li key={p.id} className="flex min-h-13 items-center gap-3">
            <Pawn color={p.color} size={28} outline={p.answer === 'pending'} />
            <span className="flex-1 text-lg font-bold">{p.name}</span>
            {!p.host && (
              <Round
                label={`Retirer ${p.name}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(p.id)}
                className="size-11!"
              >
                <X size={19} />
              </Round>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2">
        <Field
          label="Ajouter quelqu’un sans le lien"
          placeholder="Son prénom"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          required
          className="flex-1"
        />
        <button
          type="submit"
          aria-label="Ajouter"
          disabled={add.isPending}
          className="token flex w-16 items-center justify-center rounded-[20px] bg-sun text-night"
        >
          <Plus size={24} strokeWidth={2.6} />
        </button>
      </form>
      {(add.error || remove.error) && <p role="alert">{add.error?.message ?? remove.error?.message}</p>}
    </section>
  )
}
