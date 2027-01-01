// Ce que lisent les moteurs de recherche et les assistants : robots.txt, plan du site, llms.txt et balises.
import { Hono } from 'hono'
import { drawPreview } from '../share/preview.ts'
import { NAME, PAGES, type PublicPage, QUESTIONS, STEPS, SUMMARY } from '../site.ts'
import type { Services } from './context.ts'

/**
 * Les robots des IA. Ils lisent les pages publiques, mais leurs éditeurs ne disent pas
 * s'ils respectent « noindex » : on leur interdit donc les liens secrets.
 */
const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-SearchBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'meta-externalagent',
  'CCBot',
]

/** Les adresses à tenir hors des moteurs, quelle que soit la réponse. */
export const isPrivatePath = (path: string) => /^\/(s|g|api)\//.test(path)

export function seoRoutes(s: Services) {
  const app = new Hono()
  const { baseUrl } = s.config
  let image: Promise<Buffer> | undefined

  // Pour les autres robots, rien n'est interdit : un moteur doit pouvoir ouvrir un lien
  // privé pour y lire « noindex », et WhatsApp pour afficher son aperçu. Voir docs/referencement.md.
  app.get('/robots.txt', (c) =>
    c.text(
      [
        'User-agent: *',
        'Allow: /',
        '',
        ...AI_BOTS.map((bot) => `User-agent: ${bot}`),
        'Allow: /',
        'Disallow: /s/',
        'Disallow: /g/',
        '',
        `Sitemap: ${baseUrl}/sitemap.xml`,
        '',
      ].join('\n'),
    ),
  )

  app.get('/sitemap.xml', (c) => {
    const urls = PAGES.map((p) => `  <url><loc>${escapeHtml(baseUrl + p.path)}</loc></url>`)
    return c.body(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      200,
      { 'Content-Type': 'application/xml; charset=utf-8' },
    )
  })

  app.get('/llms.txt', (c) =>
    c.text(
      [
        `# ${NAME}`,
        `> ${SUMMARY}`,
        '## Comment ça marche',
        STEPS.map((step, i) => `${i + 1}. ${step.title}. ${step.text}`).join('\n'),
        '## Questions fréquentes',
        ...QUESTIONS.map((q) => `### ${q.question}\n\n${q.answer}`),
        '## Pages',
        PAGES.map((p) => `- [${p.title}](${baseUrl}${p.path}) : ${p.description}`).join('\n'),
      ].join('\n\n'),
    ),
  )

  // L'image des pages publiques, la même pour toutes.
  app.get('/apercu.png', async (c) => {
    image ??= drawPreview({
      kicker: 'Soirées jeux de société',
      title: 'Qui ramène quoi\u00a0?',
      detail: 'Invite, votez, jouez',
    })
    return c.body(new Uint8Array(await image), 200, {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    })
  })

  return app
}

/** Les balises d'une page publique : description, adresse officielle, aperçu et fiche de l'app. */
export function pageTags(baseUrl: string, page: PublicPage): string {
  const url = baseUrl + page.path
  const tags = [
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
  ]
  if (page.path === '/') {
    const app = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: NAME,
      url,
      description: SUMMARY,
      image: `${baseUrl}/apercu.png`,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Tous, dans un navigateur',
      inLanguage: 'fr',
    }
    // « < » est codé pour qu'aucun texte ne puisse refermer la balise.
    tags.push(`<script type="application/ld+json">${JSON.stringify(app).replaceAll('<', '\\u003c')}</script>`)
  }
  return `${tags.join('\n    ')}\n    ${openGraph({ title: page.title, description: page.description, url, image: `${baseUrl}/apercu.png` })}`
}

/** Les balises lues par WhatsApp, Messages et les autres pour afficher un aperçu. */
export function openGraph(card: { title: string; description: string; url: string; image: string }): string {
  const tags = {
    'og:type': 'website',
    'og:site_name': NAME,
    'og:locale': 'fr_FR',
    'og:title': card.title,
    'og:description': card.description,
    'og:url': card.url,
    'og:image': card.image,
    'og:image:width': '1200',
    'og:image:height': '630',
    'twitter:card': 'summary_large_image',
  }
  return Object.entries(tags)
    .map(([name, value]) => `<meta property="${name}" content="${escapeHtml(value)}" />\n    `)
    .join('')
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
