// Percorre a app publicada em dist/, incluindo sem internet.
// Uso: npm run build && CHROME=/caminho/do/chrome node scripts/e2e.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'
import { preview } from 'vite'

const shots = process.argv[2]
const server = await preview({ base: '/BeSoGood/', preview: { port: 4179 } })
const url = 'http://localhost:4179/BeSoGood/'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const phone = devices['iPhone 13']
const context = await browser.newContext({
  ...phone, defaultBrowserType: undefined, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', acceptDownloads: true,
})
const errors = []
const page = await context.newPage()
page.setDefaultTimeout(8000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
const shot = async (name, p = page) => shots && p.screenshot({ path: `${shots}/${name}.png` })

try {
  await page.goto(url)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await shot('1-vazio')

  // A partir daqui, sem internet e com o servidor desligado.
  await context.setOffline(true)
  await server.close()

  const add = async (half, title, more = async () => {}) => {
    await page.locator('.half .add').nth(half).tap()
    await page.getByLabel('O que há para fazer').fill(title)
    await more()
    await page.getByRole('button', { name: 'Guardar' }).tap()
    await page.locator('dialog').waitFor({ state: 'detached' })
  }
  await add(0, 'Preparar a reunião com o cliente')
  await add(1, 'Rever o relatório anual', async () => {
    await page.getByRole('button', { name: 'Mais meio dia' }).tap()
    await page.getByRole('button', { name: 'Mais meio dia' }).tap()
    await page.getByLabel('Data limite', { exact: true }).fill('2026-12-30')
    await page.getByText('Passa da data limite').waitFor()
    await shot('2-janela')
  })
  await add(1, 'Ligar ao contabilista')
  assert.equal(await page.locator('.half').nth(1).locator('.task').count(), 2)
  assert.equal(await page.getByText('Sobrecarregada').count(), 0)

  await page.goto('about:blank')
  await page.goto(url)
  await page.locator('.day .task').first().waitFor()
  assert.equal(await page.locator('.day .task').count(), 3, 'as tarefas sobrevivem a fechar a app')

  await page.getByRole('checkbox', { name: 'Feita: Ligar ao contabilista' }).tap()
  await page.locator('.task[data-done]').waitFor()
  await shot('3-dia')

  await page.getByRole('button', { name: 'Dia seguinte' }).tap()
  await page.getByText('parte 2 de 3').waitFor()
  await page.getByText('parte 3 de 3').waitFor()

  await page.getByRole('button', { name: /^Tarefas/ }).tap()
  await page.locator('.list-page .add').tap()
  await page.getByLabel('O que há para fazer').fill('Renovar o seguro do carro')
  await page.getByLabel('Data limite', { exact: true }).fill('2027-01-15')
  await page.getByRole('button', { name: 'Guardar' }).tap()
  await page.locator('.list-page .task', { hasText: 'Renovar' }).waitFor()
  await shot('4-por-planear')

  // Apagar pede confirmação
  await page.locator('.list-page .body', { hasText: 'Renovar' }).tap()
  await page.getByRole('button', { name: 'Apagar' }).tap()
  await page.getByText('Apagar esta tarefa?').waitFor()
  await shot('4-apagar')
  await page.getByRole('button', { name: 'Cancelar' }).tap()
  await page.getByRole('button', { name: 'Fechar' }).tap()
  await page.locator('.list-page .task', { hasText: 'Renovar' }).waitFor()

  // Exportar, apagar os dados do dispositivo e importar
  await page.getByRole('button', { name: 'Dia', exact: true }).tap()
  await page.getByRole('button', { name: 'Definições' }).tap()
  await shot('5-definicoes')
  await page.evaluate(() => { navigator.canShare = undefined })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar cópia' }).tap(),
  ])
  const file = await download.path()
  await page.goto('about:blank')
  await page.goto(url)
  await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('agenda-tarefas')
    open.onsuccess = () => {
      const tx = open.result.transaction('tasks', 'readwrite')
      tx.objectStore('tasks').clear()
      tx.oncomplete = () => { open.result.close(); resolve() }
      tx.onerror = reject
    }
  }))
  await page.reload()
  assert.equal(await page.locator('.day .task').count(), 0)
  await page.getByRole('button', { name: 'Definições' }).tap()
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByText('4 tarefas importadas').waitFor()
  await page.getByRole('button', { name: 'Fechar' }).tap()

  // No dia seguinte ao fim do trabalho, o que falta aparece em «Atrasadas»
  await page.clock.setFixedTime(new Date('2027-01-04T10:00:00Z'))
  await page.reload()
  await page.locator('.day .late-list .task').nth(1).waitFor()
  assert.equal(await page.locator('.day .late-list .task').count(), 2)
  await shot('6-atrasadas')
  await page.locator('.late-list .task', { hasText: 'Rever' }).getByRole('button', { name: 'Para hoje' }).tap()
  await page.locator('.half .task').first().waitFor()
  assert.equal(await page.locator('.day .late-list .task').count(), 1)

  for (const [name, width, height] of [['ipad', 820, 1180], ['mac', 1440, 900], ['iphone-pequeno', 320, 568]]) {
    await page.setViewportSize({ width, height })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(overflow <= 0, `${name}: a página sai ${overflow}px do ecrã`)
    await shot(`7-${name}`)
  }
  // Modo escuro: «Automático» segue o sistema, e a escolha mantém-se ao reabrir
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await theme(), 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  await page.getByRole('button', { name: 'Definições' }).tap()
  await page.getByRole('radio', { name: 'Escuro' }).tap()
  assert.equal(await theme(), 'dark')
  await shot('9-escuro-definicoes')
  // Tocar dentro mantém as definições abertas; tocar fora fecha-as
  const box = await page.locator('dialog').boundingBox()
  await page.touchscreen.tap(box.x + 4, box.y + 4)
  await page.waitForTimeout(200)
  assert.equal(await page.locator('dialog').count(), 1)
  await page.touchscreen.tap(box.x + box.width / 2, box.y / 2)
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.reload()
  assert.equal(await theme(), 'dark')
  await shot('9-escuro-dia')
  await page.locator('.half .body').first().tap()
  await page.getByText('Passa da data limite').waitFor()
  await shot('9-escuro-janela')
  await page.getByRole('button', { name: 'Fechar' }).tap()
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot('9-escuro-mac')
  await page.setViewportSize({ width: 320, height: 568 })

  await page.locator('.half .add').first().tap()
  const cut = await page.locator('dialog').evaluate((d) => d.scrollWidth - d.clientWidth)
  assert.ok(cut <= 0, `a janela sai ${cut}px do ecrã`)
  await shot('8-janela-pequena')
  assert.deepEqual(errors, [])
  console.log('Tudo certo')
} finally {
  await browser.close()
}
process.exit(0)
