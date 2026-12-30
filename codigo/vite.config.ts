import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

/** Regras de segurança: a página só corre o código desta app e só fala com o GitHub e com o Google Calendar. */
const secure = (html: string) => {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
  const policy = [
    "default-src 'none'", `script-src 'self' ${inline.join(' ')}`, "style-src 'self'", "img-src 'self' data:", "font-src 'self'",
    "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'",
    "connect-src 'self' https://api.github.com https://www.googleapis.com https://oauth2.googleapis.com",
  ].join('; ')
  // Vai na própria página, porque o GitHub Pages não deixa definir cabeçalhos. Tem de vir antes dos scripts.
  const [charset] = html.match(/<meta charset=[^>]*>/) ?? []
  if (!charset) throw new Error('index.html sem charset')
  return html.replace(charset, `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n    <meta name="referrer" content="no-referrer" />`)
}

export default defineConfig(({ command }) => ({
  // Compilada, usa caminhos relativos: funciona em qualquer endereço.
  base: command === 'serve' ? '/BeSoGood/' : './',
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
    {
      name: 'security-policy',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') throw new Error('sem index.html')
        page.source = secure(String(page.source))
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
}))
