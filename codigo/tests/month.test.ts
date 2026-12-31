import { describe, expect, it } from 'vitest'
import { eventsBetween } from '../src/lib/calendar'
import { keptRange } from '../src/lib/google'
import { addMonths, daysOf, endOfMonth, fit, monthRange, tasksByDay } from '../src/lib/month'
import type { PlacedTask } from '../src/lib/tasks'

const task = (id: string, extra: Partial<PlacedTask> = {}): PlacedTask => ({
  id, title: id, notes: '', deadline: null, start: null, halves: 1, done: false, deleted: false, createdAt: 1, updatedAt: 1, ...extra,
})
const ids = (tasks: PlacedTask[], day: string) => (tasksByDay(tasks, monthRange(day)).get(day) ?? []).map((i) => i.task.id)

describe('mês', () => {
  it('cobre o mês em semanas inteiras', () => {
    expect(monthRange('2027-01-04')).toEqual({ from: '2026-12-28', to: '2027-01-31' })
    expect(monthRange('2027-02-10')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(daysOf(monthRange('2027-05-31'))).toHaveLength(42)
    expect(endOfMonth('2028-02-03')).toBe('2028-02-29')
  })

  it('muda de mês sem saltar os mais curtos', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
  })

  it('escreve cada tarefa uma vez por dia e salta o fim de semana', () => {
    const long = task('longa', { start: { day: '2027-01-08', half: 0 }, halves: 4 })
    const days = tasksByDay([long], monthRange('2027-01-08'))
    expect([...days.keys()]).toEqual(['2027-01-08', '2027-01-11'])
    expect(days.get('2027-01-11')).toMatchObject([{ half: 0, part: 3 }])
  })

  it('põe primeiro o que falta, por prioridade, depois as datas limite e as concluídas', () => {
    const start = { day: '2027-01-04', half: 0 } as const
    expect(ids([
      task('feita', { start, done: true, priority: 3 }), task('limite', { deadline: '2027-01-04' }),
      task('normal', { start }), task('urgente', { start: { ...start, half: 1 }, priority: 3 }), task('apagada', { start, deleted: true }),
    ], '2027-01-04')).toEqual(['urgente', 'normal', 'limite', 'feita'])
  })

  it('não repete a tarefa no dia em que se faz e em que acaba o prazo', () => {
    const days = tasksByDay([task('a', { start: { day: '2027-01-04', half: 1 }, deadline: '2027-01-04' })], monthRange('2027-01-04'))
    expect(days.get('2027-01-04')).toMatchObject([{ half: 1, deadline: true }])
  })

  it('dá as linhas às tarefas antes dos compromissos', () => {
    expect(fit(2, 1, 4)).toEqual({ tasks: 2, events: 1, hidden: 0 })
    expect(fit(3, 4, 4)).toEqual({ tasks: 3, events: 0, hidden: 4 })
    expect(fit(1, 5, 4)).toEqual({ tasks: 1, events: 2, hidden: 3 })
    expect(fit(6, 0, 4)).toEqual({ tasks: 3, events: 0, hidden: 3 })
  })

  it('guarda os compromissos de doze meses para cada lado', () => {
    expect(keptRange('2026-12-31')).toEqual({ from: '2025-12-01', to: '2028-01-02' })
  })

  it('escolhe os compromissos que tocam nos dias, mesmo com a hora noutro fuso', () => {
    const at = (start: string, end: string) => ({ calendar: 'a', title: start, start, end })
    const events = [at('2026-12-01', '2027-01-10'), at('2027-01-03T23:30:00-08:00', '2027-01-04T01:00:00-08:00'),
      at('2026-11-01T10:00:00Z', '2026-11-01T11:00:00Z'), at('2027-03-01', '2027-03-02')]
    expect(eventsBetween(events, '2027-01-04', '2027-01-10')).toEqual(events.slice(0, 2))
  })
})
