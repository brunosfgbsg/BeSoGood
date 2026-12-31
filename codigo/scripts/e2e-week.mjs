// Vista da semana e arrastar, com rato e com o dedo. Uso: npm run build && node scripts/e2e-week.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
await preview({ preview: { port: 4182 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const errors = []

const task = (title, start, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const at = (day, half) => ({ day: `2026-12-${day}`, half })
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a reunião com o cliente', at(28, 0), 1, { done: true }),
  task('Rever o relatório anual', at(28, 1), 4, { deadline: '2026-12-30' }),
  task('Ligar ao contabilista', at(29, 0)),
  task('Orçamento da obra', at(31, 0), 2, { deadline: '2026-12-31' }),
  task('Renovar o seguro', null, 1, { deadline: '2027-01-15' }),
  task('Arrumar fotografias', null, 2),
] })

async function open(options, name) {
  const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.clock.setFixedTime(new Date('2026-12-29T10:00:00Z'))
  await page.goto('http://localhost:4182/BeSoGood/')
  await page.getByRole('button', { name: 'Definições' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.getByText('6 tarefas importadas').waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await page.getByRole('button', { name: 'Semana', exact: true }).filter({ visible: true }).click()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(wide <= 0, `${name}: sai ${wide}px do ecrã`)
  if (shots) await page.screenshot({ path: `${shots}/w-${name}.png` })
  return { context, page }
}
const cell = (page, day, half) => page.locator(`.week-page [data-drop="${day.length > 2 ? day : `2026-12-${day}`}-${half}"]`)
const block = (page, where, title) => where.locator('.block', { hasText: title })
const center = async (locator) => {
  const b = await locator.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}

try {
  // Mac, com o rato
  const { page } = await open({ viewport: { width: 1440, height: 900 } }, 'mac')
  assert.equal(await cell(page, '29', 0).locator('.block').count(), 2)
  // «Tarde» está mesmo ao lado das tardes
  const [, label] = await center(page.locator('.hours span').last())
  const box = await cell(page, '30', 1).boundingBox()
  assert.ok(label > box.y && label < box.y + box.height, 'as horas alinham com as metades')
  const drag = async (from, to) => {
    await page.mouse.move(...await center(from))
    await page.mouse.down()
    await page.mouse.move(...await center(to), { steps: 6 })
    await page.mouse.up()
  }
  await drag(block(page, cell(page, '29', 0), 'Ligar'), cell(page, '30', 1))
  await block(page, cell(page, '30', 1), 'Ligar').waitFor()
  assert.equal(await page.locator('.toast').count(), 0, 'sem avisos')
  assert.equal(await page.locator('dialog').count(), 0, 'arrastar não abre a tarefa')
  await drag(block(page, cell(page, '30', 1), 'Ligar'), cell(page, '29', 0))
  await block(page, cell(page, '29', 0), 'Ligar').waitFor()

  // Da lista para um dia, e de volta
  await drag(page.locator('.week-page .tray .block', { hasText: 'Renovar' }), cell(page, '30', 1))
  await block(page, cell(page, '30', 1), 'Renovar').waitFor()
  await drag(block(page, cell(page, '30', 1), 'Renovar'), page.locator('.week-page .tray .lists'))
  await page.locator('.week-page .tray .block', { hasText: 'Renovar' }).waitFor()

  // Tocar continua a abrir; tocar num meio dia vazio escreve lá
  await block(page, cell(page, '29', 0), 'Ligar').click()
  await page.getByRole('dialog', { name: 'Editar tarefa' }).waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await cell(page, '2027-01-01', 1).locator('.fill').click()
  assert.equal(await page.getByLabel('Dia em que a faço').inputValue(), '2027-01-01')
  assert.ok(await page.getByRole('radio', { name: /Tarde/ }).isChecked())
  // Num bloco, a data limite é por defeito o dia em que ele acaba, até se escolher ou apagar à mão
  const limit = (p = page) => p.getByLabel('Data limite', { exact: true })
  assert.equal(await limit().inputValue(), '2027-01-01')
  await page.getByRole('button', { name: 'Mais meio dia' }).click()
  assert.equal(await limit().inputValue(), '2027-01-04')
  await page.getByRole('button', { name: 'Deixar sem bloco' }).click()
  assert.equal(await limit().inputValue(), '')
  await page.getByLabel('Dia em que a faço').fill('2027-01-06')
  assert.equal(await limit().inputValue(), '2027-01-07')
  await page.getByRole('button', { name: 'Tirar a data limite' }).click()
  await page.getByLabel('Dia em que a faço').fill('2026-12-31')
  assert.equal(await limit().inputValue(), '')
  await page.getByLabel('O que há para fazer').fill('Sem prazo')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  // A arrastar é igual: a que não tinha data limite fica com a do bloco, que muda com ela
  const limitOf = async (where, title) => {
    await block(page, where, title).click()
    const value = await limit().inputValue()
    await page.getByRole('button', { name: 'Fechar' }).click()
    return value
  }
  const tray = page.locator('.week-page .tray')
  await drag(block(page, tray, 'Arrumar'), cell(page, '30', 1))
  assert.equal(await limitOf(cell(page, '30', 1), 'Arrumar'), '2026-12-31')
  await drag(block(page, cell(page, '30', 1), 'Arrumar'), cell(page, '29', 1))
  assert.equal(await limitOf(cell(page, '29', 1), 'Arrumar'), '2026-12-30')
  await drag(block(page, cell(page, '29', 1), 'Arrumar'), tray.locator('.lists'))
  assert.equal(await limitOf(tray, 'Arrumar'), '')
  await drag(block(page, tray, 'Renovar'), cell(page, '30', 1))
  assert.equal(await limitOf(cell(page, '30', 1), 'Renovar'), '2027-01-15')

  // Uma concluída também se arrasta, com o modo acumular desligado e ligado, e não sai de lá sozinha
  const finished = 'Preparar a reunião'
  for (const [from, to] of [[['28', 0], ['29', 1]], [['29', 1], ['28', 1]]]) {
    await drag(block(page, cell(page, ...from), finished), cell(page, ...to))
    await block(page, cell(page, ...to), finished).waitFor()
    await page.getByRole('button', { name: 'Definições' }).click()
    await page.getByRole('switch', { name: 'Acumular para o presente' }).click()
    await page.getByRole('button', { name: 'Fechar' }).click()
    assert.equal(await block(page, cell(page, ...to), finished).getAttribute('data-status'), 'done')
  }

  // A acumular, uma por concluir não vai para um bloco que já passou, e nada se grava
  await page.getByRole('button', { name: 'Definições' }).click()
  await page.getByRole('switch', { name: 'Acumular para o presente' }).click()
  await page.getByRole('button', { name: 'Fechar' }).click()
  const stored = () => page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('agenda-tarefas')
    open.onsuccess = () => {
      const db = open.result
      const all = db.transaction([...db.objectStoreNames]).objectStore('tasks').getAll()
      all.onsuccess = () => { db.close(); resolve(JSON.stringify(all.result)) }
    }
  }))
  const before = await stored()
  assert.ok(before.includes('Ligar'))
  await drag(block(page, cell(page, '29', 0), 'Ligar'), cell(page, '28', 1))
  await page.waitForTimeout(200)
  if (shots) await page.screenshot({ path: `${shots}/w-recusada.png` })
  assert.equal(await stored(), before)
  assert.equal(await page.locator('.toast').count(), 0)
  await block(page, cell(page, '29', 0), 'Ligar').click()
  await page.getByLabel('Dia em que a faço').fill('2026-12-28')
  await page.getByText('Esse bloco já passou.').waitFor()
  if (shots) await page.screenshot({ path: `${shots}/w-recusada-janela.png` })
  assert.ok(await page.getByRole('button', { name: 'Guardar' }).isDisabled())
  assert.ok(await page.getByRole('button', { name: 'Concluir' }).isDisabled())
  await page.mouse.click(5, 5)
  await page.getByText('Esse bloco já passou.').waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  assert.equal(await stored(), before)
  // Às 15:00, escolher hoje dá a tarde
  await page.clock.setFixedTime(new Date('2026-12-29T15:00:00Z'))
  await page.reload()
  await tray.getByRole('button', { name: /^Em aberto/ }).click()
  await block(page, tray, 'Arrumar').click()
  await page.getByRole('button', { name: 'Menos meio dia' }).click()
  await page.getByLabel('Dia em que a faço').fill('2026-12-29')
  assert.ok(await page.getByRole('radio', { name: /Tarde/ }).isChecked())
  await page.getByRole('radio', { name: /Manhã/ }).check({ force: true })
  await page.getByText('Esse bloco já passou.').waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  // Os feriados têm a cor do fim de semana
  assert.equal(await page.getByRole('group', { name: 'Sexta-feira, 1 de janeiro' }).getAttribute('data-weekend'), 'true')
  await page.clock.setFixedTime(new Date('2026-12-29T10:00:00Z'))

  // Reabre na semana, e os dias abrem a página do dia
  await page.reload()
  await page.getByRole('button', { name: 'Semana seguinte' }).click()
  await page.getByRole('button', { name: 'Voltar a esta semana' }).click()
  await page.getByRole('button', { name: 'Abrir Quinta-feira, 31 de dezembro' }).click()
  await page.locator('.day h1', { hasText: 'Quinta-feira' }).waitFor()

  // iPad, com o dedo
  const pad = await open({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, colorScheme: 'dark' }, 'ipad')
  const cdp = await pad.context.newCDPSession(pad.page)
  const finger = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ x: point[0], y: point[1] }] : [] })
  const from = await center(block(pad.page, cell(pad.page, '29', 0), 'Ligar'))
  const to = await center(cell(pad.page, '30', 1))
  await finger('touchStart', from)
  await pad.page.waitForTimeout(450)
  for (let i = 1; i <= 6; i++) await finger('touchMove', from.map((v, k) => v + ((to[k] - v) * i) / 6))
  if (shots) await pad.page.screenshot({ path: `${shots}/w-ipad-arrastar.png` })
  await finger('touchEnd')
  await block(pad.page, cell(pad.page, '30', 1), 'Ligar').waitFor()
  await pad.page.getByText('Esta semana', { exact: true }).waitFor()

  await open({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, 'ipad-ao-alto')
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
  const phone = await open(iphone, 'iphone')
  // Em todos os ecrãs, os dias em colunas; o botão troca-os para linhas, e a escolha fica
  const layout = (page) => page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect()
    const [first, second] = [...document.querySelectorAll('.wday')].map(box)
    const labels = [...document.querySelectorAll('.hours span')].map(box)
    const [morning, afternoon] = [...document.querySelector('.wday').querySelectorAll('.cell')].map(box)
    const inside = (a, b, from, to) => (a[from] + a[to]) / 2 > b[from] && (a[from] + a[to]) / 2 < b[to]
    const columns = second.left > first.left && Math.abs(second.top - first.top) < 1
    const [from, to] = columns ? ['top', 'bottom'] : ['left', 'right']
    return { columns, aligned: inside(labels[0], morning, from, to) && inside(labels[1], afternoon, from, to) }
  })
  for (const [name, p] of [['mac', (await open({ viewport: { width: 1440, height: 900 } }, 'mac-2')).page], ['iphone', phone.page]]) {
    assert.deepEqual(await layout(p), { columns: true, aligned: true }, name)
    await p.getByRole('button', { name: 'Pôr os dias em linhas' }).click()
    assert.deepEqual(await layout(p), { columns: false, aligned: true }, name)
    if (shots) await p.screenshot({ path: `${shots}/w-${name}-linhas.png` })
    await p.reload()
    await p.locator('.wday').first().waitFor()
    assert.equal((await layout(p)).columns, false, `${name}: a escolha não ficou`)
    await p.getByRole('button', { name: 'Pôr os dias em colunas' }).click()
    assert.equal((await layout(p)).columns, true)
  }
  assert.deepEqual(errors, [])
  console.log('Semana certa')
} finally {
  await browser.close()
}
process.exit(0)
