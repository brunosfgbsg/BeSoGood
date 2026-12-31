import { expect, test } from 'vitest'
import { parse, serialize } from '../src/lib/backup'
import { changeFollowing, datesOf, expand, storedTask, switchMode } from '../src/lib/repeat'
import {
  accumulates, changeTask, completion, createTask, isTask, mergeTasks, missed, place, planned, type Half, type Repeat, type Task,
} from '../src/lib/tasks'

const rule = (every: Repeat['every'], until: string | null = null): Repeat => ({ every, until })
const series = (every: Repeat['every'], day: string, until: string | null = null, extra = {}): Task => ({
  ...createTask({ title: 'Regar', notes: '', deadline: null, start: { day, half: 0 }, halves: 1, repeat: rule(every, until), ...extra }, 1),
  id: 's',
})
const week = (tasks: Task[], now = '2027-01-06', hour = 10, accumulate = false) =>
  expand(tasks, now, hour, '2027-01-04', '2027-01-10', accumulate)
const days = (tasks: Task[]) => tasks.map((t) => t.start!.day.slice(5)).sort()
const inWeek = (tasks: Task[]) => days(tasks).filter((d) => d >= '01-04' && d <= '01-10')

test('dias em que calha', () => {
  const list = (every: Repeat['every'], first: string, from: string, to: string, until: string | null = null) =>
    datesOf(rule(every, until), first, from, to).map((d) => d.slice(2))
  expect(list('day', '2026-12-30', '2026-12-01', '2027-01-01')).toEqual(['26-12-30', '26-12-31', '27-01-01'])
  expect(list('workday', '2027-01-01', '2027-01-01', '2027-01-05')).toEqual(['27-01-01', '27-01-04', '27-01-05'])
  expect(list('workday', '2026-12-30', '2026-12-30', '2027-01-04')).toEqual(['26-12-30', '26-12-31', '27-01-04'])
  expect(list('workday', '2027-01-02', '2027-01-01', '2027-01-04')).toEqual(['27-01-02', '27-01-04'])
  expect(list('week', '2026-12-30', '2027-03-01', '2027-03-20')).toEqual(['27-03-03', '27-03-10', '27-03-17'])
  expect(list('fortnight', '2026-12-30', '2027-01-01', '2027-01-31')).toEqual(['27-01-13', '27-01-27'])
  expect(list('month', '2027-01-31', '2027-01-01', '2027-04-30')).toEqual(['27-01-31', '27-02-28', '27-03-31', '27-04-30'])
  expect(list('month', '2020-01-31', '2027-02-01', '2027-03-31')).toEqual(['27-02-28', '27-03-31'])
  expect(list('year', '2024-02-29', '2027-01-01', '2028-12-31')).toEqual(['27-02-28', '28-02-29'])
  expect(list('day', '2026-12-30', '2026-12-01', '2027-02-01', '2026-12-31')).toEqual(['26-12-30', '26-12-31'])
})

test('nas listas só entram a última que começou e a seguinte', () => {
  const tasks = [series('day', '2026-12-01')]
  const shown = week(tasks)
  expect(inWeek(shown)).toHaveLength(7)
  expect(days(planned(shown, '2027-01-06', 10))).toEqual(['01-06'])
  expect(days(missed(week(tasks, '2027-01-06', 20), '2027-01-06', 20))).toEqual(['01-06'])
  expect(days(planned(week(tasks, '2027-01-06', 20), '2027-01-06', 20))).toEqual(['01-06', '01-07'])
})

test('a acumular, nunca se juntam duas da mesma série no bloco atual', () => {
  const at = (tasks: Task[], now: string, hour: number) =>
    week(tasks, now, hour, true).map((t) => place(t, now, hour, true)).filter((t) => t.carriedFrom).map((t) => t.start!.day)
  const daily = [series('day', '2026-12-01')]
  expect(at(daily, '2027-01-06', 10)).toEqual([])
  expect(at(daily, '2027-01-06', 15)).toEqual(['2027-01-06'])
  // À noite continua na tarde; à meia-noite já lá está a do dia seguinte
  expect(at(daily, '2027-01-06', 20)).toEqual(['2027-01-06'])
  expect(at(daily, '2027-01-07', 0)).toEqual([])
  expect(at([series('week', '2026-12-21')], '2027-01-06', 10)).toEqual(['2027-01-06'])
})

test('concluir uma vez não mexe nas outras, e dois dispositivos não a duplicam', () => {
  const master = series('day', '2026-12-01', null, { deadline: '2026-12-02' })
  const once = (now: number, changes: Partial<Task>) => changeTask(storedTask([master], 's@2027-01-05')!, changes, now)
  const a = once(10, completion(master, true, '2027-01-06', 10, true))
  const b = once(20, { title: 'Regar tudo' })
  expect(a.deadline).toBe('2027-01-06')
  expect(isTask(a)).toBe(true)
  const { tasks } = mergeTasks([master, a], [master, b])
  expect(tasks).toHaveLength(2)
  expect(inWeek(week(tasks))).toHaveLength(7)
  const done = week([master, a]).filter((t) => t.done)
  expect(done.map((t) => place(t, '2027-01-06', 12, false).start)).toEqual([{ day: '2027-01-06', half: 0 }])
  expect(parse(serialize([master, a]))).toEqual([master, JSON.parse(JSON.stringify(a))])
  expect(inWeek(week([master, once(30, { deleted: true })]))).not.toContain('01-05')
})

test('alterar ou apagar esta e as seguintes', () => {
  const master = series('day', '2026-12-01')
  const done = changeTask(storedTask([master], 's@2027-01-05')!, completion(master, true, '2027-01-05', 10, true))
  const moved = changeTask(storedTask([master], 's@2027-01-08')!, { start: { day: '2027-01-09', half: 1 } })
  const all = [master, done, moved]
  const from = storedTask(all, 's@2027-01-06')!
  const after = (changed: Task[]) => week(mergeTasks(all, changed).tasks)
  expect(inWeek(after(changeFollowing(all, from, null)))).toEqual(['01-04', '01-05'])
  const next = { title: 'Regar menos', notes: '', deadline: null, start: from.start, halves: 1, repeat: rule('week') }
  const shown = after(changeFollowing(all, from, next))
  expect(inWeek(shown)).toEqual(['01-04', '01-05', '01-06'])
  expect(shown.find((t) => t.start!.day === '2027-01-06')!.title).toBe('Regar menos')
  // Dois dispositivos a fazer a mesma divisão ficam com uma só série nova
  expect(after(mergeTasks(changeFollowing(all, from, next), changeFollowing(all, from, next)).tasks).filter((t) => t.title === 'Regar menos' && t.start!.day === '2027-01-06')).toHaveLength(1)
  // A partir da primeira, a série antiga desaparece
  expect(changeFollowing([master], storedTask([master], 's@2026-12-01')!, null)[0].deleted).toBe(true)
})

test('numa série, cada vez tem por defeito a data limite do seu bloco', () => {
  const master = series('day', '2027-01-04', null, { halves: 3, deadline: '2027-01-05', deadlineAuto: true })
  // Sexta e segunda, porque salta o fim de semana
  expect(storedTask([master], 's@2027-01-08')!.deadline).toBe('2027-01-11')
})

test('ao desligar o modo, o que avançou fica no último bloco em que esteve', () => {
  const task = (id: string, day: string, half: Half, halves = 1, extra: Partial<Task> = {}): Task => ({
    id, title: id, notes: '', deadline: null, start: { day, half }, halves, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
  })
  /** O bloco em que começa, depois de desligar nesse momento. */
  const off = (tasks: Task[], now: string, hour: number) => {
    const { tasks: after } = mergeTasks(tasks, switchMode(tasks, false, now, hour, 50))
    expect(accumulates(after)).toBe(false)
    return after.filter((t) => t.id !== 'definicoes')
  }
  const start = (t: Task, now: string, hour: number) => {
    const [{ start }] = off([t], now, hour)
    return `${start!.day.slice(5)}${start!.half ? 't' : 'm'}`
  }
  const monday = task('a', '2026-12-28', 0)
  expect(start(monday, '2026-12-28', 14)).toBe('12-28m')
  expect(start(monday, '2026-12-31', 14)).toBe('12-31m')
  expect(start(monday, '2026-12-31', 10)).toBe('12-30t')
  // Segunda de manhã e ao fim de semana, o anterior é sexta à tarde
  expect(start(monday, '2027-01-11', 10)).toBe('01-08t')
  expect(start(monday, '2027-01-09', 15)).toBe('01-08t')
  // Com o feriado de sexta, é quinta à tarde
  expect(start(monday, '2027-01-04', 10)).toBe('12-31t')
  expect(start(monday, '2027-01-01', 15)).toBe('12-31t')
  // Dois blocos: recua só um
  expect(start(task('b', '2026-12-28', 0, 2), '2026-12-31', 14)).toBe('12-30t')
  // Marcada para sábado, não recua para antes do que estava
  expect(start(task('c', '2027-01-02', 0), '2027-01-04', 10)).toBe('01-02m')
  // A tempo, futura ou concluída: não se grava nada
  for (const t of [task('d', '2026-12-31', 1), task('e', '2027-01-05', 0), { ...monday, done: true, doneIn: { day: '2026-12-29', half: 0 } } as Task])
    expect(switchMode([t], false, '2026-12-31', 20, 50)).toHaveLength(1)
  // Ligar e voltar a desligar no mesmo bloco dá o mesmo, e entretanto avança outra vez
  const once = off([monday], '2026-12-31', 14)
  expect(place(once[0], '2026-12-31', 14, true).start).toEqual({ day: '2026-12-31', half: 1 })
  expect(off(once, '2026-12-31', 15)).toEqual(once)
  // Dois dispositivos no mesmo momento gravam o mesmo
  expect(switchMode([monday], false, '2026-12-31', 14, 50)).toEqual(switchMode([monday], false, '2026-12-31', 14, 50))
  // Numa série, só muda a vez que avançou
  const weekly = series('week', '2026-12-21')
  const changed = switchMode([weekly], false, '2026-12-31', 14, 50).slice(1)
  expect(changed.map((t) => [t.id, t.occurrence, t.start])).toEqual([['s@2026-12-28', '2026-12-28', { day: '2026-12-31', half: 0 }]])
})

test('«Desde» é o último bloco onde a pessoa pôs a tarefa, sem contar com os avanços', () => {
  const start = { day: '2026-12-28', half: 1 as const }
  const task = createTask({ title: 'a', notes: '', deadline: null, start, halves: 2 }, 1)
  const last = { day: '2026-12-29', half: 0 }
  expect(place(task, '2026-12-31', 14, true).since).toEqual(last)
  expect(place(task, '2027-01-04', 9, true).since).toEqual(last)
  // Desligar e voltar a ligar, duas vezes
  let tasks = [task]
  for (const [day, hour] of [['2026-12-31', 14], ['2027-01-04', 9]] as const) {
    tasks = mergeTasks(tasks, switchMode(tasks, false, day, hour, tasks[0].updatedAt + 1)).tasks
    expect(tasks[0].start).not.toEqual(start)
    expect(tasks[0].chosen).toEqual(last)
    expect(isTask(tasks[0])).toBe(true)
    expect(place(tasks[0], '2027-01-05', 9, true).since).toEqual(last)
  }
  // Numa série, cada vez tem o seu
  const weekly = series('week', '2026-12-28', null, { chosen: last })
  expect(storedTask([weekly], 's@2027-01-04')!.chosen).toBeUndefined()
})
