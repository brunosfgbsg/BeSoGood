// Dois dispositivos com um GitHub a fingir. Uso: npm run build && CHROME=/caminho/do/chrome node scripts/e2e-sync.mjs [pasta das imagens]
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'
import { preview } from 'vite'
import { FakeGitHub } from '../tests/fake-github.mjs'

const shots = process.argv[2]
await preview({ preview: { port: 4181 } })
const github = new FakeGitHub({ repo: 'brunosfgbsg/BeSoGood-cofre', tokens: { github_pat_a: 'write', github_pat_b: 'write' } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const errors = []

async function open(options) {
  const context = await browser.newContext({ locale: 'pt-PT', ...options })
  const page = await context.newPage()
  // De manhã, para o que se conclui ficar no dia de hoje a qualquer hora a que o teste corra
  await page.clock.install({ time: new Date(new Date().setHours(10, 0, 0, 0)) })
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => errors.push(e.message))
  await context.route('https://api.github.com/**', async (route) => {
    const request = route.request()
    await route.fulfill(await github.handle(request.method(), request.url(), await request.allHeaders(), request.postData()))
  })
  await page.goto('http://localhost:4181/BeSoGood/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  return { context, page }
}
const settings = (page) => page.getByRole('button', { name: /^Definições/ }).click()
const close = (page) => page.getByRole('button', { name: 'Fechar' }).click()
const add = async (page, title) => {
  await page.locator('.half .add').first().click()
  await page.getByLabel('O que há para fazer').fill(title)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await page.locator('dialog').waitFor({ state: 'detached' })
}
const link = async (page, token, password) => {
  await page.getByLabel('Chave de acesso').fill(token)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Ligar', exact: true }).click()
}
const note = (page, text) => page.locator('.sync-note', { hasText: text }).filter({ visible: true }).waitFor()
const shown = (page, title) => page.locator('.day .half .title', { hasText: title }).waitFor()

try {
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
  const phone = await open(iphone)
  const mac = await open({ viewport: { width: 1280, height: 800 } })
  await add(phone.page, 'Escrita no iPhone')
  await add(mac.page, 'Escrita no Mac')

  await note(phone.page, 'Só neste dispositivo')
  await settings(phone.page)
  if (shots) await phone.page.locator('dialog').screenshot({ path: `${shots}/s1-ligar.png` })
  await link(phone.page, 'github_pat_a', 'curta')
  await phone.page.getByText('pelo menos 10 caracteres.').first().waitFor()
  // Com coisas escritas, tocar fora não fecha a janela
  await phone.page.touchscreen.tap(195, 10)
  assert.equal(await phone.page.locator('dialog').count(), 1)
  await link(phone.page, 'github_pat_a', 'uma password comprida')
  await phone.page.getByText('Está tudo sincronizado').waitFor()
  if (shots) await phone.page.screenshot({ path: `${shots}/s2-ligado.png` })
  await close(phone.page)
  assert.ok(!github.file.includes('iPhone'))
  await note(phone.page, /^Sincronizado$/)

  await settings(mac.page)
  await link(mac.page, 'github_pat_b', 'uma password errada')
  await mac.page.getByText('A password não é a mesma').waitFor()
  await link(mac.page, 'github_pat_b', 'uma password comprida')
  await mac.page.getByText('Está tudo sincronizado').waitFor()
  await close(mac.page)
  await shown(mac.page, 'Escrita no iPhone')

  // Os dois sem internet, cada um com a sua alteração
  await phone.context.setOffline(true)
  await mac.context.setOffline(true)
  await phone.context.unrouteAll()
  await mac.context.unrouteAll()
  await add(phone.page, 'iPhone sem rede')
  await add(mac.page, 'Mac sem rede')
  await note(phone.page, 'Sem rede, guardado aqui')
  await mac.page.locator('.day').getByRole('checkbox', { name: 'Feita: Escrita no iPhone' }).click()
  await settings(phone.page)
  await phone.page.getByText('Sem internet.').waitFor()
  await close(phone.page)
  for (const device of [phone, mac]) {
    await device.context.route('https://api.github.com/**', async (route) => {
      const request = route.request()
      await route.fulfill(await github.handle(request.method(), request.url(), await request.allHeaders(), request.postData()))
    })
    await device.context.setOffline(false)
  }
  // Quem volta à app vai buscar o que mudou
  for (const { page } of [mac, phone, mac]) {
    await settings(page)
    await page.getByRole('button', { name: 'Sincronizar agora' }).click()
    await page.getByText('Está tudo sincronizado').waitFor()
    await close(page)
  }
  for (const { page } of [phone, mac]) {
    for (const title of ['Escrita no iPhone', 'Escrita no Mac', 'iPhone sem rede', 'Mac sem rede']) await shown(page, title)
    assert.equal(await page.locator('.day .task[data-done] .title').textContent(), 'Escrita no iPhone')
  }

  // A ligação sobrevive a fechar a app, sem pedir a password
  await phone.page.reload()
  await note(phone.page, /^Sincronizado$/)
  await add(phone.page, 'Depois de reabrir')
  await note(phone.page, 'A sincronizar…')
  await note(phone.page, /^Sincronizado$/)
  await assertSoon(async () => {
    await settings(mac.page)
    await mac.page.getByRole('button', { name: 'Sincronizar agora' }).click()
    await mac.page.getByText('Está tudo sincronizado').waitFor()
    await close(mac.page)
    return (await mac.page.locator('.day .half .title', { hasText: 'Depois de reabrir' }).count()) === 1
  })

  // O modo «Acumular para o presente» vale para todos os dispositivos
  const mode = (page) => page.getByRole('switch', { name: 'Acumular para o presente' })
  await settings(phone.page)
  await mode(phone.page).click()
  await phone.page.getByRole('button', { name: 'Sincronizar agora' }).click()
  await phone.page.getByText('Está tudo sincronizado').waitFor()
  await close(phone.page)
  await settings(mac.page)
  assert.equal(await mode(mac.page).isChecked(), false)
  await assertSoon(async () => {
    await mac.page.getByRole('button', { name: 'Sincronizar agora' }).click()
    await mac.page.getByText('Está tudo sincronizado').waitFor()
    return mode(mac.page).isChecked()
  })
  await close(mac.page)

  // Chave cancelada no GitHub: avisa e continua a funcionar no dispositivo
  delete github.tokens.github_pat_a
  await add(phone.page, 'Com a chave cancelada')
  await phone.page.getByRole('button', { name: 'Definições: a sincronização precisa de atenção' }).waitFor()
  await note(phone.page, 'Sincronização com erro')
  await settings(phone.page)
  await phone.page.getByText('não é válida ou caducou').waitFor()
  if (shots) await phone.page.screenshot({ path: `${shots}/s3-erro.png` })
  await phone.page.getByRole('button', { name: 'Desligar este dispositivo' }).click()
  await phone.page.getByLabel('Chave de acesso').waitFor()
  await close(phone.page)
  await shown(phone.page, 'Com a chave cancelada')

  // Quem abre a app sem ligar vê-a vazia
  const stranger = await open({})
  assert.equal(await stranger.page.locator('.task').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Sincronização certa')
} finally {
  await browser.close()
}
process.exit(0)

async function assertSoon(check) {
  for (let i = 0; i < 8; i++) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  assert.fail('não aconteceu a tempo')
}
