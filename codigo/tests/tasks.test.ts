import { expect, test } from 'vitest'
import { nextVersion } from '../scripts/bump.mjs'
import { parse, serialize } from '../src/lib/backup'
import { addDays, isDay, weekday } from '../src/lib/days'
import {
  changeTask, createTask, durationLabel, endOf, endsAfterDeadline, entriesAt, isOverdue, mergeTasks,
  slotsOf, startFor, statusOf, waiting, type Draft, type Half,
} from '../src/lib/tasks'

const draft = (changes: Partial<Draft> = {}): Draft => ({
  title: 'Relatório', notes: '', deadline: null, start: null, halves: 1, ...changes,
})
const at = (day: string, half: Half) => ({ day, half })
const text = (halves: number, day: string, half: Half) =>
  slotsOf({ start: at(day, half), halves }).map((s) => `${s.day.slice(8)}${s.half ? 't' : 'm'}`).join(' ')

test('dias do calendário', () => {
  expect(weekday('2026-12-28')).toBe(0)
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  expect(isDay('2026-02-30')).toBe(false)
})

test('nomes das durações', () => {
  expect([1, 2, 3, 4, 5].map(durationLabel)).toEqual(['Meio dia', '1 dia', '1 dia e meio', '2 dias', '2 dias e meio'])
})

test('uma tarefa ocupa meios dias seguidos', () => {
  expect(text(3, '2026-12-29', 1)).toBe('29t 30m 30t')
})

test('salta o fim de semana', () => {
  expect(text(3, '2027-01-08', 1)).toBe('08t 11m 11t')
})

test('marcada no fim de semana, usa esse mas salta o seguinte', () => {
  expect(text(5, '2027-01-09', 0)).toBe('09m 09t 10m 10t 11m')
  expect(text(2, '2027-01-10', 1)).toBe('10t 11m')
  expect(endOf({ start: at('2027-01-10', 0), halves: 13 })).toEqual(at('2027-01-18', 0))
})

test('avisa quando acaba depois da data limite', () => {
  const start = at('2026-12-29', 1)
  expect(endsAfterDeadline({ start, halves: 3, deadline: '2026-12-30' })).toBe(false)
  expect(endsAfterDeadline({ start, halves: 4, deadline: '2026-12-30' })).toBe(true)
})

test('atrasadas', () => {
  const planned = createTask(draft({ start: at('2026-12-28', 1), halves: 2 }))
  expect(isOverdue(planned, '2026-12-29')).toBe(false)
  expect(isOverdue(planned, '2026-12-30')).toBe(true)
  expect(isOverdue({ ...planned, done: true }, '2026-12-30')).toBe(false)
  expect(isOverdue(createTask(draft({ deadline: '2026-12-28' })), '2026-12-29')).toBe(true)
})

test('estado conforme o dia e a hora', () => {
  // Terça à tarde e quarta de manhã
  const task = createTask(draft({ start: at('2026-12-29', 1), halves: 2 }))
  expect(statusOf(task, '2026-12-29', 13)).toBe('next')
  expect(statusOf(task, '2026-12-29', 14)).toBe('now')
  expect(statusOf(task, '2026-12-30', 12)).toBe('now')
  expect(statusOf(task, '2026-12-30', 13)).toBe('late')
  expect(statusOf({ ...task, done: true }, '2026-12-31', 9)).toBe('done')
  expect(statusOf({ ...task, deadline: '2026-12-28' }, '2026-12-29', 9)).toBe('late')
  // Com data limite, só fica atrasada quando ela passa
  const limited = { ...task, deadline: '2026-12-31' }
  expect(statusOf(limited, '2026-12-31', 23)).toBe('now')
  expect(statusOf(limited, '2027-01-01', 0)).toBe('late')
  expect(statusOf(createTask(draft({ deadline: '2026-12-29' })), '2026-12-29', 20)).toBe('unplanned')
  // De sexta à tarde a segunda de manhã, continua em execução no fim de semana
  expect(statusOf(createTask(draft({ start: at('2027-01-08', 1), halves: 2 })), '2027-01-09', 12)).toBe('now')
})

test('à espera de bloco: as que ficaram para trás e as que não têm nenhum', () => {
  const missed = createTask(draft({ start: at('2026-12-28', 0) }))
  const thisMorning = createTask(draft({ start: at('2026-12-30', 0) }))
  const later = createTask(draft({ start: at('2026-12-30', 1) }))
  const free = createTask(draft())
  const done = { ...missed, id: 'x', done: true }
  expect(waiting([free, later, thisMorning, missed, done], '2026-12-30', 14)).toEqual([missed, thisMorning, free])
})

test('num meio dia, as feitas e as apagadas não ficam à frente', () => {
  const start = at('2026-12-29', 0)
  const done = { ...createTask(draft({ start })), done: true }
  const pending = createTask(draft({ start }))
  const deleted = { ...createTask(draft({ start })), deleted: true }
  expect(entriesAt([done, deleted, pending], start).map((e) => e.task.id)).toEqual([pending.id, done.id])
})

test('ao juntar, fica a alteração mais recente de cada tarefa', () => {
  const a = createTask(draft(), 100)
  const b = createTask(draft(), 100)
  const newer = changeTask(a, { title: 'Novo' }, 200)
  const deleted = changeTask(b, { deleted: true }, 200)
  const { tasks, changed } = mergeTasks([a, deleted], [newer, b])
  expect(tasks).toEqual([newer, deleted])
  expect(changed).toEqual([newer])
  expect(changeTask(newer, {}, 50).updatedAt).toBe(201)
})

test('a cópia volta igual e recusa ficheiros estragados', () => {
  const tasks = [createTask(draft({ start: at('2026-12-29', 1), deadline: '2026-12-31' }))]
  expect(parse(serialize(tasks))).toEqual(tasks)
  expect(() => parse('olá')).toThrow('não é uma cópia')
  expect(() => parse('null')).toThrow('não é uma cópia')
  expect(() => parse(serialize([{ ...tasks[0], halves: 0 }]))).toThrow('danificada')
})

test('a versão sobe à direita e passa ao número seguinte depois do 9', () => {
  expect(['0.1.0', '0.1.9', '0.9.9', '1.0.0'].map(nextVersion)).toEqual(['0.1.1', '0.2.0', '1.0.0', '1.0.1'])
})

test('arrastar uma parte da tarefa leva o resto atrás', () => {
  expect(startFor(1, 1, at('2026-12-30', 1))).toEqual(at('2026-12-30', 1))
  expect(startFor(3, 2, at('2026-12-31', 0))).toEqual(at('2026-12-30', 1))
  // A segunda parte à segunda-feira: começa na sexta à tarde
  expect(startFor(2, 2, at('2027-01-11', 0))).toEqual(at('2027-01-08', 1))
  // Largada num fim de semana, a tarefa fica mesmo lá
  expect(startFor(2, 2, at('2027-01-09', 1))).toEqual(at('2027-01-09', 0))
})
