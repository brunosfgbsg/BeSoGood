import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { connect, syncOnce, type Connection } from '../src/lib/github'
import { changeTask, createTask, mergeTasks, sameTasks, type Task } from '../src/lib/tasks'
import { FakeGitHub } from './fake-github.mjs'

let github: FakeGitHub
beforeEach(() => {
  github = new FakeGitHub()
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const r = await github.handle(options.method ?? 'GET', url, options.headers as Record<string, string>, options.body as string)
    return new Response([204, 304].includes(r.status) ? null : r.body, r)
  })
})
afterEach(() => vi.unstubAllGlobals())

const access = { repo: 'eu/cofre', token: 'boa' }
const password = 'uma password comprida'
const task = (title: string, now = 1000) =>
  createTask({ title, notes: '', deadline: null, start: { day: '2026-12-30', half: 0 }, halves: 1 }, now)

class Device {
  tasks: Task[] = []
  constructor(readonly connection: Connection) {}
  sync = () => syncOnce(this.connection, async () => this.tasks, async (changed) => {
    this.tasks = mergeTasks(this.tasks, changed).tasks
    return true
  })
  edit(id: string, changes: Partial<Task>, now: number) {
    this.tasks = this.tasks.map((t) => (t.id === id ? changeTask(t, changes, now) : t))
  }
}
const device = async (pass = password) => new Device(await connect(access, pass))

test('o que está no GitHub não se consegue ler', async () => {
  const phone = await device()
  phone.tasks = [task('Segredo')]
  await phone.sync()
  expect(github.file).not.toContain('Segredo')
  expect(Object.keys(github.stored!).sort()).toEqual(['data', 'format', 'iterations', 'salt', 'version'])
  expect(phone.connection.key.extractable).toBe(false)
})

test('alterações diferentes em dois dispositivos offline juntam-se todas', async () => {
  const phone = await device()
  const [a, b] = [task('A'), task('B')]
  phone.tasks = [a, b]
  await phone.sync()
  const mac = await device()
  await mac.sync()
  expect(sameTasks(phone.tasks, mac.tasks)).toBe(true)

  phone.edit(a.id, { done: true }, 2000)
  phone.tasks.push(task('Do telemóvel'))
  mac.edit(b.id, { deleted: true }, 2000)
  mac.edit(a.id, { title: 'A antigo' }, 1500)
  mac.tasks.push(task('Do Mac'))
  await mac.sync()
  await phone.sync()
  await mac.sync()
  expect(sameTasks(phone.tasks, mac.tasks)).toBe(true)
  const byTitle = Object.fromEntries(mac.tasks.map((t) => [t.title, t]))
  expect(Object.keys(byTitle).sort()).toEqual(['A', 'B', 'Do Mac', 'Do telemóvel'])
  expect(byTitle.A.done).toBe(true)
  expect(byTitle.B.deleted).toBe(true)
})

test('se outro dispositivo gravar a meio, volta a juntar', async () => {
  const phone = await device()
  phone.tasks = [task('Início')]
  await phone.sync()
  const mac = await device()
  await mac.sync()
  phone.tasks.push(task('Telemóvel'))
  mac.tasks.push(task('Mac'))
  github.onRead = () => mac.sync()
  await phone.sync()
  await mac.sync()
  expect(phone.tasks).toHaveLength(3)
  expect(sameTasks(phone.tasks, mac.tasks)).toBe(true)
})

test('um empate dá o mesmo resultado nos dois e não fica a gravar sem parar', async () => {
  const phone = await device()
  const a = task('A')
  phone.tasks = [a]
  await phone.sync()
  const mac = await device()
  await mac.sync()
  phone.edit(a.id, { title: 'Um' }, 5000)
  mac.edit(a.id, { title: 'Dois' }, 5000)
  for (const d of [phone, mac, phone, mac]) await d.sync()
  expect(sameTasks(phone.tasks, mac.tasks)).toBe(true)
  const { puts } = github
  for (const d of [phone, mac, phone, mac]) await d.sync()
  expect(github.puts).toBe(puts)
})

test('ficheiros com mais de 1 MB', async () => {
  const phone = await device()
  phone.tasks = [task('Grande')]
  await phone.sync()
  github.big = true
  const mac = await device()
  await mac.sync()
  expect(sameTasks(phone.tasks, mac.tasks)).toBe(true)
})

test('recusa o que não é seguro, sem mexer no ficheiro', async () => {
  const phone = await device()
  phone.tasks = [task('A')]
  await phone.sync()
  const { file } = github
  await expect(device('outra password qualquer')).rejects.toMatchObject({ reason: 'password' })
  await expect(connect({ ...access, token: 'má' }, password)).rejects.toThrow('caducou')
  await expect(connect({ ...access, repo: 'eu/outro' }, password)).rejects.toThrow('Não encontro')
  github.isPrivate = false
  await expect(device()).rejects.toThrow('público')
  github.isPrivate = true
  github.tokens.leitura = 'read'
  const reader = new Device(await connect({ ...access, token: 'leitura' }, password))
  reader.tasks = [task('Nova')]
  await expect(reader.sync()).rejects.toThrow('Read and write')
  expect(github.file).toBe(file)

  github.file = '{"outra":"coisa"}'
  await expect(phone.sync()).rejects.toThrow('não é da BeSoGood')
  expect(github.file).toBe('{"outra":"coisa"}')
})

test('se o ficheiro foi refeito com outra password, pede-a em vez de gravar por cima', async () => {
  const phone = await device()
  phone.tasks = [task('A')]
  await phone.sync()
  github.file = null
  const mac = await device('uma password nova e boa')
  mac.tasks = [task('B')]
  await mac.sync()
  const { file } = github
  await expect(phone.sync()).rejects.toMatchObject({ reason: 'password' })
  expect(github.file).toBe(file)
})
