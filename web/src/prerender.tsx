// Les pages publiques en HTML, avec les mêmes composants que l'app. Lancé par scripts/prerender.ts.
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import { PAGES } from './lib/site'
import { Landing } from './pages/home'
import { HowPage } from './pages/how'
import { PrivacyPage } from './pages/privacy'

const SCREENS: Record<string, () => React.JSX.Element> = {
  '/': Landing,
  '/comment-ca-marche': HowPage,
  '/confidentialite': PrivacyPage,
}

export function render(): Record<string, string> {
  return Object.fromEntries(
    PAGES.map(({ path }) => {
      const Screen = SCREENS[path]
      if (!Screen) throw new Error(`page publique sans écran : ${path}`)
      return [
        path,
        renderToStaticMarkup(
          <StaticRouter location={path}>
            <Screen />
          </StaticRouter>,
        ),
      ]
    }),
  )
}
