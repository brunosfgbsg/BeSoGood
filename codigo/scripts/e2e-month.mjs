// Vista do mês, com um Google Calendar a fingir, e a mesma data em todas as vistas. Compila à parte, em dist-mes.
// Uso: CHROME=/caminho/do/chrome node scripts/e2e-month.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const shots = process.argv[2]
const outDir = 'dist-mes'
process.env.VITE_GOOGLE_CLIENT = 'cliente-de-teste'
await build({ logLevel: 'error', build: { outDir } })
assert.match(readFileSync(`${outDir}/index.html`, 'utf8'), /Content-Security-Policy" content="[^"]*script-src 'self' 'sha256-/)
await preview({ build: { outDir }, preview: { port: 4189 } })
const APP = 'http://localhost:4189/BeSoGood/'

const all = (summary, start, end) => ({ summary, start: { date: start }, end: { date: end } })
const at = (summary, day, from, to, extra) => ({ summary, start: { dateTime: `${day}T${from}:00Z` }, end: { dateTime: `${day}T${to}:00Z` }, ...extra })
const CALENDARS = [
  { id: 'feriados', summary: 'Feriados', accessRole: 'reader', backgroundColor: '#16a765' },
  { id: 'eu@exemplo.pt', summary: 'eu@exemplo.pt', summaryOverride: 'Pessoal', accessRole: 'owner', primary: true, backgroundColor: '#9fe1e7' },
  { id: 'trabalho', summary: 'Trabalho', accessRole: 'owner', backgroundColor: '#f83a22' },
  { id: 'casa', summary: 'Casa', accessRole: 'writer', backgroundColor: '#cd74e6' },
  { id: 'equipa', summary: 'Equipa', accessRole: 'reader', backgroundColor: '#fad165' },
  { id: 'direcao', summary: 'Direção', accessRole: 'freeBusyReader', backgroundColor: '#123abc' },
]
const EVENTS = {
  feriados: [all('Ano Novo', '2027-01-01', '2027-01-02')],
  'eu@exemplo.pt': [at('Dentista', '2026-12-29', '08:00', '08:45'), at('Ginásio', '2026-12-31', '16:00', '17:00'), at('Corrida', '2027-01-02', '10:00', '11:00'),
    at('Recusado', '2026-12-30', '09:00', '10:00', { attendees: [{ self: true, responseStatus: 'declined' }] })],
  trabalho: [at('Jantar da equipa', '2027-01-04', '19:00', '21:00'), at('Visita', '2027-01-04', '09:00', '10:00'), at('Formação', '2027-01-20', '09:00', '17:00'), at('Reunião de vendas', '2026-12-28', '09:30', '10:30'), at('Formação', '2026-12-29', '11:00', '16:00'), at('Cliente novo', '2026-12-30', '10:00', '11:00')],
  casa: [at('Jantar em casa', '2026-12-30', '19:30', '21:00'), at('Almoço de família', '2027-01-01', '13:00', '15:00'), at('Cinema', '2027-01-03', '15:00', '17:00')],
  equipa: [all('Férias da Ana', '2026-12-31', '2027-01-01'), at('Ponto de situação', '2026-12-29', '16:30', '17:00'), at('Revisão semanal', '2026-12-30', '11:30', '12:00')],
  direcao: [at(undefined, '2026-12-28', '15:00', '16:00'), at(undefined, '2026-12-30', '12:00', '13:00')],
}
const google = { answer: 'ok', asked: [], calls: 0, status: 200, broken: null, scope: null }
const task = (title, day, half, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start: day && { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a proposta', '2026-12-28', 0, 1, { done: true }), task('Encomendar material', '2026-12-28', 1),
  task('Enviar as faturas', '2026-12-29', 0, 1, { done: true }), task('Orçamento da obra', '2026-12-30', 0, 2, { priority: 3 }),
  task('Visita à obra', '2026-12-31', 0), task('Rever o contrato', '2026-12-31', 1), task('Renovar o seguro', null, 0, 1, { deadline: '2027-01-15' }),
  task('Fechar as contas', '2027-01-04', 0, 1, { priority: 3 }), task('Reunião de arranque', '2027-01-04', 0), task('Ligar à Ana', '2027-01-04', 1),
  task('Plano do ano', '2027-01-05', 0, 6, { deadline: '2027-01-08' }), task('Pagar a renda', '2027-01-04', 1, 1, { repeat: { every: 'month', until: null } }),
  task('Correr', '2026-12-29', 1, 1, { repeat: { every: 'week', until: null } }),
] })

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const problems = []
const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
const SIZES = {
  fechado: [{ width: 466, height: 678 }, COLUMN],
  aberto: [{ width: 951, height: 669 }, COLUMN],
  iphone: [{ width: 393, height: 852 }, { top: 59, right: 0, bottom: 34, left: 0 }],
  mac: [{ width: 1440, height: 900 }, { top: 0, right: 0, bottom: 0, left: 0 }],
  ipad: [{ width: 820, height: 1180 }, { top: 24, right: 0, bottom: 20, left: 0 }],
  alto: [{ width: 669, height: 951 }, { top: 82, right: 0, bottom: 34, left: 0 }],
}

async function open(colorScheme, size = 'fechado') {
  const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: SIZES[size][0], colorScheme, ...(size !== 'mac' && { hasTouch: true, isMobile: true }), deviceScaleFactor: 2 })
  await context.route('https://accounts.google.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams
    google.asked.push(query)
    // A conta errada: o Google mostra o erro na página dele e não volta à app
    if (google.answer === 'mismatch') return route.fulfill({ contentType: 'text/html', body: 'Error 403: client_user_mismatch' })
    const back = google.answer === 'ok'
      ? { access_token: 'chave-secreta', expires_in: '3599', scope: google.scope ?? query.get('scope'), state: query.get('state') }
      : { error: 'access_denied', state: query.get('state') }
    return route.fulfill({ status: 302, headers: { location: `${query.get('redirect_uri')}#${new URLSearchParams(back)}` } })
  })
  await context.route('https://www.googleapis.com/**', (route) => {
    google.calls++
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const url = new URL(route.request().url())
    const id = url.pathname.match(/calendars\/([^/]+)\/events/)?.[1]
    const calendar = id && decodeURIComponent(id)
    const status = calendar && calendar === google.broken ? 500 : google.status
    if (status !== 200) return route.fulfill({ status, headers: cors, json: {} })
    assert.equal(route.request().headers().authorization, 'Bearer chave-secreta')
    if (!calendar) {
      // Em duas páginas
      const second = url.searchParams.get('pageToken')
      return route.fulfill({ headers: cors, json: second ? { items: CALENDARS.slice(4) } : { items: CALENDARS.slice(0, 4), nextPageToken: 'b' } })
    }
    assert.equal(url.searchParams.getAll('eventTypes').includes('workingLocation'), false)
    return route.fulfill({ headers: cors, json: { items: EVENTS[calendar] } })
  })
  await context.route('https://oauth2.googleapis.com/revoke', (route) => {
    google.revoked = route.request().postData()
    return route.fulfill({ status: 200 })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => /Content Security Policy/.test(m.text()) && problems.push(m.text()))
  await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
  const cdp = await context.newCDPSession(page)
  const fold = async (name) => {
    await page.setViewportSize(SIZES[name][0])
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: SIZES[name][1] })
    await page.waitForTimeout(150)
  }
  await page.goto(APP)
  await fold(size)
  const tab = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true })
  await tab('Definições').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.getByText(/tarefas? importadas?$/).waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  return { context, page, tab, fold }
}

const titleOf = async (page) => (await page.locator('h1').filter({ visible: true }).first().innerText()).split('\n')[0].toLowerCase()

try {
  // A mesma data em todas as vistas, para os dois lados
  {
    const { context, page, tab } = await open('light', 'iphone')
    const number = () => page.locator('.number').innerText()
    for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Dia seguinte' }).click()
    assert.equal(await number(), '4')
    await tab('Semana').click()
    assert.equal(await titleOf(page), '4 jan a 10 jan 2027')
    assert.equal(await page.locator('.wday[data-chosen]').getAttribute('aria-label'), 'Segunda-feira, 4 de janeiro')
    await tab('Mês').click()
    assert.equal(await titleOf(page), 'janeiro')
    assert.equal(await page.locator('.month-day[data-chosen]').getAttribute('data-day'), '2027-01-04')
    await page.getByRole('button', { name: 'Mês seguinte' }).click()
    await tab('Semana').click()
    assert.equal(await titleOf(page), '1 fev a 7 fev 2027')
    await page.getByRole('button', { name: 'Semana seguinte' }).click()
    await tab('Dia').click()
    assert.equal(await number(), '11')
    // Recarregar não perde a data nem a vista; abrir de novo começa em hoje
    await tab('Mês').click()
    await page.reload()
    assert.equal(await titleOf(page), 'fevereiro')
    await page.getByRole('button', { name: 'Voltar a este mês' }).click()
    assert.equal(await titleOf(page), 'dezembro')
    await page.getByRole('button', { name: 'Mês seguinte' }).click()
    const again = await context.newPage()
    await again.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
    await again.goto(APP)
    await again.locator('.month-page').waitFor()
    assert.equal(await titleOf(again), 'dezembro')
    await context.close()
  }

  for (const [size, colorScheme] of [['fechado', 'light'], ['fechado', 'dark'], ['aberto', 'light'], ['alto', 'light'], ['iphone', 'light'], ['iphone', 'dark'], ['ipad', 'light'], ['mac', 'light'], ['mac', 'dark']]) {
    google.answer = 'ok'
    const { context, page, tab } = await open(colorScheme, size)
    const shot = (name) => shots && page.screenshot({ path: `${shots}/mes-${size}-${colorScheme}${name}.png` })
    const day = (d) => page.locator(`[data-day="${d}"]`)
    const lines = async (d) => (await day(d).locator('.line-item, .more').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
    await tab('Mês').click()
    await page.locator('.month-page .show-events').click()
    await page.getByRole('button', { name: 'Ligar ao Google Calendar' }).click()
    await page.locator('.line-event').first().waitFor()
    await page.getByRole('button', { name: 'Mês seguinte' }).click()
    await page.waitForTimeout(250)
    await shot('')

    const { overflow, wide } = await page.evaluate(() => ({ overflow: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth }))
    assert.ok(overflow <= 0, `${size}: scroll de ${overflow}`)
    assert.ok(wide <= 0, `${size}: sai ${wide} do ecrã`)
    const last = await page.locator('.month-grid').boundingBox()
    const bar = await page.locator('.tab-group').boundingBox()
    if (bar && !['fechado', 'aberto'].includes(size)) assert.ok(last.y + last.height <= bar.y, `${size}: a grelha passa por baixo dos separadores`)
    // Nada cortado a meio, e as semanas têm todas a mesma altura
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.month-items')].every((e) => e.scrollHeight <= e.clientHeight + 1)), `${size}: linhas cortadas`)
    const heights = await page.locator('.month-day').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().height)))
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 1, `${size}: semanas desiguais`)

    // 4 tarefas e 2 compromissos a 4 de janeiro: as tarefas ficam sempre à frente
    const seen = await lines('2027-01-04')
    console.log(size, colorScheme, seen)
    assert.match(seen[0], /Fechar as contas/)
    const firstEvent = seen.findIndex((t) => /Visita|Jantar/.test(t))
    if (firstEvent >= 0) assert.equal(firstEvent, 4)
    if (seen.length < 6) assert.match(seen.at(-1), /^\+\d$/)
    assert.match((await lines('2027-01-15'))[0], /Renovar o seguro/)
    assert.equal(await day('2027-01-15').locator('[data-limit]').count(), 1)
    assert.equal((await lines('2027-01-26')).length, 1)

    // Tocar no dia mostra tudo o que lá há
    await day('2027-01-04').locator('.month-open').click({ position: { x: 8, y: 8 } })
    const sheet = page.locator('dialog')
    for (const text of ['Fechar as contas', 'Reunião de arranque', 'Ligar à Ana', 'Pagar a renda', 'Visita', 'Jantar da equipa']) await sheet.getByText(text).waitFor()
    await page.waitForTimeout(350)
    await shot('-dia')
    await sheet.getByText('Ligar à Ana').click()
    await page.getByRole('dialog', { name: 'Editar tarefa' }).waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()
    await day('2027-01-07').locator('.month-open').click({ position: { x: 8, y: 8 } })
    await page.getByRole('button', { name: 'Nova Tarefa', exact: true }).click()
    assert.equal(await page.getByLabel('Dia em que a faço').inputValue(), '2027-01-07')
    await page.getByRole('button', { name: 'Fechar' }).click()
    // Com rato, a linha abre logo o que lá está
    if (size === 'mac') {
      await day('2027-01-04').getByText('Fechar as contas').click()
      await page.getByRole('dialog', { name: 'Editar tarefa' }).waitFor()
      await page.getByRole('button', { name: 'Fechar' }).click()
      await day('2027-01-20').getByText('Formação').click()
      await page.locator('dialog').getByText('09:00 às 17:00').waitFor()
      await page.getByRole('button', { name: 'Fechar' }).click()
    }
    await page.locator('.month-page .show-events').click()
    assert.equal(await page.locator('.line-event').count(), 0)
    await day('2027-01-04').locator('.month-open').click({ position: { x: 8, y: 8 } })
    await page.getByRole('button', { name: 'Abrir o dia' }).click()
    await page.locator('.day h1', { hasText: 'Segunda-feira' }).waitFor()
    assert.equal(await page.locator('.number').innerText(), '4')
    await context.close()
  }
  assert.deepEqual(problems, [])
  console.log('Mês certo')
} finally {
  await browser.close()
  rmSync(outDir, { recursive: true, force: true })
}
process.exit(0)
