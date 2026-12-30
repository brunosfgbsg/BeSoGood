// Concluir, apagar, cores e scroll bloqueado. Uso: npm run build && node scripts/e2e-tasks.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
await preview({ preview: { port: 4185 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const errors = []
const task = (title, day, half, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start: day && { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a reunião', '2026-12-28', 0, 1, { done: true }),
  task('Rever o relatório anual', '2026-12-28', 1, 2),
  task('Orçamento da obra', '2026-12-30', 0, 2),
  task('Visita à obra', '2026-12-31', 1),
  task('Renovar o seguro', null, 0, 1, { deadline: '2027-01-15' }),
] })

try {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: { width: 466, height: 678 }, colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 84, bottom: 34, left: 0 } })
    await page.goto('http://localhost:4185/BeSoGood/')
    const shot = async (name) => shots && page.screenshot({ path: `${shots}/t-${name}-${colorScheme}.png` })
    const tab = (name) => page.locator('.tabs').getByRole('button', { name })
    const swipe = async (x, from, to) => {
      const at = (y) => [{ x, y }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) })
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 8) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.waitForTimeout(250)
    }
    // O gesto é travado quando não há nada para deslizar
    await page.evaluate(() => {
      window.moves = []
      addEventListener('touchmove', (e) => window.moves.push(e.defaultPrevented))
    })
    const blocked = async (...gesture) => {
      await page.evaluate(() => { window.moves = [] })
      await swipe(...gesture)
      return page.evaluate(() => window.moves.length > 0 && window.moves.slice(1).every(Boolean))
    }

    for (const name of ['Dia', 'Semana', 'Tarefas']) {
      await tab(name).click()
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `${name}: vazia, não devia deslizar`)
      assert.ok(await blocked(200, 500, 200), `${name}: o gesto não foi travado`)
    }

    await tab('Definições').click()
    await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
    await page.getByText('5 tarefas importadas').waitFor()

    // Cores na semana e nas listas
    await tab('Semana').click()
    const status = (scope, title) => page.locator(`${scope}:visible`, { hasText: title }).first().getAttribute('data-status')
    const expected = { 'Preparar a reunião': 'done', 'Rever o relatório anual': 'late', 'Orçamento da obra': 'now', 'Visita à obra': 'next' }
    for (const [title, value] of Object.entries(expected)) assert.equal(await status('.block', title), value, title)
    await shot('semana')
    await tab('Dia').click()
    await shot('dia')
    await tab('Tarefas').click()
    assert.deepEqual(await page.locator('.list-page h2').allTextContents(), ['Atrasadas', 'Em execução', 'Planeadas', 'Por planear'])
    await shot('tarefas')

    // Concluir com o visto: sai da lista, vai para as concluídas e fica na agenda
    await page.locator('.list-page').getByRole('checkbox', { name: 'Feita: Orçamento da obra' }).click()
    await page.getByText('Tarefa concluída').waitFor()
    assert.equal(await page.locator('.list-page .task').count(), 3)
    await page.getByRole('button', { name: /^Concluídas/ }).click()
    assert.equal(await page.locator('.list-page .task').count(), 2)
    await shot('concluidas')
    await tab('Dia').click()
    assert.equal(await status('.day .task', 'Orçamento da obra'), 'done')
    await page.getByRole('button', { name: 'Anular' }).click()
    await page.locator('.day .task[data-status=now]').first().waitFor()

    // Com a janela aberta, o que está por trás não desliza
    await tab('Dia').click()
    await page.setViewportSize({ width: 466, height: 420 })
    await page.evaluate(() => scrollTo(0, 60))
    const before = await page.evaluate(() => scrollY)
    assert.ok(before > 0)
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    await page.getByText('Editar tarefa').waitFor()
    const dialog = await page.locator('dialog').boundingBox()
    assert.ok(await blocked(200, dialog.y - 4, 2) || dialog.y < 12)
    assert.ok(await blocked(430, 300, 100), 'ao lado da janela')
    await swipe(200, 380, 120)
    assert.ok(await page.locator('dialog').evaluate((d) => d.scrollTop) > 0, 'a janela desliza')
    await swipe(200, 380, 60)
    await swipe(200, 380, 60)
    assert.equal(await page.evaluate(() => scrollY), before, 'a agenda não se mexeu')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.setViewportSize({ width: 466, height: 678 })

    // Concluir e apagar na janela, sem deslizar
    await page.evaluate(() => scrollTo(0, 0))
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    const button = await page.getByRole('button', { name: 'Apagar' }).boundingBox()
    assert.ok(button.y + button.height < 300, 'apagar está à vista')
    await shot('janela')
    await page.getByLabel('O que há para fazer').fill('Orçamento final')
    await page.getByRole('button', { name: 'Concluir' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    assert.equal(await status('.day .task', 'Orçamento final'), 'done')
    await page.locator('.day .body', { hasText: 'Orçamento final' }).first().click()
    await page.getByRole('button', { name: 'Voltar a abrir' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    assert.equal(await status('.day .task', 'Orçamento final'), 'now')
    await page.locator('.day .body', { hasText: 'Orçamento final' }).first().click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByText('Tarefa apagada').waitFor()
    assert.equal(await page.locator('.task', { hasText: 'Orçamento final' }).count(), 0)
    await page.reload()
    assert.equal(await page.locator('.task', { hasText: 'Orçamento final' }).count(), 0)
    await context.close()
  }
  assert.deepEqual(errors, [])
  console.log('Tarefas certas')
} finally {
  await browser.close()
}
process.exit(0)
