import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

// No GitHub Pages a app vive em /<nome do repositório>/.
export default defineConfig({
  base: '/BeSoGood/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    {
      // Fica fora da cópia offline, para a app poder perguntar qual é a versão publicada.
      name: 'version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
      },
    },
    VitePWA({
      // «prompt»: a versão nova só entra quando se toca em «Atualizar»,
      // para nunca recarregar a meio da escrita de uma tarefa.
      registerType: 'prompt',
      injectRegister: false, // o registo é feito em src/lib/updates.ts
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      // clientsClaim: a página da primeira abertura fica logo ligada à versão instalada. Sem isto,
      // a versão seguinte ativava-se sozinha por trás e a página continuava na antiga.
      workbox: { clientsClaim: true, globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'BeSoGood',
        short_name: 'BeSoGood',
        description: 'Agenda com tarefas, online e offline',
        lang: 'pt-PT',
        display: 'standalone',
        background_color: '#e9edf2',
        theme_color: '#e9edf2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
