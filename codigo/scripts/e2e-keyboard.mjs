// Janelas com o teclado aberto, em todos os ecrãs e orientações. O Chrome não tem teclado: finge-se o visualViewport do iOS.
// Uso: npm run build && node scripts/e2e-keyboard.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
await preview({ preview: { port: 4191 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
// Largura, altura, áreas reservadas e altura do teclado com a barra por cima dele (no Duo ao alto, medida na captura do Bruno)
const SIZES = {
  'duo-fechado': [466, 678, COLUMN, 380],
  'duo-deitado-fechado': [678, 466, { top: 84, right: 0, bottom: 21, left: 0 }, 260],
  'duo-aberto': [951, 669, COLUMN, 400],
  'duo-alto': [669, 951, { top: 82, right: 0, bottom: 34, left: 0 }, 424],
  iphone: [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }, 390],
  'iphone-deitado': [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }, 220],
  pequeno: [375, 667, { top: 20, right: 0, bottom: 0, left: 0 }, 305],
  ipad: [820, 1180, { top: 24, right: 0, bottom: 20, left: 0 }, 420],
  'ipad-deitado': [1180, 820, { top: 24, right: 0, bottom: 20, left: 0 }, 510],
}

try {
  for (const [name, [width, height, insets, keyboard]] of Object.entries(SIZES)) {
    const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: { width, height }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
    await page.addInitScript(() => {
      const view = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 })
      Object.defineProperty(window, 'visualViewport', { value: view })
      window.keyboard = (size, offsetTop = 0) => {
        Object.assign(view, { height: innerHeight - size, offsetTop })
        view.dispatchEvent(new Event('resize'))
      }
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    await page.goto('http://localhost:4191/BeSoGood/')
    const dialog = page.locator('dialog')
    const button = (label) => page.getByRole('button', { name: label, exact: true }).filter({ visible: true }).first()
    const settle = () => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)).then(() => new Promise(requestAnimationFrame)))
    const box = async (locator) => { const b = await locator.boundingBox(); return { top: b.y, bottom: b.y + b.height, middle: b.y + b.height / 2 } }
    const inside = (b, top, bottom, what) => assert.ok(b.top >= top - 1 && b.bottom <= bottom + 1, `${name}: ${what} em ${b.top}-${b.bottom}, e vê-se ${top}-${bottom}`)
    const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 2, `${name}: ${what}, ${a} em vez de ${b}`)
    const centre = (insets.top + height - insets.bottom) / 2

    // Nova tarefa: centrada no ecrã e, com o teclado, na parte que se vê
    await page.locator('.add').filter({ visible: true }).first().click()
    await settle()
    const title = dialog.locator('.task-title')
    assert.ok(await title.evaluate((e) => e === document.activeElement))
    near((await box(dialog)).middle, centre, 'sem teclado, centrada')
    for (const pan of [0, Math.round(keyboard / 2), keyboard]) {
      await page.evaluate(([k, p]) => keyboard(k, p), [keyboard, pan])
      const [from, to] = [Math.max(pan, insets.top), pan + height - keyboard]
      inside(await box(dialog), from, to, 'janela')
      near((await box(dialog)).middle, (from + to) / 2, 'com teclado, centrada')
      await title.focus()
      await settle()
      inside(await box(title), from, to, 'título')
      // Ao passar para as notas, mesmo com várias linhas, também ficam à vista
      const notes = dialog.locator('textarea')
      await notes.focus()
      await settle()
      const seen = await box(notes)
      const frame = await box(dialog)
      inside(seen, frame.top, frame.bottom, 'notas')
    }
    await page.evaluate((k) => keyboard(k), keyboard)
    await title.focus()
    await settle()
    if (shots) {
      // Uma faixa no lugar do teclado, só para a imagem
      await dialog.evaluate((d, k) => d.insertAdjacentHTML('beforeend', `<div id="teclado" style="position:fixed;inset:auto 0 0;height:${k}px;background:#666c;z-index:9"></div>`), keyboard)
      await page.screenshot({ path: `${shots}/teclado-${name}.png` })
      await page.evaluate(() => document.getElementById('teclado').remove())
    }
    // Ao fechar o teclado, volta ao centro, mesmo com os 24 pontos que o iOS 26 deixa a menos
    await page.evaluate(() => keyboard(24, 24))
    near((await box(dialog)).middle, centre, 'depois do teclado, centrada')
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('dialog input, dialog textarea')].every((e) => parseFloat(getComputedStyle(e).fontSize) >= 16 || e.type === 'radio')), `${name}: letra que faz o iOS ampliar`)
    await dialog.getByRole('button', { name: 'Fechar' }).click()

    // Pesquisa: o campo e a janela toda por cima do teclado
    await button('Pesquisar').click()
    await settle()
    await page.evaluate((k) => keyboard(k), keyboard)
    inside(await box(dialog), insets.top, height - keyboard, 'pesquisa')
    inside(await box(dialog.locator('input')), insets.top, height - keyboard, 'campo da pesquisa')
    await page.evaluate(() => keyboard(0))
    await dialog.getByRole('button', { name: 'Fechar' }).click()

    // Definições: os campos da sincronização
    await button('Definições').click()
    await settle()
    const fields = dialog.locator('.field input')
    if (!(await fields.count())) await dialog.getByRole('button', { name: /sincroniza/i }).first().click()
    assert.ok(await fields.count())
    await page.evaluate((k) => keyboard(k), keyboard)
    for (const field of await fields.all()) {
      await field.evaluate((e) => e.focus({ preventScroll: true }))
      await settle()
      inside(await box(dialog), insets.top, height - keyboard, 'definições')
      const frame = await box(dialog)
      inside(await box(field), frame.top, frame.bottom, 'campo das definições')
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
  console.log('Teclado certo')
} finally {
  await browser.close()
}
process.exit(0)
