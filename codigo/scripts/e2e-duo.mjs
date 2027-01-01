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
const STATUS = 200 // altura ocupada pela câmara, hora e bateria, com a partilha de internet ligada (fechado)

try {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: CLOSED, colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    // Como na app instalada
    await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }) })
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
      }, { status: width < 760 ? STATUS : 174, side, width, height })
      assert.deepEqual(bad, [], `${name}: por baixo dos indicadores ou fora do ecrã`)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: sai do ecrã`)
    }

    await tab('Definições').click()
    await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
    await page.getByText('5 tarefas importadas').waitFor()
    await check('definicoes')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await check('dia')
    await tab('Tarefas').click()
    await check('tarefas')
    await tab('Semana').click()
    await check('semana')
    const sunday = await page.locator('.wday').last().boundingBox()
    assert.ok(sunday.y + sunday.height <= CLOSED.height - 34 + 1, `domingo acaba em ${sunday.y + sunday.height}`)
    await page.locator('.grid .block', { hasText: 'Ligar' }).click()
    await check('tarefa')
    await page.getByRole('button', { name: 'Fechar' }).click()

    // Ao voltar do Google, o iOS mede o ecrã sem a coluna da hora: duas tentativas no máximo, e a etiqueta fica como era
    const tries = async (stuck) => page.evaluate(async (stuck) => {
      const meta = document.querySelector('meta[name=viewport]')
      const original = meta.content
      const seen = []
      const real = Object.getOwnPropertyDescriptor(window, 'innerWidth')
      const observer = new MutationObserver(() => {
        seen.push(meta.content)
        if (!stuck) Object.defineProperty(window, 'innerWidth', real)
      })
      observer.observe(meta, { attributes: true })
      Object.defineProperty(screen, 'width', { value: 466, configurable: true })
      Object.defineProperty(window, 'innerWidth', { value: 382, configurable: true })
      dispatchEvent(new Event('pageshow'))
      await new Promise((done) => setTimeout(done, 3400))
      observer.disconnect()
      Object.defineProperty(window, 'innerWidth', real)
      delete screen.width
      return { seen: seen.filter((c) => c !== original), end: meta.content === original }
    }, stuck)
    const healed = await tries(false)
    assert.deepEqual(healed, { seen: ['width=466, height=678, initial-scale=1, viewport-fit=cover'], end: true })
    const stuck = await tries(true)
    assert.equal(stuck.seen.length, 2)
    assert.ok(stuck.end && !stuck.seen[1].includes('viewport-fit'))

    // Desdobrar com a app aberta
    await fold(OPEN, COLUMN)
    await check('aberto-semana')
    assert.equal(await tab('Tarefas').isVisible(), false)
    await tab('Dia').click()
    await check('aberto-dia')
    // Aberto e ao alto, os indicadores ficam em cima, à direita: o cabeçalho partilha essa faixa
    await fold(TALL, { top: 82, right: 0, bottom: 34, left: 0 })
    assert.equal(await page.evaluate(() => document.documentElement.dataset.side), undefined)
    for (const name of ['Dia', 'Semana', 'Tarefas']) {
      await tab(name).click()
      const page_ = page.locator('.page').filter({ visible: true })
      for (const scroll of [0, 300]) {
        await page.evaluate((y) => scrollTo(0, y), scroll)
        const box = await page_.locator('.sync-note').boundingBox()
        assert.ok(box.x + box.width <= 530 && box.y >= 0 && box.y + box.height <= 90, `ao alto, ${name}: ${JSON.stringify(box)}`)
        // O iOS fica com os toques na faixa da hora: não pode lá haver nada que se toque
        const touchable = await page.evaluate(() => {
          const found = new Set()
          for (let x = 5; x < innerWidth; x += 15) for (let y = 3; y < 82; y += 6) {
            const hit = document.elementFromPoint(x, y)?.closest('button, input, label, a')
            if (hit) found.add(hit.ariaLabel || hit.textContent)
          }
          return [...found]
        })
        assert.deepEqual(touchable, [], `ao alto, ${name}: por baixo da faixa da hora`)
      }
      await page.evaluate(() => scrollTo(0, 0))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `ao alto, ${name}: sai do ecrã`)
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `ao alto, ${name}: scroll sem necessidade`)
      const capsule = await page.locator('.tab-group').boundingBox()
      const gap = TALL.height - capsule.y - capsule.height
      assert.ok(gap >= 13 && gap <= 22, `ao alto, ${name}: a barra fica a ${gap} do fundo`)
      assert.equal(await page.locator('.refresh').filter({ visible: true }).count(), 1, `ao alto, ${name}: falta o botão Atualizar`)
      if (shots) await page.screenshot({ path: `${shots}/duo-ao-alto-${name.replace(' ', '-')}-${colorScheme}.png` })
    }
    // Ao voltar do Google, o iOS mede o ecrã com menos 82: a página pede-lhe que meça outra vez, uma só vez, e repõe a etiqueta
    const contents = await page.evaluate(async () => {
      const meta = document.querySelector('meta[name=viewport]')
      const seen = [meta.content]
      const observer = new MutationObserver(() => seen.push(meta.content))
      observer.observe(meta, { attributes: true })
      const wait = () => new Promise((done) => setTimeout(done, 1300))
      dispatchEvent(new Event('pageshow'))
      await wait()
      const whenFine = seen.length
      const real = Object.getOwnPropertyDescriptor(window, 'innerHeight')
      Object.defineProperty(window, 'innerHeight', { value: 869, configurable: true })
      dispatchEvent(new Event('pageshow'))
      await wait()
      Object.defineProperty(window, 'innerHeight', real)
      observer.disconnect()
      return { whenFine, seen }
    })
    assert.equal(contents.whenFine, 1, 'com a altura certa, não se mexe na etiqueta')
    assert.equal(contents.seen.length, 3)
    assert.equal(contents.seen[2], contents.seen[0])
    await tab('Definições').click()
    assert.ok((await page.locator('dialog').boundingBox()).y >= 82)
    await page.getByRole('button', { name: 'Fechar' }).click()

    // Voltar com uma janela aberta: espera enquanto se escreve e corrige depois de ela fechar
    await page.evaluate(() => {
      const meta = document.querySelector('meta[name=viewport]')
      window.seen = []
      window.original = meta.content
      window.realHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
      window.watcher = new MutationObserver(() => {
        window.seen.push(meta.content)
        Object.defineProperty(window, 'innerHeight', window.realHeight)
      })
      window.watcher.observe(meta, { attributes: true })
      window.shrink = () => Object.defineProperty(window, 'innerHeight', { value: 869, configurable: true })
    })
    const seen = () => page.evaluate(() => window.seen.splice(0))
    const healed82 = (list, name) => {
      assert.equal(list.length, 2, `${name}: ${JSON.stringify(list)}`)
      assert.ok(!list[0].includes('viewport-fit') && list[1].includes('viewport-fit'), name)
    }
    await tab('Dia').click()
    await page.locator('.day .block', { hasText: 'Ligar' }).first().click()
    await page.locator('dialog input[type=text], dialog textarea').first().focus()
    await page.evaluate(() => { window.shrink(); dispatchEvent(new Event('pageshow')) })
    await page.waitForTimeout(2500)
    assert.deepEqual(await seen(), [], 'a escrever, não se mexe na etiqueta')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.waitForTimeout(2500)
    healed82(await seen(), 'depois de fechar a janela')
    // Janela aberta sem se estar a escrever: corrige logo
    await tab('Definições').click()
    await page.evaluate(() => { document.activeElement.blur(); window.shrink(); dispatchEvent(new Event('pageshow')) })
    await page.waitForTimeout(1400)
    healed82(await seen(), 'com a janela aberta')
    await page.getByRole('button', { name: 'Fechar' }).click()
    // O defeito aparece já depois da primeira medida
    await page.evaluate(() => dispatchEvent(new Event('pageshow')))
    await page.waitForTimeout(1400)
    await page.evaluate(() => window.shrink())
    await page.waitForTimeout(2800)
    healed82(await seen(), 'defeito tardio')
    await page.evaluate(() => window.watcher.disconnect())

    // Arrastar com o dedo as que estão por planear, no dia e na semana
    const finger = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ x: point[0], y: point[1] }] : [] })
    const middle = async (locator) => {
      const b = await locator.boundingBox()
      return [b.x + b.width / 2, b.y + b.height / 2]
    }
    const drag = async (from, to, name) => {
      const [a, b] = [await middle(from), await middle(to)]
      await finger('touchStart', a)
      await page.waitForTimeout(400)
      for (let i = 1; i <= 6; i++) await finger('touchMove', a.map((v, k) => v + ((b[k] - v) * i) / 6))
      if (shots && name) await page.screenshot({ path: `${shots}/duo-arrastar-${name}-${colorScheme}.png` })
      await finger('touchEnd')
      await page.waitForTimeout(150)
    }
    const waiting = page.locator('.tray:visible .block', { hasText: 'Renovar' })
    await tab('Dia').click()
    const halves = page.locator('.day [data-drop]')
    await drag(waiting, halves.nth(0), 'dia')
    const renew = (half) => halves.nth(half).locator('.body', { hasText: 'Renovar' })
    await drag(renew(0), halves.nth(1))
    await renew(1).waitFor()
    await drag(renew(1), page.locator('.day .tray .lists'))
    await waiting.waitFor()
    await tab('Semana').click()
    await drag(waiting, page.locator('[data-drop="2027-01-01-0"]'), 'semana')
    await drag(page.locator('[data-drop="2027-01-01-0"] .block', { hasText: 'Renovar' }), page.locator('.week-page .tray .lists'))
    await waiting.waitFor()
    // O calendário faz as vezes do mês, que está na faixa
    await page.locator('.week-page .pick-day input').fill('2027-01-13')
    await page.getByText('11 jan a 17 jan 2027').waitFor()
    await page.getByRole('button', { name: 'Voltar a esta semana' }).click()
    await tab('Dia').click()
    await page.locator('.day .week button').nth(2).click()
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
