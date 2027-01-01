import { useLayoutEffect } from 'react'
import { createBrowserRouter, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { NAME, publicPage } from './lib/site'
import { AddGamePage } from './pages/add-game'
import { BringPage } from './pages/bring'
import { EveningIndex, EveningLayout } from './pages/evening'
import { EditEveningPage, NewEveningPage } from './pages/evening-form'
import { GamePage } from './pages/game'
import { GroupPage } from './pages/group'
import { HomePage } from './pages/home'
import { HowPage } from './pages/how'
import { InstallPage } from './pages/install'
import { ReplyPage } from './pages/invitation'
import { LibraryPage } from './pages/library'
import { LoginPage } from './pages/login'
import { MarksPage } from './pages/marks'
import { BagsPage, PlanPage } from './pages/plan'
import { PrivacyPage } from './pages/privacy'
import { ProfilePage, WelcomePage } from './pages/profile'
import { ScoresPage } from './pages/scores'
import { VotePage } from './pages/vote'
import { Problem, SecondaryLink } from './ui/kit'

function Root() {
  const { pathname } = useLocation()
  // Avant les écrans, pour qu'ils puissent poser leur propre titre (les fiches de score, par exemple).
  useLayoutEffect(() => {
    document.title = publicPage(pathname)?.title ?? `${NAME}, vos soirées jeux`
  }, [pathname])
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  )
}

const Lost = ({ message = 'Cette page n’existe pas.' }: { message?: string }) => (
  <Problem message={message}>
    <SecondaryLink to="/">Revenir à l’accueil</SecondaryLink>
  </Problem>
)

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <Lost message="Un problème est survenu. Recharge la page pour continuer." />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/connexion', element: <LoginPage /> },
      { path: '/bienvenue', element: <WelcomePage /> },
      { path: '/profil', element: <ProfilePage /> },
      { path: '/comment-ca-marche', element: <HowPage /> },
      { path: '/confidentialite', element: <PrivacyPage /> },
      { path: '/installer', element: <InstallPage /> },
      { path: '/jeux', element: <LibraryPage /> },
      { path: '/jeux/ajouter', element: <AddGamePage /> },
      { path: '/jeux/:id', element: <GamePage /> },
      { path: '/g/:slug', element: <GroupPage /> },
      { path: '/soirees/nouvelle', element: <NewEveningPage /> },
      {
        path: '/s/:slug',
        element: <EveningLayout />,
        children: [
          { index: true, element: <EveningIndex /> },
          { path: 'reponse', element: <ReplyPage /> },
          { path: 'vote', element: <VotePage /> },
          { path: 'apporter', element: <BringPage /> },
          { path: 'programme', element: <PlanPage /> },
          { path: 'sacs', element: <BagsPage /> },
          { path: 'scores', element: <ScoresPage /> },
          { path: 'scores/:gameId', element: <MarksPage /> },
          { path: 'modifier', element: <EditEveningPage /> },
        ],
      },
      { path: '*', element: <Lost /> },
    ],
  },
])
