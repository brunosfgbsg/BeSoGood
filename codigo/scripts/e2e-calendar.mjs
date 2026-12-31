// Google Calendar a fingir, com as regras de segurança da app. Compila à parte, em dist-calendario.
// Uso: CHROME=/caminho/do/chrome node scripts/e2e-calendar.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const shots = process.argv[2]
const outDir = 'dist-calendario'
process.env.VITE_GOOGLE_CLIENT = 'cliente-de-teste'
await build({ logLevel: 'error', build: { outDir } })
assert.match(readFileSync(`${outDir}/index.html`, 'utf8'), /Content-Security-Policy" content="[^"]*script-src 'self' 'sha256-/)
await preview({ build: { outDir }, preview: { port: 4187 } })
const APP = 'http://localhost:4187/BeSoGood/'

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
// Como o Google as devolve, com o que alguém mal-intencionado lhes podia juntar
const NOTES = '<p>Levar as <b>radiografias</b> &amp; o cartão.</p><ul><li>Chegar 10 min antes</li><li>Rua Nova, 12</li></ul>'
  + 'Ver https://exemplo.pt/consulta?id=1. <a href="https://exemplo.pt/mapa">Mapa</a><br><a href="javascript:window.mau=1">Prémio</a>'
  + '<img src="https://mau.exemplo/x.png" onerror="window.mau=1"><script>window.mau=1</script><style>*{display:none}</style>'
const EVENTS = {
  feriados: [all('Ano Novo', '2027-01-01', '2027-01-02')],
  'eu@exemplo.pt': [at('Dentista', '2026-12-29', '08:00', '08:45', { description: NOTES }), at('Ginásio', '2026-12-31', '16:00', '17:00'), at('Corrida', '2027-01-02', '10:00', '11:00'),
    at('Recusado', '2026-12-30', '09:00', '10:00', { attendees: [{ self: true, responseStatus: 'declined' }] })],
  trabalho: [at('Reunião de vendas', '2026-12-28', '09:30', '10:30'), at('Formação', '2026-12-29', '11:00', '16:00'), at('Cliente novo', '2026-12-30', '10:00', '11:00')],
  casa: [at('Jantar em casa', '2026-12-30', '19:30', '21:00'), at('Almoço de família', '2027-01-01', '13:00', '15:00'), at('Cinema', '2027-01-03', '15:00', '17:00')],
  equipa: [all('Férias da Ana', '2026-12-31', '2027-01-01'), at('Ponto de situação', '2026-12-29', '16:30', '17:00'), at('Revisão semanal', '2026-12-30', '11:30', '12:00')],
  direcao: [at(undefined, '2026-12-28', '15:00', '16:00'), at(undefined, '2026-12-30', '12:00', '13:00')],
}
const google = { answer: 'ok', asked: [], calls: 0, log: [], changes: {}, status: 200, broken: null, scope: null }
const task = (title, day, half, halves = 1, extra = {}) => ({
  id: title, title, notes: '', deadline: null, start: day && { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const backup = JSON.stringify({ format: 'besogood', version: 1, tasks: [
  task('Preparar a proposta', '2026-12-28', 0, 1, { done: true }), task('Encomendar material', '2026-12-28', 1),
  task('Enviar as faturas', '2026-12-29', 0, 1, { done: true }), task('Orçamento da obra', '2026-12-30', 0, 2, { priority: 3 }),
  task('Visita à obra', '2026-12-31', 0), task('Rever o contrato', '2026-12-31', 1), task('Renovar o seguro', null, 0),
] })

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const problems = []
const outside = []
const COLUMN = { top: 0, right: 84, bottom: 34, left: 0 }
const SIZES = {
  fechado: [{ width: 466, height: 678 }, COLUMN],
  aberto: [{ width: 951, height: 669 }, COLUMN],
  alto: [{ width: 669, height: 951 }, { top: 82, right: 0, bottom: 34, left: 0 }],
}

async function open(colorScheme, size = 'fechado') {
  const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: SIZES[size][0], colorScheme, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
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
    google.log.push(`${url.searchParams.has('updatedMin') ? 'resumo' : 'tudo'} ${calendar}`)
    if (url.searchParams.has('updatedMin')) return route.fulfill({ headers: cors, json: { items: google.changes[calendar] ?? [] } })
    assert.equal(url.searchParams.getAll('eventTypes').includes('workingLocation'), false)
    return route.fulfill({ headers: cors, json: { items: EVENTS[calendar] } })
  })
  await context.route('https://oauth2.googleapis.com/revoke', (route) => {
    google.revoked = route.request().postData()
    return route.fulfill({ status: 200 })
  })
  const page = await context.newPage()
  page.on('request', (r) => r.url().includes('mau.exemplo') && outside.push(r.url()))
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
  const tab = (name) => page.locator('.tabs').getByRole('button', { name })
  await tab('Definições').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.getByText(/tarefas? importadas?$/).waitFor()
  await page.getByRole('button', { name: 'Fechar' }).click()
  return { context, page, tab, fold }
}
const stored = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const request = indexedDB.open('besogood-calendarios')
  request.onerror = reject
  request.onsuccess = () => {
    const get = request.result.transaction('calendars').objectStore('calendars').get('google')
    get.onsuccess = () => resolve(get.result)
  }
}))

try {
  for (const colorScheme of ['dark', 'light']) {
    Object.assign(google, { answer: 'denied', asked: [], status: 200, broken: null })
    const { context, page, tab, fold } = await open(colorScheme)
    const toggle = page.locator('.week-page .show-events')
    const shot = (name) => shots && page.screenshot({ path: `${shots}/cal-${name}-${colorScheme}.png` })
    await tab('Semana').click()
    await shot('fechado-sem')

    // Ainda por ligar: o botão leva às definições. Se a pessoa recusar, a app explica.
    await toggle.click()
    const link = page.getByRole('button', { name: 'Ligar ao Google Calendar' })
    await shot('ligar')
    await link.click()
    await page.locator('dialog').getByText('Não autorizaste o acesso').waitFor()
    // Conta errada: fecha-se a página do Google, e ao tentar outra vez escolhe-se a conta
    google.answer = 'mismatch'
    await link.click()
    await page.getByText('client_user_mismatch').waitFor()
    await page.goto(APP)
    await tab('Definições').click()
    // Só uma das permissões
    Object.assign(google, { answer: 'ok', scope: 'https://www.googleapis.com/auth/calendar.events.readonly' })
    await link.click()
    await page.locator('dialog').getByText('Faltou marcar uma das duas permissões').waitFor()
    google.scope = null
    await link.click()
    await page.locator('.event', { hasText: 'Dentista' }).waitFor()

    const query = google.asked.at(-1)
    assert.equal(query.get('redirect_uri'), APP)
    assert.ok(google.asked.every((q) => q.get('prompt') === 'select_account'))
    assert.ok(query.get('scope').split(' ').every((s) => s.endsWith('.readonly')))
    // A autorização não fica no endereço, nem no histórico, nem guardada.
    assert.equal(page.url(), APP)
    const everything = JSON.stringify([await stored(page), await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }])])
    assert.equal(everything.includes('chave-secreta'), false)
    assert.deepEqual(Object.keys((await stored(page)).events[0]).sort(), ['calendar', 'end', 'note', 'start', 'title'])

    // O que se vê
    const cell = (zone) => page.locator(`[data-drop="${zone}"]`)
    const lines = async (zone) => (await cell(zone).locator('.event').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
    assert.deepEqual(await lines('2026-12-29-0'), ['P 08:00 Dentista', 'T 11:00 Formação'])
    assert.deepEqual(await lines('2026-12-29-1'), ['T até 16:00 Formação', 'E 16:30 Ponto de situação'])
    assert.deepEqual(await lines('2026-12-30-0'), ['T 10:00 Cliente novo', 'E 11:30 Revisão semanal', 'D 12:00 Ocupado'])
    assert.deepEqual(await page.locator('.all-day .event-title').allInnerTexts(), ['Férias da Ana', 'Ano Novo'])
    assert.equal(await page.getByText('Recusado').count(), 0)
    // As cores são as que se veem no Google Calendar
    const colorOf = (title) => page.locator('.event', { hasText: title }).first().locator('.cal-mark').evaluate((e) => getComputedStyle(e).backgroundColor)
    assert.deepEqual([await colorOf('Dentista'), await colorOf('Formação'), await colorOf('Ocupado')], ['rgb(3, 155, 229)', 'rgb(213, 0, 0)', 'rgb(18, 58, 188)'])
    await shot('fechado')
    const sunday = await page.locator('.wday').last().boundingBox()
    assert.ok(sunday.y + sunday.height <= 678 - 34 + 1, `domingo acaba em ${sunday.y + sunday.height}`)
    for (const size of ['aberto', 'alto']) {
      await fold(size)
      await shot(size)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size}: sai do ecrã`)
      // As metades e os nomes ao lado continuam alinhados
      const tops = await page.evaluate(() => [...document.querySelectorAll('.cell[data-half="1"]')].map((e) => Math.round(e.getBoundingClientRect().top)))
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `${size}: scroll sem necessidade`)
      // Cada bloco enche a linha do seu dia
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.wday')].every((d) => d.getBoundingClientRect().bottom - d.querySelector('.cell[data-half="1"]').getBoundingClientRect().bottom < 3)), `${size}: sobra espaço por baixo dos blocos`)
      if (size === 'aberto') assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `tardes desalinhadas: ${tops}`)
    }
    await fold('fechado')

    // Um compromisso abre só para ler; por baixo continua a poder escrever-se uma tarefa
    await page.locator('.event', { hasText: 'Dentista' }).click()
    await page.locator('dialog').getByText('08:00 às 08:45').waitFor()
    // As notas mostram-se como texto e links, sem nada do HTML que traziam
    const notes = page.locator('.event-notes')
    assert.equal(await notes.innerText(), 'Levar as radiografias & o cartão.\n• Chegar 10 min antes\n• Rua Nova, 12\nVer https://exemplo.pt/consulta?id=1. Mapa\nPrémio')
    assert.deepEqual(await notes.locator('a').evaluateAll((all) => all.map((a) => [a.href, a.target, a.rel])),
      ['https://exemplo.pt/consulta?id=1', 'https://exemplo.pt/mapa'].map((href) => [href, '_blank', 'noopener noreferrer']))
    assert.equal(await notes.locator(':not(a)').count(), 0)
    assert.equal(await page.evaluate(() => window.mau), undefined)
    assert.equal(outside.length, 0, `pediu ${outside}`)
    await shot('compromisso')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await cell('2027-01-02-0').locator('.fill').click()
    await page.getByLabel('O que há para fazer').waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()

    // No dia também: os do dia todo em cima, os outros no seu período, com as notas ao tocar
    const inDay = async (where) => (await page.locator(`.day ${where} .event`).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
    await page.getByRole('button', { name: 'Abrir Terça-feira, 29 de dezembro' }).click()
    await page.locator('.day .event', { hasText: 'Dentista' }).waitFor()
    assert.deepEqual(await inDay('[data-drop="2026-12-29-0"]'), ['P 08:00 Dentista', 'T 11:00 Formação'])
    assert.deepEqual(await inDay('[data-drop="2026-12-29-1"]'), ['T até 16:00 Formação', 'E 16:30 Ponto de situação'])
    await shot('dia')
    // «Segunda-feira», o nome mais comprido, numa só linha e sem tapar o botão
    await page.locator('.day').getByRole('button', { name: 'Segunda-feira, 28 de dezembro' }).click()
    const heading = await page.locator('.day h1').evaluate((h) => {
      const range = document.createRange()
      range.selectNodeContents(h.firstChild)
      return { lines: range.getClientRects().length, right: range.getBoundingClientRect().right, eye: document.querySelector('.day .show-events').getBoundingClientRect().left }
    })
    assert.ok(heading.lines === 1 && heading.right <= heading.eye, JSON.stringify(heading))
    await shot('dia-segunda')
    await page.locator('.day').getByRole('button', { name: 'Terça-feira, 29 de dezembro' }).click()
    await page.locator('.day .event', { hasText: 'Dentista' }).click()
    await page.locator('.event-notes', { hasText: 'radiografias' }).waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.locator('.day').getByRole('button', { name: 'Quinta-feira, 31 de dezembro' }).click()
    await page.locator('.day-events .event', { hasText: 'Férias da Ana' }).waitFor()
    for (const size of ['aberto', 'alto', 'fechado']) {
      await fold(size)
      await shot(`dia-todo-${size}`)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `dia ${size}: sai do ecrã`)
    }
    const dayToggle = page.locator('.day .show-events')
    await dayToggle.click()
    assert.equal(await page.locator('.event').count(), 0)
    await shot('dia-escondidos')
    await dayToggle.click()
    await page.locator('.day-events .event').waitFor()
    await page.locator('.day').getByRole('button', { name: 'Quarta-feira, 30 de dezembro' }).click()
    await tab('Semana').click()

    // O botão esconde e volta a mostrar, e a escolha fica
    await toggle.click()
    assert.equal(await page.locator('.event').count(), 0)
    await page.reload()
    await tab('Semana').waitFor()
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    await toggle.click()
    // As notas ficam guardadas: veem-se sem autorização e sem internet
    await page.locator('.event', { hasText: 'Dentista' }).click()
    await page.locator('.event-notes', { hasText: 'radiografias' }).waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()
    // Sem notas, não se mostra nada a mais
    await page.locator('.event', { hasText: 'Ginásio' }).click()
    await page.locator('dialog').getByText('16:00 às 17:00').waitFor()
    assert.equal(await page.locator('.event-notes').count(), 0)
    await page.getByRole('button', { name: 'Fechar' }).click()

    // Desligar um calendário apaga o que estava guardado dele; sem autorização, voltar a ligá-lo pede para atualizar
    await tab('Definições').click()
    const choice = page.getByRole('switch', { name: /Trabalho/ })
    // A lista começa recolhida; atualizar está sempre à vista
    const list = page.locator('.fold summary')
    await list.getByText('6 de 6 à vista').waitFor()
    assert.equal(await choice.isVisible(), false)
    assert.equal(await page.locator('dialog').getByRole('button', { name: 'Atualizar', exact: true }).isVisible(), true)
    await list.scrollIntoViewIfNeeded()
    await shot('definicoes-fechada')
    await list.click()
    await choice.click()
    assert.equal((await stored(page)).events.some((e) => e.calendar === 'trabalho'), false)
    await choice.click()
    await page.locator('dialog').getByText('Toca em «Atualizar»').waitFor()
    await page.locator('#calendarios').scrollIntoViewIfNeeded()
    await shot('definicoes')
    // Renovar vai direto à conta certa. Um calendário com erro não estraga os outros.
    google.broken = 'casa'
    await page.locator('dialog').getByRole('button', { name: 'Atualizar', exact: true }).click()
    await page.locator('.cal-note', { hasText: 'Não foi possível ler: Casa.' }).waitFor()
    assert.equal(google.asked.at(-1).get('login_hint'), 'eu@exemplo.pt')
    assert.equal(google.asked.at(-1).get('prompt'), null)
    await page.locator('.event', { hasText: 'Formação' }).first().waitFor()
    await page.locator('.event', { hasText: 'Cinema' }).waitFor()
    google.broken = null

    // Autorização retirada no Google: ficam os compromissos da última vez
    google.status = 401
    await page.locator('.cal-note').click()
    await page.locator('.cal-note', { hasText: 'A autorização do Google acabou.' }).waitFor()
    await page.locator('.event', { hasText: 'Cinema' }).waitFor()
    google.status = 200

    // Se a renovação ficar presa na conta errada, a tentativa seguinte volta a mostrar a escolha
    google.answer = 'mismatch'
    await page.locator('.cal-note').click()
    await page.getByText('client_user_mismatch').waitFor()
    await page.goto(APP)
    google.answer = 'ok'
    await tab('Definições').click()
    await Promise.all([page.waitForRequest(/accounts\.google\.com/), page.locator('dialog').getByRole('button', { name: 'Atualizar', exact: true }).click()])
    await page.locator('dialog').waitFor({ state: 'detached' })
    await page.locator('.event', { hasText: 'Cinema' }).waitFor()
    assert.equal(google.asked.at(-1).get('prompt'), 'select_account')
    await tab('Definições').click()
    await page.locator('dialog').getByText('Atualizado hoje às 10:00').waitFor()
    await page.getByRole('button', { name: 'Fechar' }).click()

    // O botão «Atualizar» está nas três vistas. Sem autorização passa pelo Google e volta ao mesmo sítio.
    const refresh = page.locator('.refresh').filter({ visible: true })
    await page.reload()
    await tab('Semana').click()
    await page.getByRole('button', { name: 'Semana seguinte' }).click()
    await Promise.all([page.waitForRequest(/accounts\.google\.com/), refresh.click()])
    await page.getByText('4 jan a 10 jan 2027').waitFor()
    for (const name of ['Dia', 'Tarefas', 'Semana']) {
      await tab(name).click()
      const calls = google.calls
      await refresh.click()
      for (let i = 0; i < 40 && google.calls === calls; i++) await page.waitForTimeout(50)
      assert.ok(google.calls > calls, `${name}: não atualizou`)
      await page.waitForTimeout(300)
      assert.equal(await page.locator('.toast').count(), 0)
    }
    await page.getByRole('button', { name: 'Voltar a esta semana' }).click()

    // Ao ritmo das tarefas, a app pergunta o que mudou e só volta a ler esse calendário, sem nada a piscar
    let time = Date.parse('2026-12-30T10:00:00Z')
    const later = async (seconds) => {
      time += seconds * 1000
      google.log = []
      await page.clock.setFixedTime(new Date(time))
      await page.evaluate(() => {
        window.busySeen = false
        new MutationObserver(() => { window.busySeen ||= !!document.querySelector('.refresh[data-busy]') }).observe(document.body, { subtree: true, childList: true, attributes: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await page.waitForTimeout(400)
      assert.equal(await page.evaluate(() => window.busySeen), false, 'mostrou que estava a atualizar')
      assert.equal(await page.locator('.toast, .cal-note').count(), 0)
      return google.log.sort()
    }
    const askedBefore = google.asked.length
    const summaries = CALENDARS.map((c) => `resumo ${c.id}`).sort()
    assert.deepEqual(await later(10), [], 'ainda é cedo')
    assert.deepEqual(await later(30), summaries)
    EVENTS.casa.push(at('Teatro', '2026-12-31', '20:00', '22:00'))
    google.changes.casa = [{ id: 'teatro', updated: '2026-12-30T10:01:00Z', status: 'confirmed' }]
    assert.deepEqual(await later(30), [...summaries, 'tudo casa'])
    await page.locator('.event', { hasText: 'Teatro' }).waitFor()
    assert.ok((await stored(page)).events.some((e) => e.title === 'Teatro'))
    assert.deepEqual(await later(30), summaries, 'a mesma alteração não conta duas vezes')
    // Apagado
    EVENTS.casa.pop()
    google.changes.casa = [{ id: 'teatro', updated: '2026-12-30T10:02:00Z', status: 'cancelled' }]
    assert.deepEqual(await later(30), [...summaries, 'tudo casa'])
    await page.locator('.event', { hasText: 'Teatro' }).waitFor({ state: 'detached' })
    // Um erro do Google não se mostra, e espera-se cinco minutos
    google.status = 429
    await later(30)
    google.status = 200
    assert.deepEqual(await later(60), [])
    assert.deepEqual(await later(240), summaries)
    // De dez em dez minutos lê tudo
    assert.deepEqual(await later(300), [...summaries, ...CALENDARS.map((c) => `tudo ${c.id}`)].sort())
    // Sem ninguém tocar em nada, o relógio da app chega
    if (colorScheme === 'dark') {
      google.log = []
      await page.clock.setFixedTime(new Date(time += 31_000))
      for (let i = 0; i < 330 && google.log.length < summaries.length; i++) await page.waitForTimeout(100)
      assert.deepEqual(google.log.sort(), summaries)
    }
    // Quando a autorização acaba, para, e nunca vai sozinha ao Google
    assert.deepEqual(await later(3600), [])
    assert.equal(google.asked.length, askedBefore)
    google.changes = {}
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))

    // Com os compromissos escondidos e sem autorização, não sai para o Google
    await toggle.click()
    await page.reload()
    await tab('Tarefas').click()
    const asks = google.asked.length
    await refresh.click()
    await page.waitForTimeout(500)
    assert.equal(google.asked.length, asks)
    await tab('Semana').click()
    await toggle.click()

    // Sem internet, e no dia seguinte
    await page.evaluate(() => navigator.serviceWorker.ready)
    await context.setOffline(true)
    await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'))
    await page.reload()
    await page.locator('.event', { hasText: 'Cinema' }).waitFor()
    await page.locator('.cal-note', { hasText: /Compromissos de 30 dez às 10:\d\d\./ }).waitFor()
    await shot('antigos')
    await page.locator('.cal-note').click()
    await page.locator('.cal-note', { hasText: 'Sem internet.' }).waitFor()
    await context.setOffline(false)

    // Uma resposta que a app não pediu é recusada
    await page.goto('about:blank')
    const before = google.calls
    await page.goto(`${APP}#access_token=de-outra-pessoa&expires_in=3599&state=x&scope=`)
    await page.locator('dialog').getByText('não corresponde a um pedido').waitFor()
    assert.equal(google.calls, before)
    assert.equal(page.url(), APP)

    // A cópia de segurança não leva compromissos, e desligar apaga tudo
    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: undefined })
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Exportar cópia')
      button.click()
    })])
    assert.equal(readFileSync(await download.path(), 'utf8').includes('Dentista'), false)
    await page.locator('dialog').getByRole('button', { name: 'Atualizar', exact: true }).click()
    await page.locator('.event', { hasText: 'Dentista' }).waitFor()
    await tab('Definições').click()
    await page.locator('.fold summary').click()
    await page.getByRole('button', { name: 'Desligar e apagar os compromissos' }).click()
    await link.waitFor()
    assert.equal(await stored(page), undefined)
    // O pedido ao Google sai depois de o ecrã mudar
    for (let i = 0; i < 40 && !google.revoked; i++) await page.waitForTimeout(50)
    assert.match(google.revoked ?? '', /chave-secreta/)
    google.revoked = null
    await context.close()
  }
  assert.deepEqual(problems, [])
  console.log('Calendários certos')
} finally {
  await browser.close()
  rmSync(outDir, { recursive: true, force: true })
}
process.exit(0)
