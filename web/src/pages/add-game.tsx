import { ArrowLeft, Check, PencilLine, ScanBarcode, Search } from 'lucide-react'
import { createContext, type FormEvent, type ReactNode, use, useDeferredValue, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  findBarcode,
  useBggSearch,
  useConfig,
  useCreateGame,
  useGameSearch,
  useImportGame,
  useLibrary,
  useOwnGame,
} from '@/lib/api'
import { KINDS, minutes, range, TAGS, WEIGHTS } from '@/lib/text'
import type { Game, GameInput, Kind, Tag, Weight } from '@/lib/types'
import { Box } from '@/ui/box'
import { Cover } from '@/ui/cover'
import { Account } from '@/ui/gate'
import { Field, Page, Primary, Round, Secondary, Segmented, useToast } from '@/ui/kit'
import { RulesField, toSteps } from '@/ui/rules-field'
import { canScan, Scanner } from '@/ui/scanner'
import { BggCredit } from './game'

/** Attend que la personne ait fini d'écrire avant d'interroger le serveur. */
function useSettled(value: string, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

/** Là où va le jeu : la collection d'un compte, ou la soirée d'un invité. */
export interface Shelf {
  /** La soirée, pour un invité. */
  slug?: string
  has: (gameId: string) => boolean
  words: {
    title: string
    add: string
    added: (name: string) => string
    already: string
    submit: string
    unknown: string
  }
}

const COLLECTION: Shelf['words'] = {
  title: 'Ajouter des jeux',
  add: 'Je l’ai',
  added: (name) => `${name} est dans ta collection`,
  already: 'Tu l’as',
  submit: 'Ajouter à ma collection',
  unknown: 'Personne n’a encore ajouté ce jeu. Remplis sa fiche une fois, le code-barres suffira ensuite aux autres.',
}

const ShelfContext = createContext<Shelf>({ has: () => false, words: COLLECTION })

export function AddGamePage() {
  return <Account>{() => <AddToCollection />}</Account>
}

function AddToCollection() {
  const navigate = useNavigate()
  const library = useLibrary()
  const has = (id: string) => library.data?.some((g) => g.id === id && g.mine) ?? false
  return <AddGames shelf={{ has, words: COLLECTION }} onBack={() => navigate('/jeux')} />
}

type Mode = 'search' | 'scan' | 'form'

/** Chercher, scanner ou décrire un jeu. Le contenu passé en plus entoure la recherche. */
export function AddGames({
  shelf,
  onBack,
  before,
  after,
}: {
  shelf: Shelf
  onBack: () => void
  before?: ReactNode
  after?: ReactNode
}) {
  const [mode, setMode] = useState<Mode>('search')
  const [draft, setDraft] = useState({ name: '', barcode: '' })
  const fill = (d: { name?: string; barcode?: string }) => {
    setDraft({ name: d.name ?? '', barcode: d.barcode ?? '' })
    setMode('form')
  }
  return (
    <ShelfContext value={shelf}>
      <Page
        title={mode === 'form' ? 'La fiche du jeu' : shelf.words.title}
        back={
          <Round label="Retour" onClick={() => (mode === 'search' ? onBack() : setMode('search'))}>
            <ArrowLeft size={22} />
          </Round>
        }
      >
        {mode === 'search' && (
          <>
            {before}
            <Find onScan={() => setMode('scan')} onCreate={(name) => fill({ name })} />
            {after}
          </>
        )}
        {mode === 'scan' && <Scan onCreate={(barcode) => fill({ barcode })} />}
        {mode === 'form' && <GameForm {...draft} onDone={() => setMode('search')} />}
      </Page>
    </ShelfContext>
  )
}

function Result({ game }: { game: Game }) {
  const { slug, has, words } = use(ShelfContext)
  const own = useOwnGame(slug)
  const toast = useToast()
  return (
    <li className="flex items-center gap-3.25 rounded-[22px] bg-soft p-2 pr-3">
      <Cover game={game} className="size-16 flex-none rounded-[14px]" />
      <span className="min-w-0 flex-1 leading-[1.25]">
        <strong className="block text-lg leading-[1.15]">{game.name}</strong>
        {range(game.minPlayers, game.maxPlayers)}, {minutes(game.duration)}
      </span>
      {has(game.id) ? (
        <span className="flex items-center gap-1 font-bold">
          <Check size={20} strokeWidth={2.6} /> {words.already}
        </span>
      ) : (
        <button
          type="button"
          disabled={own.isPending}
          onClick={() =>
            own.mutate(
              { id: game.id, own: true },
              { onSuccess: () => toast(words.added(game.name)), onError: (e) => toast(e.message) },
            )
          }
          className="token h-11 rounded-2xl bg-sun px-4 font-bold text-night"
        >
          {words.add}
        </button>
      )}
    </li>
  )
}

function Find({ onScan, onCreate }: { onScan: () => void; onCreate: (name: string) => void }) {
  const { slug, words } = use(ShelfContext)
  const [q, setQ] = useState('')
  const query = useSettled(q.trim(), 350)
  const bggQuery = useSettled(q.trim(), 900) // BoardGameGeek demande d'espacer les recherches
  const config = useConfig()
  const local = useGameSearch(useDeferredValue(query), slug)
  const bgg = useBggSearch(bggQuery, config.data?.bgg ?? false, slug)
  const add = useImportGame(slug)
  const toast = useToast()
  const known = new Set(local.data?.map((g) => g.bggId).filter(Boolean))
  const hits = bgg.data?.filter((h) => !known.has(h.bggId)).slice(0, 12) ?? []
  return (
    <>
      <label className="flex h-14 items-center gap-2.5 rounded-full bg-soft px-4.5 text-sec focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[#2f6bff]">
        <Search size={22} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Le nom du jeu"
          aria-label="Chercher un jeu par son nom"
          className="h-13 min-w-0 flex-1 appearance-none border-0 bg-transparent text-lg font-semibold text-ink outline-none"
        />
      </label>
      {q.trim().length < 2 ? (
        <div className="flex flex-col gap-2.5">
          <Secondary onClick={onScan}>
            <ScanBarcode size={21} /> Avec le code-barres
          </Secondary>
          <Secondary onClick={() => onCreate('')}>
            <PencilLine size={20} /> Remplir une fiche
          </Secondary>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-2.5">
            {local.data?.map((g) => (
              <Result key={g.id} game={g} />
            ))}
          </ul>
          {config.data?.bgg && (
            <section className="flex flex-col gap-2.5">
              {bgg.isFetching && <p className="text-sec">Recherche dans BoardGameGeek…</p>}
              {bgg.error && <p className="text-sec">{bgg.error.message}</p>}
              <ul className="flex flex-col gap-2">
                {hits.map((h) => (
                  <li key={h.bggId} className="flex items-center gap-3 rounded-[22px] bg-soft py-2 pr-3 pl-4.5">
                    <span className="min-w-0 flex-1">
                      <strong className="text-lg">{h.name}</strong>{' '}
                      {h.year > 0 && <span className="text-sec">{h.year}</span>}
                    </span>
                    <button
                      type="button"
                      disabled={add.isPending}
                      onClick={() =>
                        add.mutate(h.bggId, {
                          onSuccess: (g) => toast(words.added(g.name)),
                          onError: (e) => toast(e.message),
                        })
                      }
                      className="token h-11 rounded-2xl bg-sun px-4 font-bold text-night disabled:opacity-60"
                    >
                      {words.add}
                    </button>
                  </li>
                ))}
              </ul>
              {hits.length > 0 && <BggCredit />}
            </section>
          )}
          {local.isSuccess && !bgg.isFetching && (
            <div className="flex flex-col gap-2.5">
              {local.data.length + hits.length === 0 && (
                <p className="text-lg text-sec">On ne connaît pas encore ce jeu.</p>
              )}
              <Secondary onClick={() => onCreate(q.trim())}>
                <PencilLine size={20} /> Créer la fiche de « {q.trim()} »
              </Secondary>
            </div>
          )}
        </>
      )}
    </>
  )
}

function Scan({ onCreate }: { onCreate: (barcode: string) => void }) {
  const { slug, words } = use(ShelfContext)
  const [code, setCode] = useState('')
  const [found, setFound] = useState<Game[] | null>(null)
  const [error, setError] = useState('')
  const look = async (value: string) => {
    setCode(value)
    setError('')
    try {
      setFound(await findBarcode(value, slug))
    } catch (e) {
      setError(e instanceof Error ? e.message : '')
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    look(code)
  }
  if (found)
    return (
      <>
        {found.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {found.map((g) => (
              <Result key={g.id} game={g} />
            ))}
          </ul>
        ) : (
          <>
            <p className="text-lg">{words.unknown}</p>
            <Primary onClick={() => onCreate(code)}>Remplir la fiche</Primary>
          </>
        )}
        <Secondary onClick={() => setFound(null)}>Scanner une autre boîte</Secondary>
      </>
    )
  return (
    <>
      {canScan() ? (
        <Scanner onFound={look} />
      ) : (
        <p className="text-lg text-sec">
          Ce navigateur ne sait pas lire un code-barres. Tape ses chiffres, ils sont écrits juste en dessous.
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field
          label="Les chiffres du code-barres"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          pattern="\d{8,14}"
          maxLength={14}
          required
        />
        {error && <p role="alert">{error}</p>}
        <Primary type="submit">Chercher ce jeu</Primary>
      </form>
    </>
  )
}

/** La limite vérifiée par l'API. */
const MAX_TAGS = 4
const DURATIONS = [15, 30, 45, 60, 90, 120]
const PREVIEW = [
  ['#7b2d6b', '#ffffff', '#f6a6b8', '#3f1440'],
  ['#12325c', '#ffffff', '#2c6cab', '#ffffff'],
  ['#f47b20', '#17324d', '#17324d', '#fff3dc'],
] as const

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (n: number) => void
}) {
  const button =
    'flex size-11 items-center justify-center rounded-full bg-bg text-2xl leading-none font-bold text-ink disabled:opacity-40'
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la grille
    <div
      role="group"
      aria-label={label}
      className="flex flex-col gap-1.5 rounded-[20px] bg-soft px-3 py-2.5 text-center text-sm text-sec"
    >
      {label}
      <span className="flex items-center justify-between">
        <button
          type="button"
          aria-label={`${label}, un de moins`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className={button}
        >
          −
        </button>
        <output className="text-2xl font-extrabold text-ink">{value}</output>
        <button
          type="button"
          aria-label={`${label}, un de plus`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className={button}
        >
          +
        </button>
      </span>
    </div>
  )
}

/** Une fiche faite à la main. La boîte se dessine pendant qu'on écrit. */
function GameForm({ name: first, barcode, onDone }: { name: string; barcode: string; onDone: () => void }) {
  const [input, setInput] = useState<GameInput>({
    name: first,
    pitch: '',
    kind: 'ambiance',
    weight: 'facile',
    minPlayers: 2,
    maxPlayers: 6,
    bestPlayers: [],
    duration: 30,
    learn: 5,
    minAge: 8,
    steps: [],
    tags: [],
    barcode,
  })
  const [rules, setRules] = useState('')
  const { slug, words } = use(ShelfContext)
  const create = useCreateGame(slug)
  const toast = useToast()
  const set = (more: Partial<GameInput>) => setInput((i) => ({ ...i, ...more }))
  const toggle = (tag: Tag) =>
    set({ tags: input.tags.includes(tag) ? input.tags.filter((t) => t !== tag) : [...input.tags, tag] })
  const [bg, fg, spine, spineFg] = PREVIEW[input.name.length % PREVIEW.length] ?? PREVIEW[0]
  const preview = {
    ...input,
    id: 'x',
    contents: [],
    imageUrl: '',
    bg,
    fg,
    spine,
    spineFg,
    name: input.name || 'Ton jeu',
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate(
      { ...input, steps: toSteps(rules) },
      {
        onSuccess: (g) => {
          toast(words.added(g.name))
          onDone()
        },
      },
    )
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex h-50 items-center justify-center" style={{ perspective: 900 }}>
        <Box game={preview} size={150} transform="rotateX(-10deg) rotateY(-32deg)" />
      </div>
      <Field
        label="Nom du jeu"
        value={input.name}
        onChange={(e) => set({ name: e.target.value })}
        maxLength={80}
        required
      />
      <Field
        label="En une phrase (facultatif)"
        value={input.pitch}
        onChange={(e) => set({ pitch: e.target.value })}
        maxLength={200}
      />
      <div className="grid grid-cols-2 gap-2">
        <Stepper
          label="Joueurs au moins"
          value={input.minPlayers}
          min={1}
          max={20}
          onChange={(n) => set({ minPlayers: n, maxPlayers: Math.max(n, input.maxPlayers) })}
        />
        <Stepper
          label="Joueurs au plus"
          value={input.maxPlayers}
          min={1}
          max={30}
          onChange={(n) => set({ maxPlayers: n, minPlayers: Math.min(n, input.minPlayers) })}
        />
      </div>
      <span className="-mb-2 text-xl font-bold">Une partie dure</span>
      <Segmented
        label="Durée"
        options={DURATIONS.map((d) => ({ id: d, label: d < 60 ? `${d} min` : minutes(d).replace(' ', '\u00a0') }))}
        value={input.duration}
        onChange={(duration) => set({ duration })}
        className="grid-flow-row! grid-cols-3"
      />
      <span className="-mb-2 text-xl font-bold">C’est plutôt</span>
      <Segmented<Kind> label="Genre" options={KINDS} value={input.kind} onChange={(kind) => set({ kind })} />
      <Segmented<Weight>
        label="Difficulté"
        options={WEIGHTS}
        value={input.weight}
        onChange={(weight) => set({ weight })}
      />
      <span className="-mb-2 text-xl font-bold">Ce qu’on y fait ({MAX_TAGS} au plus)</span>
      {/* biome-ignore lint/a11y/useSemanticElements: un fieldset casserait la mise en page */}
      <div role="group" aria-label="Ce qu’on y fait" className="flex flex-wrap gap-2">
        {TAGS.map((t) => {
          const on = input.tags.includes(t.id)
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              disabled={!on && input.tags.length >= MAX_TAGS}
              onClick={() => toggle(t.id)}
              className={`h-11 rounded-full px-4 font-bold disabled:opacity-40 ${on ? 'bg-primary text-primary-ink' : 'bg-soft text-ink'}`}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stepper label="Âge minimum" value={input.minAge} min={0} max={18} onChange={(minAge) => set({ minAge })} />
        <Stepper
          label="Minutes d’explication"
          value={input.learn}
          min={0}
          max={60}
          onChange={(learn) => set({ learn })}
        />
      </div>
      <RulesField value={rules} onChange={setRules} />
      {create.error && (
        <p role="alert" className="font-semibold">
          {create.error.message}
        </p>
      )}
      <Primary type="submit" disabled={create.isPending}>
        {words.submit}
      </Primary>
    </form>
  )
}
