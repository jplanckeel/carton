import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { NAME } from '../api/src/site'

const api = process.env.API_URL ?? 'http://localhost:8080'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'nom-et-logo',
      transformIndexHtml: (html) =>
        html
          .replaceAll('%NOM%', NAME)
          .replace('<!--logo-->', () => readFileSync(new URL('./src/intro.svg', import.meta.url), 'utf8')),
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      manifest: {
        name: NAME,
        short_name: NAME,
        description: 'Qui vient, à quoi on joue et qui ramène quoi',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#35246B',
        theme_color: '#35246B',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Organiser une soirée', url: '/soirees/nouvelle' },
          { name: 'Ajouter un jeu', url: '/jeux/ajouter' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // L'agenda, l'aperçu, l'API et les fichiers pour les robots viennent toujours du serveur.
        navigateFallbackDenylist: [/^\/api\//, /\/agenda\.ics$/, /\/apercu\.png$/, /^\/[^/]+\.(txt|xml)$/],
      },
    }),
  ],
  resolve: { tsconfigPaths: true },
  server: {
    proxy: {
      '/api': api,
      '^/s/[^/]+/(agenda\\.ics|apercu\\.png)$': api,
    },
  },
  test: { include: ['src/**/*.test.ts'] },
})
