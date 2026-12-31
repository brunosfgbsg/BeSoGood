// Pesquisa de tarefas e compromissos, com um Google a fingir. Compila à parte, em dist-pesquisa.
// Uso: CHROME=/caminho/do/chrome node scripts/e2e-search.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const shots = process.argv[2]
const outDir = 'dist-pesquisa'
process.env.VITE_GOOGLE_CLIENT = 'cliente-de-teste'
await build({ logLevel: 'error', build: { outDir } })
await preview({ build: { outDir }, preview: { port: 4188 } })
const APP = 'http://localhost:4188/BeSoGood/'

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
  trabalho: [at('Reunião de vendas', '2026-12-28', '09:30', '10:30'), at('Formação', '2026-12-29', '11:00', '16:00'), at('Cliente novo', '2026-12-30', '10:00', '11:00'),
    ...['2027-01-04', '2027-01-11', '2027-01-18'].map((day) => at('Reunião de vendas', day, '09:30', '10:30'))],
  casa: [at('Jantar em casa', '2026-12-30', '19:30', '21:00'), at('Almoço de família', '2027-01-01', '13:00', '15:00'), at('Cinema', '2027-01-03', '15:00', '17:00')],
  equipa: [all('Férias da Ana', '2026-12-31', '2027-01-01'), at('Ponto de situação', '2026-12-29', '16:30', '17:00'), at('Revisão semanal', '2026-12-30', '11:30', '12:00')],
  direcao: [at(undefined, '2026-12-28', '15:00', '16:00'), at(undefined, '2026-12-30', '12:00', '13:00')],
}
const task = (title, day, half, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start: day && { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a proposta', '2026-12-28', 0, 1, { done: true }), task('Encomendar material', '2026-12-28', 1),
  task('Enviar as faturas', '2026-12-29', 0, 1, { done: true }), task('Orçamento da obra', '2026-12-30', 0, 2, { priority: 3 }),
  task('Visita à obra', '2026-12-31', 0), task('Rever o contrato', '2026-12-31', 1), task('Renovar o seguro', null, 0),
  task('Reunião com o banco', '2027-02-09', 1, 1, { notes: 'Levar a simulação do crédito à habitação e os recibos.' }),
  task('Preparar a reunião', '2026-12-29', 0), task('Ata da reunião de novembro', '2026-11-20', 0, 1, { done: true }),
] })

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const problems = []
const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
const SIZES = {
  fechado: [{ width: 466, height: 678 }, COLUMN],
  aberto: [{ width: 951, height: 669 }, COLUMN],
  alto: [{ width: 669, height: 951 }, { top: 82, right: 0, bottom: 34, left: 0 }],
  iphone: [{ width: 390, height: 844 }, { top: 47, right: 0, bottom: 34, left: 0 }],
  pequeno: [{ width: 375, height: 667 }, { top: 20, right: 0, bottom: 0, left: 0 }],
  ipad: [{ width: 820, height: 1180 }, { top: 24, right: 0, bottom: 20, left: 0 }],
  mac: [{ width: 1280, height: 800 }, { top: 0, right: 0, bottom: 0, left: 0 }],
}

async function open(colorScheme, size = 'fechado') {
  const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: SIZES[size][0], colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  await context.route('https://accounts.google.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams
        const back = { access_token: 'chave-secreta', expires_in: '3599', scope: query.get('scope'), state: query.get('state') }
    return route.fulfill({ status: 302, headers: { location: `${query.get('redirect_uri')}#${new URLSearchParams(back)}` } })
  })
  await context.route('https://www.googleapis.com/**', (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const url = new URL(route.request().url())
    const id = url.pathname.match(/calendars\/([^/]+)\/events/)?.[1]
    const calendar = id && decodeURIComponent(id)
    if (!calendar) {
      // Em duas páginas
      const second = url.searchParams.get('pageToken')
      return route.fulfill({ headers: cors, json: second ? { items: CALENDARS.slice(4) } : { items: CALENDARS.slice(0, 4), nextPageToken: 'b' } })
    }
    return route.fulfill({ headers: cors, json: { items: EVENTS[calendar] } })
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
  // O botão que se vê: no cabeçalho ou ao pé dos separadores
  const tab = (name) => page.locator('button:visible', { hasText: '' }).and(page.getByRole('button', { name, exact: true })).first()
  await tab('Definições').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.getByText(/tarefas? importadas?$/).waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  return { context, page, tab, fold }
}

try {
  // Os tamanhos não dependem uns dos outros: correm ao mesmo tempo
  await Promise.all(Object.keys(SIZES).map(async (size) => { for (const colorScheme of ['light', 'dark']) {
    const { context, page, tab } = await open(colorScheme, size)
    const shot = (name) => shots && page.screenshot({ path: `${shots}/pesquisa-${size}-${name}-${colorScheme}.png` })
    const search = page.locator('dialog.search')
    const input = search.getByRole('searchbox')
    const rows = search.locator('li .title')

    // O botão está sempre à vista, dentro do ecrã
    await page.waitForTimeout(200)
    await shot('dia')
    const place = await tab('Pesquisar').boundingBox()
    assert.ok(place.x >= 0 && place.x + place.width <= SIZES[size][0].width && place.y + place.height <= SIZES[size][0].height, `${size}: lupa fora do ecrã`)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size}: sai do ecrã`)

    // Sem calendários ligados, só há tarefas; o cursor já está no campo
    await tab('Pesquisar').click()
    assert.ok(await input.evaluate((e) => e === document.activeElement))
    await input.fill('reuniao')
    assert.deepEqual(await rows.allTextContents(), ['Preparar a reunião', 'Reunião com o banco', 'Ata da reunião de novembro'])
    assert.equal(await search.getByText('compromissos').count(), 0)
    await search.getByRole('button', { name: 'Fechar' }).click()

    await tab('Definições').click()
    await page.getByRole('button', { name: 'Ligar ao Google Calendar' }).click()
    await page.waitForURL(APP)
    await tab('Pesquisar').click()
    await shot('vazia')
    await input.fill('reunião')
    await search.locator('.found-event').first().waitFor()
    await shot('resultados')
    assert.deepEqual(await search.locator('.found-event .title').allTextContents(), ['Reunião de vendas'])
    const box = await search.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= SIZES[size][0].width - SIZES[size][1].right && box.y >= SIZES[size][1].top && box.y + box.height <= SIZES[size][0].height)
    await search.getByRole('button', { name: 'Mostrar mais 3 datas' }).click()
    assert.equal(await search.locator('.found-event').count(), 4)

    // O detalhe abre por cima e, ao fechar, a pesquisa continua lá
    await search.locator('.found-event .body').first().click()
    await page.locator('dialog', { hasText: 'Só para leitura' }).getByRole('button', { name: 'Fechar' }).click()
    assert.equal(await input.inputValue(), 'reunião')
    await search.locator('.task .body', { hasText: 'banco' }).click()
    await page.locator('dialog.compact').getByRole('button', { name: 'Fechar' }).click()
    assert.equal(await input.inputValue(), 'reunião')

    // As notas também contam
    await input.fill('credito')
    assert.match(await search.locator('.note').textContent(), /crédito à habitação/)
    await shot('notas')
    await search.getByRole('button', { name: 'Ver na agenda: Reunião com o banco' }).click()
    await page.getByRole('region', { name: 'Terça-feira, 9 de fevereiro' }).waitFor()

    // Um compromisso abre na semana dele, mesmo com os compromissos escondidos
    await page.evaluate(() => localStorage.setItem('besogood-compromissos', 'nao'))
    await page.reload()
    await tab('Pesquisar').click()
    await input.fill('corrida')
    await search.getByRole('button', { name: /^Ver na agenda: Corrida/ }).click()
    await page.locator('.week-page .event', { hasText: 'Corrida' }).waitFor()

    // Mudar uma tarefa a partir da pesquisa volta à agenda
    await page.keyboard.press('Control+k')
    await input.fill('seguro')
    await search.locator('.task .body').click()
    await page.locator('dialog.compact .task-title').fill('Renovar o seguro do carro')
    await page.locator('dialog.compact').getByRole('button', { name: 'Guardar' }).click()
    await search.waitFor({ state: 'detached' })
    await tab('Pesquisar').click()
    await input.fill('zzz')
    await search.getByText('Nada encontrado para «zzz».').waitFor()
    // O primeiro Esc limpa o campo, o segundo fecha
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await search.waitFor({ state: 'detached' })
    await context.close()
  } }))
  assert.deepEqual(problems, [])
  console.log('Pesquisa certa')
} finally {
  await browser.close()
  rmSync(outDir, { recursive: true, force: true })
}
process.exit(0)
