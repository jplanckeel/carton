import { X } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router'
import { useOwnGame } from '@/lib/api'
import { NAME } from '@/lib/site'
import { minutes, range } from '@/lib/text'
import type { Evening, Game } from '@/lib/types'
import { Cover } from '@/ui/cover'
import { PrimaryLink, useToast } from '@/ui/kit'
import { AddGames, type Shelf } from './add-game'
import { Guests, gameOf, useCurrentEvening } from './evening'

const WORDS: Shelf['words'] = {
  title: 'J’apporte aussi',
  add: 'J’apporte',
  added: (name) => `${name} est proposé`,
  already: 'Proposé',
  submit: 'Proposer ce jeu',
  unknown: 'On ne connaît pas encore ce jeu. Remplis sa fiche pour le proposer.',
}

/** Un invité sans compte propose ses jeux, pour cette soirée seulement. */
export function BringPage() {
  const evening = useCurrentEvening()
  return (
    <Guests evening={evening}>
      {evening.me?.account ? <Navigate to="/jeux/ajouter" replace /> : <Bring evening={evening} />}
    </Guests>
  )
}

function Bring({ evening }: { evening: Evening }) {
  const navigate = useNavigate()
  const base = `/s/${evening.slug}`
  const brings = evening.me?.brings ?? []
  const games = brings.map((id) => gameOf(evening, id)).filter((g): g is Game => Boolean(g))
  return (
    <AddGames
      shelf={{ slug: evening.slug, has: (id) => brings.includes(id), words: WORDS }}
      onBack={() => navigate(base)}
      before={
        games.length > 0 ? (
          <ul aria-label="Les jeux que tu proposes" className="flex flex-col gap-2.5">
            {games.map((g) => (
              <Brought key={g.id} game={g} evening={evening} />
            ))}
          </ul>
        ) : (
          <p className="text-lg text-sec">
            Propose tes jeux, tout le monde pourra voter. {NAME} te dira lesquels prendre.
          </p>
        )
      }
      after={games.length > 0 && <PrimaryLink to={base}>Voir la soirée</PrimaryLink>}
    />
  )
}

function Brought({ game, evening }: { game: Game; evening: Evening }) {
  const own = useOwnGame(evening.slug)
  const toast = useToast()
  return (
    <li className="flex items-center gap-3.25 rounded-[22px] bg-soft p-2 pr-3">
      <Cover game={game} className="size-16 flex-none rounded-[14px]" />
      <span className="min-w-0 flex-1 leading-[1.25]">
        <strong className="block text-lg leading-[1.15]">{game.name}</strong>
        {evening.candidates.includes(game.id)
          ? `${range(game.minPlayers, game.maxPlayers)}, ${minutes(game.duration)}`
          : 'Pas au vote : trop long, ou pas fait pour ce nombre de joueurs'}
      </span>
      <button
        type="button"
        aria-label={`Ne plus proposer ${game.name}`}
        disabled={own.isPending}
        onClick={() =>
          own.mutate(
            { id: game.id, own: false },
            { onSuccess: () => toast(`${game.name} n’est plus proposé`), onError: (e) => toast(e.message) },
          )
        }
        className="flex size-11 flex-none items-center justify-center rounded-full bg-bg text-ink"
      >
        <X size={20} />
      </button>
    </li>
  )
}
