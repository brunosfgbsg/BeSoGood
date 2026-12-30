// iPhone Duo: separadores na coluna da hora e da bateria. Uso: npm run build && node scripts/e2e-duo.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
await preview({ preview: { port: 4184 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const errors = []
const task = (title, day, half, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start: day && { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a reunião com o cliente', '2026-12-28', 0, 1, { done: true }),
  task('Rever o relatório anual', '2026-12-28', 1, 4, { deadline: '2026-12-30' }),
  task('Ligar ao contabilista', '2026-12-30', 1),
  task('Orçamento da obra', '2026-12-31', 0, 2, { deadline: '2026-12-31' }),
  task('Renovar o seguro', null, 0, 1, { deadline: '2027-01-15' }),
] })
const CLOSED = { width: 466, height: 678 }
const OPEN = { width: 951, height: 669 }
const TALL = { width: 669, height: 951 }
const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
const STATUS = 174 // altura ocupada pela câmara, hora e bateria

try {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: CLOSED, colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
    const cdp = await context.newCDPSession(page)
    const fold = async (size, insets) => {
      await page.setViewportSize(size)
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
      await page.waitForTimeout(150)
    }
    await fold(CLOSED, COLUMN)
    await page.goto('http://localhost:4184/BeSoGood/')
    await fold(CLOSED, COLUMN)

    const tabs = page.locator('.tabs')
    const tab = (name) => tabs.getByRole('button', { name })
    // O que se vê e se toca não pode ficar por baixo dos indicadores nem sair do ecrã.
    const check = async (name, side = 'right') => {
      if (shots) await page.screenshot({ path: `${shots}/duo-${name}-${colorScheme}.png` })
      const { width, height } = page.viewportSize()
      const bad = await page.evaluate(({ status, side, width, height }) => {
        const root = document.querySelector('dialog') ?? document
        return [...root.querySelectorAll('button, h1, h2, input, .segments')].filter((e) => {
          const r = e.getBoundingClientRect()
          if (!r.width || r.top >= height) return false
          const column = side === 'right' ? r.right > width - 84 : r.left < 84
          return r.right > width + 1 || r.left < -1 || (column && r.top < status)
        }).map((e) => e.textContent || e.ariaLabel)
      }, { status: STATUS, side, width, height })
      assert.deepEqual(bad, [], `${name}: por baixo dos indicadores ou fora do ecrã`)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: sai do ecrã`)
    }

    await tab('Definições').click()
    await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
    await page.getByText('5 tarefas importadas').waitFor()
    await tab('Definições').click()
    await check('definicoes')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await check('dia')
    await tab('Por planear').click()
    await check('por-planear')
    await tab('Semana').click()
    await check('semana')
    const sunday = await page.locator('.wday').last().boundingBox()
    assert.ok(sunday.y + sunday.height <= CLOSED.height - 34 + 1, `domingo acaba em ${sunday.y + sunday.height}`)
    await page.locator('.block', { hasText: 'Ligar' }).click()
    await check('tarefa')
    await page.getByRole('button', { name: 'Fechar' }).click()

    // Desdobrar com a app aberta
    await fold(OPEN, COLUMN)
    await check('aberto-semana')
    assert.equal(await tab('Por planear').isVisible(), false)
    await tab('Dia').click()
    await check('aberto-dia')
    // Aberto e ao alto, os indicadores ficam em cima, à direita: o cabeçalho partilha essa faixa
    await fold(TALL, { top: 82, right: 0, bottom: 34, left: 0 })
    assert.equal(await page.evaluate(() => document.documentElement.dataset.side), undefined)
    for (const name of ['Dia', 'Semana', 'Por planear']) {
      await tab(name).click()
      const page_ = page.locator('.page').filter({ visible: true })
      for (const scroll of [0, 300]) {
        await page.evaluate((y) => scrollTo(0, y), scroll)
        for (const item of [page_.locator('.sync-note'), page_.locator('.settings')]) {
          const box = await item.boundingBox()
          assert.ok(box.x + box.width <= 530 && box.y >= 0 && box.y + box.height <= 90, `ao alto, ${name}: ${JSON.stringify(box)}`)
        }
      }
      await page.evaluate(() => scrollTo(0, 0))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `ao alto, ${name}: sai do ecrã`)
      if (shots) await page.screenshot({ path: `${shots}/duo-ao-alto-${name.replace(' ', '-')}-${colorScheme}.png` })
    }
    await page.locator('.unplanned .settings').click()
    assert.ok((await page.locator('dialog').boundingBox()).y >= 82)
    await page.getByRole('button', { name: 'Fechar' }).click()
    await tab('Dia').click()
    await fold(CLOSED, { ...COLUMN, right: 0, left: 84 })
    await check('esquerda', 'left')
    // iPhone normal deitado: os dois lados iguais
    await fold({ width: 740, height: 390 }, { top: 0, right: 59, bottom: 21, left: 59 })
    assert.equal(await page.evaluate(() => document.documentElement.dataset.side), undefined)
    // iPhone normal ao alto: a faixa de cima não chega para o cabeçalho
    await fold({ width: 390, height: 844 }, { top: 62, right: 0, bottom: 34, left: 0 })
    assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-strip')), false)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'iPhone normal: sai do ecrã')
    if (shots) await page.screenshot({ path: `${shots}/duo-iphone-normal-${colorScheme}.png` })
    await context.close()
  }
  assert.deepEqual(errors, [])
  console.log('iPhone Duo certo')
} finally {
  await browser.close()
}
process.exit(0)
