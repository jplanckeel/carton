import { ArrowLeft } from 'lucide-react'
import { NAME } from '@/lib/site'
import { Page, RoundLink } from '@/ui/kit'

const FACTS = [
  ['Avec un compte', 'Ton email, ton prénom, la couleur de ton pion, ta collection, tes bandes et tes soirées.'],
  [
    'Sans compte',
    'Le prénom et le pion que tu choisis, ta réponse, tes envies, tes votes et les jeux que tu apportes, rattachés à la soirée.',
  ],
  [
    'Qui voit quoi',
    'Les personnes qui ont le lien voient la date, le lieu et les prénoms. L’adresse n’apparaît qu’à celles qui viennent.',
  ],
  [
    'Les cookies',
    'Un pour rester connecté, un pour te reconnaître quand tu rouvres une invitation. Aucun ne sert à la publicité ou au suivi.',
  ],
  [
    'Combien de temps',
    'Une soirée est effacée un an après sa date. Ton compte l’est dès que tu le supprimes, depuis ton profil.',
  ],
  [
    'Les images',
    'Celles de certaines boîtes viennent de BoardGameGeek, qui voit alors l’adresse internet de ton téléphone.',
  ],
]

export function PrivacyPage() {
  return (
    <Page
      title={`Ce que ${NAME} garde`}
      back={
        <RoundLink to="/profil" label="Retour au profil">
          <ArrowLeft size={22} />
        </RoundLink>
      }
    >
      <dl className="flex flex-col gap-5 text-lg">
        {FACTS.map(([title, text]) => (
          <div key={title}>
            <dt className="text-xl font-extrabold">{title}</dt>
            <dd className="m-0 mt-1 text-sec">{text}</dd>
          </div>
        ))}
      </dl>
    </Page>
  )
}
