import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useMe } from '@/lib/api'
import type { User } from '@/lib/types'
import { Loading, Problem } from './kit'

/** Réserve un écran aux comptes. Après la connexion, on revient ici. */
export function Account({ children }: { children: (user: User) => ReactNode }) {
  const me = useMe()
  const here = useLocation()
  if (me.isPending) return <Loading />
  if (me.isError) return <Problem message={me.error.message} />
  const back = `?suite=${encodeURIComponent(here.pathname + here.search)}`
  if (!me.data) return <Navigate to={`/connexion${back}`} replace />
  if (!me.data.name) return <Navigate to={`/bienvenue${back}`} replace />
  return children(me.data)
}

/** Ne suit que des chemins internes : « suite » vient de l'adresse. */
export function nextPath(search: URLSearchParams): string {
  const next = search.get('suite') ?? '/'
  return /^\/(?![/\\])/.test(next) ? next : '/'
}
