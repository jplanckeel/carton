import { Dices, Plus, Search, SlidersHorizontal, Timer, Users, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLibrary } from '@/lib/api'
import { filterLabel, readFilters, search, toggleFilter, writeQuery } from '@/lib/search'
import { list, minutes, plural } from '@/lib/text'
import type { OwnedGame, User } from '@/lib/types'
import { Box } from '@/ui/box'
import { Cover } from '@/ui/cover'
import { FilterSheet } from '@/ui/filters'
import { Account } from '@/ui/gate'
import { Loading, PrimaryLink, Problem, SecondaryLink } from '@/ui/kit'
import { Nav } from '@/ui/nav'

const IDEAS = ['rigolo à 6', 'court et facile', 'en équipe', 'à deux', 'chez moi']

export function LibraryPage() {
  return <Account>{(user) => <Library user={user} />}</Account>
}

function Library({ user }: { user: User }) {
  const library = useLibrary()
  const navigate = useNavigate()
  // La recherche et les filtres vivent dans l'adresse : on les retrouve en revenant d'une fiche.
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const show = (next: URLSearchParams) => setParams(next, { replace: true })
  const set = (value: string) => show(writeQuery(params, value))
  const [filtering, setFiltering] = useState(false)

  if (library.isPending) return <Loading />
  if (library.isError) return <Problem message={library.error.message} />
  const all = library.data
  const criteria = readFilters(params)
  const { filters } = criteria
  const found = search(all, criteria)
  const plain = !q.trim() && filters.length === 0
  const latest = plain ? all[0] : undefined
  const from = latest?.owners[0]

  return (
    <>
      <main className="mx-auto max-w-5xl pt-[max(1.5rem,env(safe-area-inset-top))] pb-32">
        <div className="flex items-center justify-between px-5">
          <h1 className="text-[42px] leading-none font-extrabold tracking-[-0.03em]">Nos jeux</h1>
          <Link
            to="/jeux/ajouter"
            className="flex h-12 items-center gap-2 rounded-full bg-primary px-4.5 font-bold text-primary-ink no-underline"
          >
            <Plus size={20} strokeWidth={2.4} /> Ajouter
          </Link>
        </div>
        {all.length === 0 ? (
          <Empty />
        ) : (
          <>
            <label className="mx-5 mt-4 flex h-14 items-center gap-2.5 rounded-full bg-soft pr-2 pl-4.5 text-sec focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[#2f6bff]">
              <Search size={22} />
              <input
                type="search"
                enterKeyHint="search"
                value={q}
                onChange={(e) => set(e.target.value)}
                placeholder="Rigolo, à 6, en 30 min"
                aria-label="Décris le jeu que tu cherches"
                className="h-13 min-w-0 flex-1 appearance-none border-0 bg-transparent text-lg font-semibold text-ink outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => set('')}
                  aria-label="Effacer"
                  className="flex size-11 items-center justify-center rounded-full text-ink"
                >
                  <X size={20} />
                </button>
              )}
            </label>
            <div className="mt-2.5 flex items-center gap-2 pl-5">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setFiltering(true)}
                className="flex h-11 flex-none items-center gap-2 rounded-full bg-soft px-4 font-bold text-ink"
              >
                <SlidersHorizontal size={18} strokeWidth={2.4} /> Filtrer
              </button>
              <div className="no-scrollbar flex min-w-0 gap-2 overflow-x-auto py-1 pr-5 pl-1">
                {filters.length > 0
                  ? filters.map((f) => {
                      const label = filterLabel(f, all)
                      return (
                        <button
                          key={`${f.key}-${f.value}`}
                          type="button"
                          aria-label={`Retirer le critère ${label}`}
                          onClick={() => show(toggleFilter(params, f))}
                          className="flex h-11 flex-none items-center gap-1.5 rounded-[14px] bg-primary px-4 font-semibold text-primary-ink"
                        >
                          {label} <X size={16} strokeWidth={2.6} />
                        </button>
                      )
                    })
                  : IDEAS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => set(s)}
                        className="h-11 flex-none rounded-full bg-soft px-4 font-semibold text-ink first-letter:uppercase"
                      >
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </button>
                    ))}
              </div>
            </div>
            {latest && all.length > 3 && (
              <Link
                to={`/jeux/${latest.id}`}
                className="mx-5 mt-3.5 flex h-44 items-center overflow-hidden rounded-[30px] pl-4.5 no-underline"
                style={{ background: latest.bg, color: latest.fg }}
              >
                <span className="min-w-0 flex-1">
                  <span className="mb-1.75 block text-[clamp(21px,6.4vw,27px)] leading-[0.98] font-extrabold break-words">
                    {latest.name}
                  </span>
                  {from?.userId === user.id ? 'Le dernier que tu as ajouté' : `Le dernier arrivé, chez ${from?.name}`}
                </span>
                <span className="relative block size-44 flex-none pt-6.5 pl-5.5" style={{ perspective: 800 }}>
                  <Box game={latest} size={128} transform="rotateX(-12deg) rotateY(-32deg)" />
                </span>
              </Link>
            )}
            <div className="flex min-h-19 items-center justify-between px-5 pt-3.5 pb-2.5">
              <span aria-live="polite" className="text-lg font-bold">
                {found.length === 0
                  ? 'Aucun jeu ne correspond'
                  : plain
                    ? plural(all.length, 'jeu', 'jeux')
                    : plural(found.length, 'jeu trouvé', 'jeux trouvés')}
              </span>
              {found.length > 1 && (
                <button
                  type="button"
                  onClick={() => navigate(`/jeux/${found[Math.floor(Math.random() * found.length)]?.id}`)}
                  className="token flex h-11.5 items-center gap-2 rounded-2xl bg-sun px-4 font-bold text-night"
                >
                  <Dices size={20} /> Pioche pour moi
                </button>
              )}
            </div>
            {found.length === 0 && (
              <p className="px-5 text-[17px] text-sec">Retire un critère, ou essaie avec moins de joueurs.</p>
            )}
            <ul className="grid grid-cols-2 gap-x-3.5 gap-y-5 px-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {found.map((g) => (
                <GameCard key={g.id} game={g} />
              ))}
            </ul>
          </>
        )}
      </main>
      <Nav />
      {filtering && (
        <FilterSheet
          games={all}
          me={user.id}
          criteria={criteria}
          found={found.length}
          onToggle={(f) => show(toggleFilter(params, f))}
          onClear={() => show(new URLSearchParams())}
          onClose={() => setFiltering(false)}
        />
      )}
    </>
  )
}

function GameCard({ game: g }: { game: OwnedGame }) {
  return (
    <li>
      <Link to={`/jeux/${g.id}`} className="flex flex-col gap-1 text-[15px] leading-[1.3] text-ink no-underline">
        <Cover game={g} className="mb-1.5 w-full rounded-[14px]" />
        <span className="text-lg leading-[1.15] font-bold">{g.name}</span>
        <span className="flex items-center gap-1.25 text-sec">
          <Users size={16} aria-label="Joueurs :" />{' '}
          {g.minPlayers === g.maxPlayers ? g.minPlayers : `${g.minPlayers} à ${g.maxPlayers}`}
          <Timer size={16} aria-label="Durée :" className="ml-1.5" /> {minutes(g.duration)}
        </span>
        <span className="truncate text-sec">Chez {list(g.owners.map((o) => o.name))}</span>
      </Link>
    </li>
  )
}

function Empty() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-8">
      <p className="text-2xl leading-tight font-extrabold">Ton étagère est vide ici</p>
      <p className="text-lg text-sec">Ajoute tes jeux une fois. Ils seront proposés à toutes les soirées où tu vas.</p>
      <PrimaryLink to="/jeux/ajouter">Ajouter mon premier jeu</PrimaryLink>
      <SecondaryLink to="/profil">Partager avec des amis</SecondaryLink>
    </div>
  )
}
