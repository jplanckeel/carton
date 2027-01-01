import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { QUESTIONS, STEPS, SUMMARY } from '@/lib/site'
import { Page, PrimaryLink, RoundLink } from '@/ui/kit'

/** La page qui explique tout, pour les curieux, les moteurs de recherche et les assistants. */
export function HowPage() {
  return (
    <Page
      title="Organiser une soirée jeux de société"
      back={
        <RoundLink to="/" label="Retour à l’accueil">
          <ArrowLeft size={22} />
        </RoundLink>
      }
    >
      <p className="text-lg">{SUMMARY}</p>
      <ol className="m-0 flex list-none flex-col gap-5 p-0">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-10 flex-none items-center justify-center rounded-full bg-primary text-lg font-extrabold text-primary-ink"
            >
              {i + 1}
            </span>
            <div>
              <h2 className="text-xl leading-10 font-extrabold">{step.title}</h2>
              <p className="text-lg text-sec">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <PrimaryLink to="/soirees/nouvelle">Organiser une soirée</PrimaryLink>
      <section className="mt-4 flex flex-col gap-5">
        <h2 className="text-2xl font-extrabold">Questions fréquentes</h2>
        {QUESTIONS.map((q) => (
          <div key={q.question}>
            <h3 className="text-xl font-extrabold">{q.question}</h3>
            <p className="mt-1 text-lg text-sec">{q.answer}</p>
          </div>
        ))}
      </section>
      <Link to="/confidentialite" className="flex h-12 items-center font-bold text-ink underline underline-offset-4">
        Voir ce qui est gardé sur toi
      </Link>
    </Page>
  )
}
