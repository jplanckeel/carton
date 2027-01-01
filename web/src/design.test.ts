import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Le design system est dans styles.css. Une classe inconnue de Tailwind ne fait rien, sans le dire :
// ce test signale ce qui s'en écarte.

const SRC = new URL('.', import.meta.url)
const screens = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))

const find = (pattern: RegExp, files = screens) =>
  files.flatMap((f) => (readFileSync(new URL(f, SRC), 'utf8').match(pattern) ?? []).map((found) => `${f} : ${found}`))

test('les tailles de texte sont celles du design system', () => {
  expect(find(/\btext-(?:xs|sm|base|lg|[2-9]?xl|\[\d+px\])(?![\w-])/g)).toEqual([])
})

test('les arrondis et les ombres sont ceux du design system', () => {
  expect(find(/\brounded(?:-[a-z]{1,2})?-(?:xs|sm|md|lg|[2-4]?xl|\[\d+px\])(?![\w-])/g)).toEqual([])
  expect(find(/\bshadow-(?:xs|sm|md|lg|2?xl|\[\d[^\]]*\])/g)).toEqual([])
})

test('un écran n’écrit pas de couleur, sauf celles des jeux et des pions', () => {
  const games = ['ui/logo.tsx', 'ui/pawn.tsx', 'pages/add-game.tsx', 'pages/invitation.tsx']
  const others = screens.filter((f) => !games.includes(f))
  expect(find(/#[0-9a-f]{6}\b/gi, others)).toEqual([])
})
