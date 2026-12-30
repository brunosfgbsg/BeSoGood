// Instala uma versão, publica a seguinte e atualiza pela app. Uso: CHROME=/caminho/do/chrome node scripts/e2e-update.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const site = mkdtempSync(`${tmpdir()}/besogood-`)
const original = readFileSync('package.json', 'utf8')
const publish = (version) => {
  try {
    writeFileSync('package.json', JSON.stringify({ ...JSON.parse(original), version }, null, 2))
    execFileSync('npx', ['vite', 'build', '--logLevel', 'error'])
  } finally {
    writeFileSync('package.json', original)
  }
  rmSync(site, { recursive: true, force: true })
  cpSync('dist', site, { recursive: true })
}

publish('0.0.1')
await preview({ base: '/BeSoGood/', build: { outDir: site }, preview: { port: 4180 } })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const context = await browser.newContext()
const page = await context.newPage()
page.setDefaultTimeout(12000)
const settings = () => page.getByRole('button', { name: 'Definições' }).click()
const look = () => page.getByRole('button', { name: 'Procurar atualizações' }).click()
try {
  await page.goto('http://localhost:4180/BeSoGood/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.locator('.half .add').first().click()
  await page.getByLabel('O que há para fazer').fill('Sobrevive à atualização')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await settings()
  await look()
  await page.getByText('Já tens a versão mais recente.').waitFor()

  // Ao voltar à app, a versão nova instala-se por trás, com esta página aberta desde a primeira vez
  publish('0.0.2')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(2000)
  await look()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await settings()
  await page.getByText('Estás a usar a versão v0.0.2.').waitFor()

  // Sem internet
  await context.setOffline(true)
  await look()
  await page.getByText('Não foi possível atualizar.').waitFor()
  await context.setOffline(false)

  // Só pelo botão das definições
  publish('0.0.4')
  await look()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await settings()
  await page.getByText('Estás a usar a versão v0.0.4.').waitFor()

  // Pelo aviso, ao abrir a app
  publish('0.0.5')
  await page.reload()
  await page.locator('.toast').getByRole('button', { name: 'Atualizar' }).click()
  await page.waitForEvent('load')
  await settings()
  await page.getByText('Estás a usar a versão v0.0.5.').waitFor()
  assert.equal(await page.locator('.day .task').count(), 1, 'as tarefas sobrevivem à atualização')
  console.log('Atualizações certas')
} finally {
  await browser.close()
  rmSync(site, { recursive: true, force: true })
}
process.exit(0)
