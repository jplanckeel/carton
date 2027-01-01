import { ArrowLeft, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { useGroup, useJoinGroup, useMe } from '@/lib/api'
import { groupText } from '@/lib/share'
import { plural } from '@/lib/text'
import { Loading, Page, Primary, PrimaryLink, Problem, RoundLink, Secondary, SecondaryLink, useToast } from '@/ui/kit'
import { Pawn } from '@/ui/pawn'
import { ShareSheet } from '@/ui/share'

/** Une bande : ses membres, et l'entrée pour ceux qui reçoivent le lien. */
export function GroupPage() {
  const { slug = '' } = useParams()
  const here = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const me = useMe()
  const view = useGroup(slug)
  const join = useJoinGroup(slug)
  const [sharing, setSharing] = useState(Boolean(here.state?.invite))

  if (view.isPending || me.isPending) return <Loading />
  if (view.isError)
    return (
      <Problem message={view.error.message}>
        <SecondaryLink to="/">Revenir à l’accueil</SecondaryLink>
      </Problem>
    )
  const { group, member, count } = view.data

  if (!member) {
    return (
      <main className="flex min-h-dvh flex-col justify-center gap-6 bg-hero px-5 py-10 text-white">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <p className="text-xl font-semibold">On partage nos jeux ici</p>
          <h1 className="text-[56px] leading-[0.92] font-extrabold tracking-[-0.03em] break-words">{group.name}</h1>
          <p className="text-lg">
            {count > 1 ? `Vous serez ${count + 1} à mettre vos jeux en commun.` : 'Mettez vos jeux en commun.'} Les
            membres voient ton prénom et ta collection.
          </p>
          {join.error && <p role="alert">{join.error.message}</p>}
          {me.data ? (
            <Primary
              disabled={join.isPending}
              onClick={() => join.mutate(true, { onSuccess: () => toast(`Te voilà dans ${group.name}`) })}
            >
              Rejoindre la bande
            </Primary>
          ) : (
            <PrimaryLink to={`/connexion?suite=/g/${slug}`}>Rejoindre la bande</PrimaryLink>
          )}
        </div>
      </main>
    )
  }

  return (
    <Page
      title={group.name}
      back={
        <RoundLink to="/profil" label="Retour au profil">
          <ArrowLeft size={22} />
        </RoundLink>
      }
    >
      <p className="text-lg text-sec">
        {plural(
          group.members.reduce((s, m) => s + m.games, 0),
          'jeu',
          'jeux',
        )}{' '}
        en commun
      </p>
      <ul className="flex flex-col gap-2.5">
        {group.members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3.5 rounded-3xl bg-soft px-4.5 py-3">
            <Pawn color={m.color} size={36} />
            <span className="flex-1 text-lg font-bold">{m.name}</span>
            <span className="text-sec">{plural(m.games, 'jeu', 'jeux')}</span>
          </li>
        ))}
      </ul>
      <Primary onClick={() => setSharing(true)}>
        <UserPlus size={22} /> Inviter dans la bande
      </Primary>
      <SecondaryLink to="/jeux">Voir nos jeux</SecondaryLink>
      <Secondary disabled={join.isPending} onClick={() => join.mutate(false, { onSuccess: () => navigate('/profil') })}>
        Quitter la bande
      </Secondary>
      {sharing && (
        <ShareSheet
          title="Inviter dans la bande"
          text={groupText(group.name, group.slug)}
          onClose={() => setSharing(false)}
        />
      )}
    </Page>
  )
}
