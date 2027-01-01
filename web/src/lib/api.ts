import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  Alternative,
  Answer,
  BggHit,
  Evening,
  EveningInput,
  Game,
  GameInput,
  Group,
  Kind,
  OwnedGame,
  User,
  Vote,
} from './types'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: ApiError
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'reseau', 'Pas de réseau. Vérifie ta connexion et réessaie.')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok)
    throw new ApiError(res.status, data?.code ?? 'interne', data?.message ?? 'Un problème est survenu. Réessaie.')
  return data as T
}

const get = <T>(path: string) => call<T>('GET', path)

// ---- Lecture

export const useConfig = () =>
  useQuery({
    queryKey: ['config'],
    queryFn: () => get<{ bgg: boolean; colors: string[] }>('/config'),
    staleTime: Infinity,
  })

export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () => get<{ user: User | null }>('/me').then((r) => r.user),
    staleTime: 60_000,
  })

export const useLibrary = (enabled = true) =>
  useQuery({ queryKey: ['library'], queryFn: () => get<OwnedGame[]>('/library'), enabled })

export const useGroups = (enabled = true) =>
  useQuery({ queryKey: ['groups'], queryFn: () => get<Group[]>('/groups'), enabled })

export const useGroup = (slug: string) =>
  useQuery({
    queryKey: ['group', slug],
    queryFn: () => get<{ group: Group; member: boolean; count: number }>(`/groups/${slug}`),
  })

export const useEvenings = () =>
  useQuery({ queryKey: ['evenings'], queryFn: () => get<Evening[]>('/events'), refetchInterval: 30_000 })

/** Une soirée se rafraîchit toute seule : les réponses des autres arrivent en direct. */
export const useEvening = (slug: string) =>
  useQuery({ queryKey: ['evening', slug], queryFn: () => get<Evening>(`/events/${slug}`), refetchInterval: 15_000 })

export const useAlternatives = (slug: string, replace: string | null) =>
  useQuery({
    queryKey: ['alternatives', slug, replace],
    queryFn: () =>
      get<{ alternatives: Alternative[]; games: Game[] }>(`/events/${slug}/alternatives?replace=${replace}`),
    enabled: replace !== null,
    staleTime: 0,
  })

/**
 * Où ranger un jeu : dans la collection du compte ou, pour un invité, dans la
 * soirée. L'API offre les mêmes chemins des deux côtés.
 */
const shelf = (slug?: string) => (slug ? `/events/${slug}` : '')

export const useGameSearch = (q: string, slug?: string) =>
  useQuery({
    queryKey: ['games', q, slug],
    queryFn: () => get<Game[]>(`${shelf(slug)}/games?${new URLSearchParams({ q })}`),
    enabled: q.length > 1,
  })

export const useBggSearch = (q: string, enabled: boolean, slug?: string) =>
  useQuery({
    queryKey: ['bgg', q],
    queryFn: () => get<BggHit[]>(`${shelf(slug)}/bgg/search?${new URLSearchParams({ q })}`),
    enabled: enabled && q.length > 2,
    staleTime: Infinity,
    retry: false,
  })

export const findBarcode = (code: string, slug?: string) =>
  get<Game[]>(`${shelf(slug)}/games?${new URLSearchParams({ barcode: code })}`)

// ---- Écriture

/** Une action, puis ce qu'il faut rafraîchir. */
function useAction<In, Out>(run: (input: In) => Promise<Out>, refresh: string[][]) {
  const client = useQueryClient()
  return useMutation<Out, ApiError, In>({
    mutationFn: run,
    onSuccess: () => {
      for (const queryKey of refresh) client.invalidateQueries({ queryKey })
    },
  })
}

export const useSendCode = () =>
  useMutation<{ devCode?: string }, ApiError, string>({ mutationFn: (email) => call('POST', '/auth/code', { email }) })

export function useVerifyCode() {
  const client = useQueryClient()
  return useMutation<User, ApiError, { email: string; code: string }>({
    mutationFn: (input) => call('POST', '/auth/verify', input),
    onSuccess: (user) => {
      client.clear()
      client.setQueryData(['me'], user)
    },
  })
}

export function useLeave(path: '/auth/logout' | '/me') {
  const client = useQueryClient()
  return useMutation<void, ApiError, void>({
    mutationFn: () => call(path === '/me' ? 'DELETE' : 'POST', path),
    onSuccess: () => {
      client.clear()
      client.setQueryData(['me'], null)
    },
  })
}

export function useUpdateMe() {
  const client = useQueryClient()
  return useMutation<User, ApiError, { name: string; color: string }>({
    mutationFn: (input) => call('PATCH', '/me', input),
    onSuccess: (user) => client.setQueryData(['me'], user),
  })
}

/** Ce qui change quand une boîte entre ou sort. */
const SHELVES = [['library'], ['evening'], ['evenings']]

export const useCreateGame = (slug?: string) =>
  useAction((input: GameInput) => call<Game>('POST', `${shelf(slug)}/games`, input), SHELVES)

export const useImportGame = (slug?: string) =>
  useAction((bggId: number) => call<Game>('POST', `${shelf(slug)}/bgg/import`, { bggId }), SHELVES)

export const useOwnGame = (slug?: string) =>
  useAction(
    ({ id, own }: { id: string; own: boolean }) =>
      call<void>(own ? 'PUT' : 'DELETE', `${shelf(slug)}/collection/${id}`),
    SHELVES,
  )

export const useDescribeGame = () =>
  useAction(
    ({ id, ...text }: { id: string; pitch: string; steps: string[] }) =>
      call<void>('PUT', `/collection/${id}/text`, text),
    [['library'], ['evening']],
  )

export const useScoreLines = () =>
  useAction(
    ({ id, lines }: { id: string; lines: string[] }) => call<void>('PUT', `/collection/${id}/score`, { lines }),
    [['library'], ['evening']],
  )

export const useCreateGroup = () => useAction((name: string) => call<Group>('POST', '/groups', { name }), [['groups']])

export const useJoinGroup = (slug: string) =>
  useAction(
    (join: boolean) => call<void>('POST', `/groups/${slug}/${join ? 'join' : 'leave'}`),
    [['groups'], ['group', slug], ['library']],
  )

export const useCreateEvening = () =>
  useAction((input: EveningInput) => call<Evening>('POST', '/events', input), [['evenings']])

export const useDeleteEvening = (slug: string) =>
  useAction((_: undefined) => call<void>('DELETE', `/events/${slug}`), [['evenings']])

/** Toutes les actions sur une soirée renvoient la soirée à jour : on l'affiche aussitôt. */
function useEveningAction<In>(slug: string, method: string, path: (input: In) => string, body: (input: In) => unknown) {
  const client = useQueryClient()
  return useMutation<Evening, ApiError, In>({
    mutationFn: (input) => call(method, `/events/${slug}${path(input)}`, body(input)),
    onSuccess: (evening) => {
      client.setQueryData(['evening', slug], evening)
      client.invalidateQueries({ queryKey: ['evenings'] })
      client.invalidateQueries({ queryKey: ['alternatives', slug] })
    },
  })
}

export interface Reply {
  name: string
  color: string
  answer: Answer
  moods: Kind[]
  /** Date proposée -> réponse, quand le vote est ouvert. */
  dates?: Record<string, Vote>
}

export const useUpdateEvening = (slug: string) =>
  useEveningAction<Partial<EveningInput> & { cancelled?: boolean }>(
    slug,
    'PATCH',
    () => '',
    (i) => i,
  )

export const useReply = (slug: string) =>
  useEveningAction<Reply>(
    slug,
    'POST',
    () => '/rsvp',
    (i) => i,
  )

/** L'hôte retient une des dates proposées. */
export const usePickDate = (slug: string) =>
  useEveningAction<string>(
    slug,
    'PUT',
    () => '/date',
    (dateId) => ({ dateId }),
  )

export const useVotes = (slug: string) =>
  useEveningAction<Record<string, Vote>>(
    slug,
    'PUT',
    () => '/votes',
    (votes) => ({ votes }),
  )

export const useAddPerson = (slug: string) =>
  useEveningAction<{ name: string }>(
    slug,
    'POST',
    () => '/participants',
    (i) => i,
  )

export const useSetAnswer = (slug: string) =>
  useEveningAction<{ id: string; answer: Answer }>(
    slug,
    'PATCH',
    (i) => `/participants/${i.id}`,
    (i) => ({ answer: i.answer }),
  )

export const useRemovePerson = (slug: string) =>
  useEveningAction<string>(
    slug,
    'DELETE',
    (id) => `/participants/${id}`,
    () => undefined,
  )

/** Une liste vide revient au programme automatique. */
export const useSetPlan = (slug: string) =>
  useEveningAction<string[]>(
    slug,
    'PUT',
    () => '/plan',
    (gameIds) => ({ gameIds }),
  )

export const useSavePlay = (slug: string) =>
  useEveningAction<{ gameId: string; winnerId: string | null }>(
    slug,
    'PUT',
    (i) => `/plays/${i.gameId}`,
    (i) => ({ winnerId: i.winnerId }),
  )

export interface MarkInput {
  gameId: string
  line: string
  participantId: string
  points: number | null
}

/**
 * Note une case de la feuille de score. Le chiffre s'affiche tout de suite ; les
 * envois partent un par un, et seul le dernier remet la soirée à jour, pour
 * qu'une réponse en retard n'efface pas ce qu'on vient de taper.
 */
export function useMark(slug: string) {
  const client = useQueryClient()
  const key = ['mark', slug]
  const last = () => client.isMutating({ mutationKey: key }) === 1
  return useMutation<Evening, ApiError, MarkInput>({
    mutationKey: key,
    scope: { id: `mark ${slug}` },
    mutationFn: ({ gameId, ...mark }) => call('PUT', `/events/${slug}/scores/${gameId}`, mark),
    onMutate: async ({ gameId, line, participantId, points }) => {
      await client.cancelQueries({ queryKey: ['evening', slug] })
      client.setQueryData<Evening>(['evening', slug], (e) => {
        const sheet = e?.scores[gameId]
        if (!e || !sheet) return e
        const { [participantId]: _, ...others } = sheet.points[line] ?? {}
        const row = points === null ? others : { ...others, [participantId]: points }
        return { ...e, scores: { ...e.scores, [gameId]: { ...sheet, points: { ...sheet.points, [line]: row } } } }
      })
    },
    onSuccess: (evening) => {
      if (last()) client.setQueryData(['evening', slug], evening)
    },
    onError: () => {
      if (last()) client.invalidateQueries({ queryKey: ['evening', slug] })
    },
  })
}

export const useUndoPlay = (slug: string) =>
  useEveningAction<string>(
    slug,
    'DELETE',
    (id) => `/plays/${id}`,
    () => undefined,
  )
