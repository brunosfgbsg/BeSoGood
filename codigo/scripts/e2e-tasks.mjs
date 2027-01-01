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
    const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: { width: 466, height: 678 }, colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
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
    await page.getByRole('button', { name: 'Fechar' }).click()

    // Cores na semana e nas listas
    await tab('Semana').click()
    const status = (scope, title) => page.locator(`${scope}:visible`, { hasText: title }).first().getAttribute('data-status')
    const expected = { 'Preparar a reunião': 'done', 'Rever o relatório anual': 'late', 'Orçamento da obra': 'now', 'Visita à obra': 'next' }
    for (const [title, value] of Object.entries(expected)) assert.equal(await status('.block', title), value, title)
    await shot('semana')
    await tab('Dia').click()
    await shot('dia')
    await tab('Tarefas').click()
    // Dois separadores, por data limite; a marca diz quais têm bloco
    const names = () => page.locator('.list-page .title').allTextContents()
    const list = (name) => page.locator('.list-page').getByRole('button', { name })
    assert.deepEqual(await names(), ['Rever o relatório anual'])
    await shot('por-fazer')
    await list(/^Em aberto/).click()
    assert.deepEqual(await names(), ['Renovar o seguro', 'Rever o relatório anual', 'Orçamento da obra', 'Visita à obra'])
    assert.deepEqual(await page.locator('.list-page .slot-mark[data-free]').allTextContents(), ['Sem bloco'])
    await shot('tarefas')

    // Concluir com o visto: sai da lista, vai para as concluídas e fica na agenda
    await page.locator('.list-page').getByRole('checkbox', { name: 'Feita: Orçamento da obra' }).click()
    await page.locator('.list-page .task', { hasText: 'Orçamento da obra' }).waitFor({ state: 'detached' })
    assert.equal(await page.locator('.list-page .task').count(), 3)
    await page.getByRole('button', { name: /^Concluídas/ }).click()
    assert.equal(await page.locator('.list-page .task').count(), 2)
    await shot('concluidas')
    await tab('Dia').click()
    assert.equal(await status('.day .task', 'Orçamento da obra'), 'done')
    await page.locator('.day').getByRole('checkbox', { name: 'Feita: Orçamento da obra' }).click()
    await page.locator('.day .task[data-status=now]').first().waitFor()

    // Com a janela aberta, o que está por trás não desliza
    await tab('Dia').click()
    await page.setViewportSize({ width: 466, height: 420 })
    await page.evaluate(() => scrollTo(0, 60))
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => scrollY)
    assert.ok(before > 0)
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    await page.getByRole('dialog', { name: 'Editar tarefa' }).waitFor()
    const dialog = await page.locator('dialog').boundingBox()
    assert.ok(await blocked(200, dialog.y - 4, 2) || dialog.y < 12)
    assert.ok(await blocked(430, 300, 100), 'ao lado da janela')
    await swipe(200, 380, 120)
    assert.equal(await page.locator('dialog').evaluate((d) => d.scrollHeight - d.clientHeight), 0, 'a janela cabe toda')
    await swipe(200, 380, 60)
    await swipe(200, 380, 60)
    assert.equal(await page.evaluate(() => scrollY), before, 'a agenda não se mexeu')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await tab('Definições').click()
    await swipe(200, 350, 120)
    assert.ok(await page.locator('dialog').evaluate((d) => d.scrollTop) > 0, 'as definições deslizam')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.setViewportSize({ width: 466, height: 678 })

    // Tocar fora: sem mudanças fecha; com mudanças guarda
    const outside = async () => {
      await page.touchscreen.tap(430, 300)
      await page.locator('dialog').waitFor({ state: 'detached' })
    }
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    await outside()
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    await page.getByLabel('O que há para fazer').fill('Outro nome')
    await outside()
    await page.locator('.day .body', { hasText: 'Outro nome' }).first().waitFor()
    await page.locator('.day .body', { hasText: 'Outro nome' }).first().click()
    await page.getByLabel('O que há para fazer').fill('Orçamento da obra')
    await outside()
    assert.equal(await page.locator('.toast').count(), 0)
    await page.locator('.day .body', { hasText: 'Orçamento da obra' }).first().waitFor()
    await page.locator('.half .add').first().click()
    await outside()
    await page.locator('.half .add').first().click()
    await page.getByLabel('Notas').fill('Sem título')
    await page.touchscreen.tap(430, 300)
    await page.waitForTimeout(200)
    assert.equal(await page.getByLabel('Notas').inputValue(), 'Sem título', 'não perde as notas')
    await page.getByLabel('O que há para fazer').fill('Criada ao tocar fora')
    await outside()
    await page.locator('.day .body', { hasText: 'Criada ao tocar fora' }).waitFor()
    await page.locator('.day .body', { hasText: 'Criada ao tocar fora' }).click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByRole('group', { name: 'Apagar' }).getByRole('button', { name: 'Apagar' }).click()
    await page.locator('.day .body', { hasText: 'Criada ao tocar fora' }).waitFor({ state: 'detached' })

    // Prioridade e duplicar
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Prioridade/ }).click()
    await shot('prioridade')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.locator('.day .task[data-priority="3"]', { hasText: '!!!Orçamento' }).first().waitFor()
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    await page.getByRole('button', { name: 'Duplicar' }).click()
    await page.getByLabel('O que há para fazer').fill('Cópia da obra')
    await page.getByRole('button', { name: 'Guardar cópia' }).click()
    await page.locator('.day .task[data-priority="3"]', { hasText: 'Cópia da obra' }).first().waitFor()
    await page.locator('.day .task[data-priority="3"]', { hasText: 'Orçamento da obra' }).first().waitFor()
    await shot('dia-prioridade')
    await page.locator('.day .body', { hasText: 'Cópia da obra' }).first().click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByRole('group', { name: 'Apagar' }).getByRole('button', { name: 'Apagar' }).click()

    // Acumular para o presente: ligar, abrir sem mudar, concluir, desligar
    const accumulate = async () => {
      await tab('Definições').click()
      await page.getByRole('switch', { name: 'Acumular para o presente' }).click()
      await shot('acumular')
      await page.getByRole('button', { name: 'Fechar' }).click()
    }
    const at = (day, half, title) => page.locator(`.week-page [data-drop="2026-12-${day}-${half}"] .block`, { hasText: title })
    await tab('Semana').click()
    await at(28, 1, 'Rever').waitFor()
    await accumulate()
    await at(30, 0, 'Rever').waitFor()
    assert.equal(await at(30, 0, 'Rever').getAttribute('data-status'), 'now')
    assert.equal(await at(28, 1, 'Rever').count(), 0)
    await shot('semana-acumular')
    await at(30, 0, 'Rever').click()
    await page.getByText('Avançou de ter, 29 dez, manhã.').waitFor()
    await shot('janela-acumular')
    await page.getByLabel('Notas').fill('Nota nova')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    await at(30, 0, 'Rever').click()
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.locator('.week-page [data-drop="2026-12-30-0"] .block[data-status=done]', { hasText: 'Rever' }).waitFor()
    await page.reload()
    await page.locator('.week-page [data-drop="2026-12-30-0"] .block[data-status=done]', { hasText: 'Rever' }).waitFor()
    await accumulate()
    // Sem o modo, continua onde foi concluída; ao reabrir, volta ao último bloco em que esteve
    const doneAt = (day, half) => page.locator(`.week-page [data-drop="2026-12-${day}-${half}"] .block[data-status=done]`, { hasText: 'Rever' })
    await doneAt(30, 0).waitFor()
    assert.equal(await at(28, 1, 'Rever').count(), 0)
    await doneAt(30, 0).click()
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    // O dia inteiro é um só bloco, na célula da manhã
    await page.locator('.week-page [data-drop="2026-12-29-0"] .block[data-position=whole]', { hasText: 'Rever' }).waitFor()
    // Ligar e desligar: avança para o bloco atual e volta ao anterior
    await accumulate()
    await at(30, 0, 'Rever').waitFor()
    // Depois de concluir, reabrir e trocar de modo, continua a dizer de onde a pessoa a pôs
    await at(30, 0, 'Rever').click()
    await page.getByText('Avançou de ter, 29 dez, manhã.').waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()
    await accumulate()
    await at(29, 0, 'Rever').waitFor()
    assert.equal(await at(30, 0, 'Rever').count(), 0)
    // Concluída com o modo desligado, fica no bloco que já passou, e continua lá ao voltar a ligar
    await at(29, 0, 'Rever').click()
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await doneAt(29, 1).waitFor()
    await accumulate()
    await doneAt(29, 1).waitFor()
    // Uma concluída muda-se à mão nos dois modos, e fica onde se puser
    const setDay = async (from, half, day) => {
      await doneAt(from, half).click()
      await page.getByLabel('Dia em que a faço').fill(`2026-12-${day}`)
      await page.getByRole('button', { name: 'Guardar' }).click()
      await doneAt(day, half).waitFor()
    }
    await setDay(29, 1, 28)
    await accumulate()
    await doneAt(28, 1).waitFor()
    await setDay(28, 1, 29)
    await accumulate()
    await doneAt(29, 1).click()
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    // A última parte fica no bloco atual, e a outra logo antes. Mudada à mão já concluída, conta esse bloco
    await at(30, 0, 'Rever').waitFor()
    await at(30, 0, 'Rever').locator('.meta', { hasText: 'Desde 29 dez' }).waitFor({ state: 'attached' })
    await at(29, 1, 'Rever').waitFor()
    // Arrastar ou mudar o dia de uma que avançou escolhe um bloco novo, que fica
    await at(30, 0, 'Rever').click()
    await page.getByLabel('Dia em que a faço').fill('2026-12-31')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await at(31, 1, 'Rever').waitFor()
    await accumulate()
    await at(31, 1, 'Rever').waitFor()
    assert.equal(await at(28, 1, 'Rever').count(), 0)
    await tab('Dia').click()

    // Criar sem bloco no telemóvel, e levar da lista para a semana com o dedo
    await tab('Tarefas').click()
    await page.getByRole('button', { name: 'Nova Tarefa' }).filter({ visible: true }).click()
    await page.getByLabel('O que há para fazer').fill('Comprar tinta')
    await shot('nova-sem-bloco')
    await page.getByRole('button', { name: 'Guardar' }).click()
    const paint = page.locator('.list-page .body', { hasText: 'Comprar tinta' })
    const lift = async (to, name) => {
      const box = await paint.boundingBox()
      const from = [box.x + 90, box.y + box.height / 2]
      const finger = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] })
      await finger('touchStart', from)
      await page.waitForTimeout(450)
      await page.locator('.cover[data-lifting] .week-page').waitFor()
      const target = to ? await page.locator(to).boundingBox() : { x: 100, y: 40, width: 0, height: 0 }
      const end = [target.x + target.width / 2, target.y + target.height / 2]
      for (let i = 1; i <= 6; i++) await finger('touchMove', from.map((v, k) => v + ((end[k] - v) * i) / 6))
      if (name) await shot(name)
      await finger('touchEnd')
    }
    await lift(null)
    await paint.waitFor()
    await lift('.week-page [data-drop="2027-01-01-1"]', 'levar')
    await page.locator('.week-page [data-drop="2027-01-01-1"] .block', { hasText: 'Comprar tinta' }).waitFor()
    await page.locator('.week-page [data-drop="2027-01-01-1"] .block', { hasText: 'Comprar tinta' }).click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByRole('group', { name: 'Apagar' }).getByRole('button', { name: 'Apagar' }).click()
    await tab('Dia').click()

    // Concluir e apagar na janela, sem deslizar
    await page.evaluate(() => scrollTo(0, 0))
    await page.locator('.day .body', { hasText: 'Orçamento' }).first().click()
    const button = await page.getByRole('button', { name: 'Apagar' }).boundingBox()
    assert.ok(button.y + button.height < 678, 'apagar está à vista')
    await shot('janela')
    // O visto só se grava com o resto: fechar no × deixa tudo como estava, tocar fora guarda
    const tick = page.locator('dialog .tick')
    const reopen = (title) => page.locator('.day .body', { hasText: title }).first().click()
    await tick.click()
    assert.equal(await tick.getAttribute('aria-checked'), 'true')
    await page.waitForTimeout(250)
    await shot('janela-concluida')
    await page.getByRole('button', { name: 'Fechar' }).click()
    assert.equal(await status('.day .task', 'Orçamento'), 'now')
    for (const expected of ['done', 'now']) {
      await reopen('Orçamento')
      await tick.click()
      await page.mouse.click(5, 5)
      await page.locator('dialog').waitFor({ state: 'detached' })
      await page.locator(`.day .task[data-status=${expected}]`, { hasText: 'Orçamento' }).first().waitFor()
    }
    await reopen('Orçamento')
    await page.getByLabel('O que há para fazer').fill('Orçamento final')
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    assert.equal(await status('.day .task', 'Orçamento final'), 'done')
    await page.locator('.day .body', { hasText: 'Orçamento final' }).first().click()
    await page.locator('dialog .tick').click()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    assert.equal(await status('.day .task', 'Orçamento final'), 'now')
    await page.locator('.day .body', { hasText: 'Orçamento final' }).first().click()
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByRole('group', { name: 'Apagar' }).getByRole('button', { name: 'Apagar' }).click()
    await page.locator('.task', { hasText: 'Orçamento final' }).first().waitFor({ state: 'detached' })
    assert.equal(await page.locator('.task', { hasText: 'Orçamento final' }).count(), 0)
    await page.reload()
    assert.equal(await page.locator('.task', { hasText: 'Orçamento final' }).count(), 0)
    await context.close()
  }
  // Mac: o que ficou por fazer continua na lista e muda de bloco ao arrastar
  const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.setFixedTime(new Date('2027-01-06T10:00:00Z'))
  await page.goto('http://localhost:4185/BeSoGood/')
  await page.getByRole('button', { name: 'Definições' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.getByText('5 tarefas importadas').waitFor()
  await page.keyboard.press('Escape')
  const drag = async (from, to) => {
    const [a, b] = [await from.boundingBox(), await to.boundingBox()]
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 })
    await page.mouse.up()
  }
  await page.getByRole('button', { name: 'Semana', exact: true }).click()
  const tray = page.locator('.week-page .tray .block')
  assert.deepEqual(await tray.locator('.title').allTextContents(), ['Rever o relatório anual', 'Orçamento da obra', 'Visita à obra'])
  if (shots) await page.screenshot({ path: `${shots}/t-mac-semana.png` })
  await drag(tray.filter({ hasText: 'Rever' }), page.locator('.week-page [data-drop="2027-01-07-0"]'))
  await page.locator('.week-page .block[data-status=next]', { hasText: 'Rever' }).waitFor()
  assert.equal(await tray.count(), 2)
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  assert.equal(await page.locator('.week-page .grid .block', { hasText: 'Rever' }).count(), 0, 'já não está no bloco antigo')
  // Largar de volta na lista não tira o bloco a quem já lá estava
  await drag(tray.filter({ hasText: 'Visita' }), page.locator('.week-page .tray .lists'))
  await page.locator('.week-page .grid .block', { hasText: 'Visita' }).waitFor()
  await page.getByRole('button', { name: 'Voltar a esta semana' }).click()
  // Da lista ao lado para o dia
  await page.getByRole('button', { name: 'Dia', exact: true }).click()
  await page.locator('.list-page').getByRole('button', { name: /^Em aberto/ }).click()
  const row = page.locator('.list-page .body', { hasText: 'Visita' })
  assert.match(await row.textContent(), /31 dez/)
  await drag(row, page.locator('.day [data-drop="2027-01-06-1"]'))
  await page.locator('.day [data-drop="2027-01-06-1"] .task', { hasText: 'Visita' }).waitFor()
  await page.locator('.list-page .task[data-status=next]', { hasText: 'Visita' }).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/t-mac-dia.png` })
  await context.close()
  assert.deepEqual(errors, [])
  console.log('Tarefas certas')
} finally {
  await browser.close()
}
process.exit(0)
