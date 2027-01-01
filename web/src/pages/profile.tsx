import { LogOut, Plus, Smartphone, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useCreateGroup, useGroups, useLeave, useMe, useUpdateMe } from '@/lib/api'
import { NAME } from '@/lib/site'
import { plural } from '@/lib/text'
import type { User } from '@/lib/types'
import { Account, nextPath } from '@/ui/gate'
import { Field, Loading, Page, Primary, Round, Secondary, SecondaryLink, Sheet, useToast } from '@/ui/kit'
import { Nav } from '@/ui/nav'
import { Pawn } from '@/ui/pawn'
import { PawnPicker } from '@/ui/pawn-picker'

function Identity({ user, action, onDone }: { user: User; action: string; onDone: () => void }) {
  const [name, setName] = useState(user.name)
  const [color, setColor] = useState(user.color)
  const update = useUpdateMe()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    update.mutate({ name, color }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="self-center">
        <Pawn color={color} size={120} />
      </div>
      <PawnPicker value={color} onChange={setColor} />
      <Field
        label="Ton prénom"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={30}
        required
        autoComplete="given-name"
      />
      {update.error && <p role="alert">{update.error.message}</p>}
      <Primary type="submit" disabled={update.isPending || (name === user.name && color === user.color && name !== '')}>
        {action}
      </Primary>
    </form>
  )
}

/** Premier passage : un prénom et un pion. */
export function WelcomePage() {
  const me = useMe()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  if (me.isPending) return <Loading />
  if (!me.data) return <Navigate to="/connexion" replace />
  return (
    <Page title="Choisis ton pion">
      <Identity user={me.data} action="C’est moi" onDone={() => navigate(nextPath(search), { replace: true })} />
    </Page>
  )
}

function Groups() {
  const groups = useGroups()
  const create = useCreateGroup()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate(name, { onSuccess: (g) => navigate(`/g/${g.slug}`, { state: { invite: true } }) })
  }
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-section">Mes bandes</h2>
        <Round label="Créer une bande" onClick={() => setOpen(true)}>
          <Plus size={22} />
        </Round>
      </div>
      {groups.data?.length === 0 && (
        <p className="text-sec">Une bande, ce sont des amis qui mettent leurs jeux en commun.</p>
      )}
      {groups.data?.map((g) => (
        <Link
          key={g.id}
          to={`/g/${g.slug}`}
          className="flex items-center gap-3 rounded-row bg-soft px-4.5 py-3.5 text-ink no-underline"
        >
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-strong">{g.name}</strong>
            {plural(g.members.length, 'personne', 'personnes')}
          </span>
          <span className="flex">
            {g.members.slice(0, 5).map((m) => (
              <Pawn key={m.userId} color={m.color} size={26} className="-mr-1" />
            ))}
          </span>
        </Link>
      ))}
      {open && (
        <Sheet title="Créer une bande" onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field
              label="Nom de la bande"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Les copains du vendredi"
              maxLength={50}
              required
            />
            {create.error && <p role="alert">{create.error.message}</p>}
            <Primary type="submit" disabled={create.isPending}>
              Créer la bande
            </Primary>
          </form>
        </Sheet>
      )}
    </section>
  )
}

export function ProfilePage() {
  const toast = useToast()
  const navigate = useNavigate()
  const logout = useLeave('/auth/logout')
  const remove = useLeave('/me')
  const [confirm, setConfirm] = useState(false)
  return (
    <Account>
      {(user) => (
        <>
          <Page title={`Salut ${user.name}`}>
            <Identity user={user} action="Enregistrer" onDone={() => toast('C’est enregistré')} />
            <div className="mt-4">
              <Groups />
            </div>
            <section className="mt-4 flex flex-col gap-2.5">
              <h2 className="text-section">Mon compte</h2>
              <p className="text-sec">{user.email}</p>
              <SecondaryLink to="/installer">
                <Smartphone size={20} /> Installer l’app
              </SecondaryLink>
              <Secondary onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/') })}>
                <LogOut size={20} /> Me déconnecter
              </Secondary>
              <Secondary onClick={() => setConfirm(true)}>
                <Trash2 size={20} /> Supprimer mon compte
              </Secondary>
              <Link to="/confidentialite" className="self-center p-3 font-semibold text-primary">
                Ce que {NAME} garde sur toi
              </Link>
            </section>
          </Page>
          <Nav />
          {confirm && (
            <Sheet title="Supprimer ton compte ?" onClose={() => setConfirm(false)}>
              <p className="mb-4 text-lead">
                Ta collection, les soirées que tu organises et tes votes seront effacés tout de suite, sans retour
                possible.
              </p>
              {remove.error && <p role="alert">{remove.error.message}</p>}
              <div className="flex flex-col gap-2.5">
                <Primary
                  onClick={() => remove.mutate(undefined, { onSuccess: () => navigate('/') })}
                  disabled={remove.isPending}
                >
                  Supprimer mon compte
                </Primary>
                <Secondary onClick={() => setConfirm(false)}>Le garder</Secondary>
              </div>
            </Sheet>
          )}
        </>
      )}
    </Account>
  )
}
