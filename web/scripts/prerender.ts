// Après « vite build » : écrit le contenu des pages publiques dans dist/pages.json.
// Le serveur le place dans la page, pour les robots qui n'exécutent pas JavaScript.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const vite = await createServer({
  root,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
})
try {
  const { render } = (await vite.ssrLoadModule('/src/prerender.tsx')) as typeof import('../src/prerender')
  const pages = render()
  writeFileSync(`${root}dist/pages.json`, JSON.stringify(pages))
  console.log(`${Object.keys(pages).length} pages publiques écrites`)
} finally {
  await vite.close()
}
