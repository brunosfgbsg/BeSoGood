// Os botões comuns ficam no mesmo ponto do ecrã em todas as vistas. Compila à parte, em dist-posicoes.
// Uso: CHROME=/caminho/do/chrome node scripts/e2e-positions.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const shots = process.argv[2]
const outDir = 'dist-posicoes'
process.env.VITE_GOOGLE_CLIENT = 'cliente-de-teste'
await build({ logLevel: 'error', build: { outDir } })
await preview({ build: { outDir }, preview: { port: 4199 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })

const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
const SCREENS = {
  'duo-fechado': [466, 678, COLUMN],
  'duo-aberto': [951, 669, COLUMN],
  'duo-alto': [669, 951, { top: 82, right: 0, bottom: 34, left: 0 }],
  iphone: [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  'ipad-alto': [820, 1180],
  ipad: [1180, 820],
  mac: [1440, 900],
  'mac-grande': [1920, 1000],
}
const DATES = ['.bar .month', '[aria-label^="Compromissos do Google"]', '.pick-day', '.arrows [aria-label$=anterior]', '.arrows [aria-label$=seguinte]']
const EVERYWHERE = ['.switch button:nth-child(1)', '.switch button:nth-child(2)', '.switch button:nth-child(3)', '.tab-group button:nth-child(1)', '.tab-group button:nth-child(2)',
  '.tab-group button:nth-child(3)', '.tab-group button:nth-child(4)', '[aria-label=Pesquisar]', '.refresh', '[aria-label^="Definições"]']

try {
  for (const [name, [width, height, insets]] of Object.entries(SCREENS)) {
    const mobile = !name.startsWith('mac')
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', colorScheme: 'dark' })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    // Segunda-feira, o nome mais comprido, numa semana que apanha dois anos
    await page.clock.setFixedTime(new Date('2026-12-28T10:00:00Z'))
    await page.goto('http://localhost:4199/BeSoGood/')
    if (insets) await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets })
    await page.waitForTimeout(200)
    const places = (selectors) => page.evaluate((all) => Object.fromEntries(all.map((s) => {
      const box = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).find((b) => b.width && b.height)
      return [s, box ? [box.x, box.y, box.width, box.height] : null]
    })), selectors)
    const seen = {}
    for (const view of ['Dia', 'Semana', 'Mês', 'Tarefas']) {
      const button = page.locator('button:visible').filter({ hasText: new RegExp(`^\\s*${view}`) }).first()
      if (view === 'Tarefas' && !(await button.count())) continue
      await button.click()
      await page.waitForTimeout(250)
      seen[view] = await places(view === 'Tarefas' ? EVERYWHERE : [...EVERYWHERE, ...DATES])
      if (shots) await page.screenshot({ path: `${shots}/${name}-${view}.png` })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}, ${view}: sai do ecrã`)
      const cut = await page.evaluate(() => [...document.querySelectorAll(':is(.date, .week-title) h1')].filter((h) => h.offsetWidth && h.scrollWidth > h.clientWidth + 1).length)
      assert.equal(cut, 0, `${name}, ${view}: o título não cabe`)
      for (const [selector, place] of Object.entries(seen[view])) {
        const first = seen.Dia[selector]
        assert.ok(place === first || (place && first && place.every((v, i) => Math.abs(v - first[i]) <= 1)),
          `${name}: ${selector} muda de sítio entre Dia (${first}) e ${view} (${place})`)
      }
    }
    await context.close()
  }
  console.log('Botões no mesmo sítio')
} finally {
  await browser.close()
  rmSync(outDir, { recursive: true, force: true })
}
process.exit(0)
