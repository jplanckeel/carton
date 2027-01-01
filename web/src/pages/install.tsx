import { ArrowLeft, Download } from 'lucide-react'
import type { ReactNode } from 'react'
import { type Device, device, useInstall } from '@/lib/install'
import { Page, Primary, RoundLink } from '@/ui/kit'

const STEPS: { id: Device; title: string; steps: ReactNode[]; note?: string }[] = [
  {
    id: 'apple',
    title: 'Sur iPhone et iPad',
    steps: [
      <>
        Ouvre cette page dans <strong>Safari</strong>.
      </>,
      <>
        Touche <strong>Partager</strong>, le carré avec une flèche vers le haut. Si tu ne le vois pas, touche d’abord{' '}
        <strong>•••</strong>.
      </>,
      <>
        Choisis <strong>Sur l’écran d’accueil</strong>. S’il est caché, fais défiler ou touche{' '}
        <strong>En voir plus</strong>.
      </>,
      <>
        Touche <strong>Ajouter</strong>. Si une option propose d’ouvrir le site comme une app, laisse-la activée.
      </>,
    ],
    note: 'Connecte-toi ou réponds à ton invitation avant d’installer : l’app te reconnaîtra dès l’ouverture. Sur un iPhone ancien, il faudra te reconnecter une fois.',
  },
  {
    id: 'android',
    title: 'Sur Android',
    steps: [
      <>
        Ouvre cette page dans <strong>Chrome</strong>.
      </>,
      <>
        Touche le menu <strong>⋮</strong>, en haut à droite.
      </>,
      <>
        Choisis <strong>Ajouter à l’écran d’accueil</strong>, puis <strong>Installer</strong>.
      </>,
    ],
  },
  {
    id: 'computer',
    title: 'Sur ordinateur',
    steps: [
      <>
        Ouvre cette page dans <strong>Chrome</strong> ou <strong>Edge</strong>.
      </>,
      <>Clique sur l’icône d’installation, à droite de la barre d’adresse.</>,
    ],
  },
]

function Steps({ steps, note }: { steps: ReactNode[]; note?: string }) {
  return (
    <>
      <ol className="m-0 flex list-none flex-col gap-3 p-0 text-lg">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-8 flex-none items-center justify-center rounded-full bg-primary font-bold text-primary-ink"
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {note && <p className="text-sec">{note}</p>}
    </>
  )
}

export function InstallPage() {
  const { ready, installed, install } = useInstall()
  const mine = device()
  const here = STEPS.find((s) => s.id === mine)
  return (
    <Page
      title="Installer l’app"
      back={
        <RoundLink to="/" label="Retour à l’accueil">
          <ArrowLeft size={22} />
        </RoundLink>
      }
    >
      <p className="text-lg">
        {installed
          ? 'C’est fait : l’app est installée ici. Ouvre-la depuis son icône.'
          : 'Une icône sur ton écran d’accueil, et l’app en plein écran. Rien à chercher dans un magasin d’apps.'}
      </p>
      {!installed && ready && (
        <Primary onClick={install}>
          <Download size={22} /> Installer
        </Primary>
      )}
      {!installed && !ready && here && (
        <section className="flex flex-col gap-4 rounded-[34px] bg-soft p-5">
          <h2 className="text-2xl font-extrabold">{here.title}</h2>
          <Steps steps={here.steps} note={here.note} />
        </section>
      )}
      <section className="mt-2 flex flex-col gap-2.5">
        <h2 className="text-2xl font-extrabold">Sur un autre appareil</h2>
        {STEPS.filter((s) => s.id !== mine).map((s) => (
          <details key={s.id} className="rounded-3xl bg-soft px-4.5 py-3.5">
            <summary className="text-lg font-bold">{s.title}</summary>
            <div className="mt-4 flex flex-col gap-4">
              <Steps steps={s.steps} note={s.note} />
            </div>
          </details>
        ))}
      </section>
    </Page>
  )
}
