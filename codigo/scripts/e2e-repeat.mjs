// Tarefas que se repetem. Uso: npm run build && node scripts/e2e-repeat.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
await preview({ preview: { port: 4186 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const errors = []
try {
  const context = await browser.newContext({ locale: 'pt-PT', timezoneId: 'Europe/Lisbon', viewport: { width: 466, height: 678 }, colorScheme: 'dark', hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.setFixedTime(new Date('2027-01-05T10:00:00Z'))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 84, bottom: 34, left: 0 } })
  await page.goto('http://localhost:4186/BeSoGood/')
  const shot = (name) => shots && page.screenshot({ path: `${shots}/r-${name}.png` })
  const tab = (name) => page.locator('.tabs').getByRole('button', { name })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const at = (day, title, half = 0) => page.locator(`.week-page [data-drop="2027-01-${String(day).padStart(2, '0')}-${half}"] .block`, { hasText: title })
  const inWeek = async (title) => (await page.locator('.week-page [data-drop^="2027-"]').evaluateAll(
    (zones, title) => zones.filter((z) => z.textContent.includes(title)).map((z) => z.dataset.drop.slice(8)), title)).join(' ')
  const closed = () => page.locator('dialog').waitFor({ state: 'detached' })

  // Criar uma diária na segunda
  await tab('Semana').click()
  await page.locator('.week-page [data-drop="2027-01-04-0"] .fill').click()
  await page.getByLabel('O que há para fazer').fill('Regar')
  await page.getByLabel('Repetir', { exact: true }).selectOption('day')
  assert.equal(await page.locator('dialog').evaluate((d) => d.scrollHeight - d.clientHeight), 0, 'a janela cabe toda')
  await shot('janela')
  await button('Guardar').click()
  await closed()
  assert.equal(await inWeek('Regar'), '04-0 05-0 06-0 07-0 08-0 09-0 10-0')
  assert.equal(await at(4, 'Regar').getAttribute('data-status'), 'late')
  await shot('semana')

  // Só entra a próxima vez
  await tab('Tarefas').click()
  assert.equal(await page.locator('.list-page .task').count(), 1)
  await shot('tarefas')
  await tab('Semana').click()

  // Concluir a de amanhã: fica feita hoje, e as outras não mexem
  await at(6, 'Regar').click()
  await button('Concluir').click()
  await closed()
  await page.locator('.week-page [data-drop="2027-01-05-0"] .block[data-status=done]', { hasText: 'Regar' }).waitFor()
  assert.equal(await inWeek('Regar'), '04-0 05-0 07-0 08-0 09-0 10-0')
  assert.equal(await at(5, 'Regar').count(), 2)
  await page.reload()
  assert.equal(await at(5, 'Regar').count(), 2)

  // Só desta vez, e depois esta e as seguintes
  await at(7, 'Regar').click()
  await page.getByLabel('O que há para fazer').fill('Regar bem')
  await button('Guardar').click()
  await shot('pergunta')
  await button('Só desta vez').click()
  await closed()
  assert.equal(await inWeek('Regar bem'), '07-0')
  await at(8, 'Regar').click()
  await page.getByLabel('O que há para fazer').fill('Podar')
  await button('Guardar').click()
  await button('Esta e as seguintes').click()
  await closed()
  assert.equal(await inWeek('Podar'), '08-0 09-0 10-0')
  assert.equal(await inWeek('Regar'), '04-0 05-0 07-0')
  await at(8, 'Podar').click()
  await page.getByLabel('O que há para fazer').fill('Regar')
  await button('Guardar').click()
  await button('Esta e as seguintes').click()
  await closed()
  await at(10, 'Regar').waitFor()
  assert.equal(await inWeek('Podar'), '')

  // Mudar a repetição vale daqui para a frente, sem perguntar; com fim
  await at(8, 'Regar').click()
  await page.getByLabel('Repetir até').fill('2027-01-09')
  await button('Guardar').click()
  await closed()
  assert.equal(await inWeek('Regar'), '04-0 05-0 07-0 08-0 09-0')

  // Apagar
  await at(9, 'Regar').click()
  await button('Apagar').click()
  await button('Só desta vez').click()
  await closed()
  await at(9, 'Regar').waitFor({ state: 'detached' })
  assert.equal(await inWeek('Regar'), '04-0 05-0 07-0 08-0')
  await at(7, 'Regar').click()
  await button('Apagar').click()
  await button('Esta e as seguintes').click()
  await closed()
  await at(7, 'Regar').waitFor({ state: 'detached' })
  assert.equal(await inWeek('Regar bem'), '')
  await page.reload()
  await at(4, 'Regar').waitFor()

  // Passa a repetir-se ao mesmo tempo que fica feita: só a primeira vez fica feita
  await page.locator('.week-page [data-drop="2027-01-05-1"] .fill').click()
  await page.getByLabel('O que há para fazer').fill('Relatório')
  await button('Guardar').click()
  await closed()
  await at(5, 'Relatório', 1).click()
  await page.getByLabel('Repetir', { exact: true }).selectOption('workday')
  await button('Concluir').click()
  await closed()
  assert.equal(await inWeek('Relatório'), '05-0 06-1 07-1 08-1')
  assert.equal(await at(6, 'Relatório', 1).getAttribute('data-status'), 'next')

  // A acumular, uma semanal falhada avança; ao fechar sem mexer, nada pergunta
  await page.locator('.week-page [data-drop="2027-01-04-1"] .fill').click()
  await page.getByLabel('O que há para fazer').fill('Lixo')
  await page.getByLabel('Repetir', { exact: true }).selectOption('week')
  await button('Guardar').click()
  await closed()
  await tab('Definições').click()
  await page.getByRole('switch', { name: 'Acumular para o presente' }).click()
  await button('Fechar').click()
  await at(5, 'Lixo').waitFor()
  await at(5, 'Lixo').click()
  await button('Guardar').click()
  await closed()
  await at(5, 'Lixo').click()
  await button('Concluir').click()
  await closed()
  await page.locator('.week-page [data-drop="2027-01-05-0"] .block[data-status=done]', { hasText: 'Lixo' }).waitFor()
  await button('Semana seguinte').click()
  await at(11, 'Lixo', 1).waitFor()
  assert.deepEqual(errors, [])
  console.log('Repetições certas')
} finally {
  await browser.close()
}
process.exit(0)
