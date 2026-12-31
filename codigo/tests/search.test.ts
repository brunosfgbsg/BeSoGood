import { describe, expect, it } from 'vitest'
import type { CalendarData } from '../src/lib/calendar'
import { excerpt, searchEvents, searchTasks, wordsOf } from '../src/lib/search'
import { createTask, type Draft, type Task } from '../src/lib/tasks'

const NOW = '2026-12-30'
const task = (title: string, day: string | null, extra: Partial<Task> = {}): Task => ({
  ...createTask({ title, notes: '', deadline: null, start: day ? { day, half: 0 } : null, halves: 1 } as Draft, 1), ...extra,
})
const titles = (tasks: Task[], query: string) => searchTasks(tasks, wordsOf(query), NOW, 10, false).map((t) => t.title)

describe('pesquisa de tarefas', () => {
  it('não liga a acentos, maiúsculas nem à ordem das palavras', () => {
    const tasks = [task('Orçamento da Obra', NOW), task('Outra coisa', NOW)]
    expect(titles(tasks, 'ORCAMENTO')).toEqual(['Orçamento da Obra'])
    expect(titles(tasks, 'obra orça')).toEqual(['Orçamento da Obra'])
    expect(titles(tasks, 'orçamento coisa')).toEqual([])
    expect(titles(tasks, '  ')).toEqual([])
  })
  it('procura nas notas e mostra o bocado certo', () => {
    const found = task('Ligar ao banco', NOW, { notes: `${'Perguntar pelas condições. '.repeat(4)}Falar do crédito à habitação.` })
    expect(titles([found], 'banco credito')).toEqual(['Ligar ao banco'])
    expect(excerpt(found, wordsOf('credito'))).toMatch(/^….*crédito à habitação\.$/)
    expect(excerpt(found, wordsOf('banco'))).toBeUndefined()
  })
  it('primeiro o que falta, por data; depois as concluídas, da mais recente para trás', () => {
    const tasks = [
      task('x feita antiga', '2026-01-05', { done: true }), task('x feita', '2026-12-01', { done: true }),
      task('x sem bloco', null), task('x longe', '2027-06-01'), task('x perto', '2026-12-31'), task('x apagada', NOW, { deleted: true }),
    ]
    expect(titles(tasks, 'x')).toEqual(['x perto', 'x longe', 'x sem bloco', 'x feita', 'x feita antiga'])
  })
  it('de uma série mostra só a vez atual ou a próxima, mesmo que comece daqui a meses', () => {
    const daily = task('Regar', '2026-11-02', { id: 's', repeat: { every: 'day', until: null } })
    const found = searchTasks([daily], ['regar'], NOW, 10, false)
    expect(found.map((t) => t.start!.day)).toEqual([NOW])
    expect(searchTasks([daily], ['regar'], NOW, 20, false).map((t) => t.start!.day)).toEqual(['2026-12-31'])
    const later = task('Natação', '2027-04-05', { id: 'n', repeat: { every: 'week', until: null } })
    expect(searchTasks([later], ['natacao'], NOW, 10, false).map((t) => t.start!.day)).toEqual(['2027-04-05'])
    const over = task('Curso', '2026-09-07', { id: 'c', repeat: { every: 'week', until: '2026-10-05' } })
    expect(searchTasks([over], ['curso'], NOW, 10, false).map((t) => t.start!.day)).toEqual(['2026-10-05'])
  })
})

describe('pesquisa de compromissos', () => {
  const cal = (id: string, shown = true) => ({ id, name: id, role: 'owner', primary: false, color: '#039be5', shown, letter: 'A' })
  const ev = (title: string, start: string, end: string, calendar = 'a') => ({ calendar, title, start, end })
  const data = (events: CalendarData['events']): CalendarData => ({ calendars: [cal('a'), cal('b', false)], events, updatedAt: 0, from: '2026-12-21', to: '2027-02-28' })

  it('junta as datas do mesmo compromisso, com a próxima à frente', () => {
    const found = searchEvents(data([
      ev('Reunião', '2026-12-23T10:00:00Z', '2026-12-23T11:00:00Z'), ev('Reunião', '2027-01-06T10:00:00Z', '2027-01-06T11:00:00Z'),
      ev('Reunião', '2026-12-30T10:00:00Z', '2026-12-30T11:00:00Z'), ev('Férias', '2026-12-28', '2026-12-31'), ev('Reunião', NOW, NOW, 'b'),
    ]), wordsOf('reuniao'), NOW)
    expect(found.map((g) => g.dates.map((d) => d.day))).toEqual([['2026-12-30', '2027-01-06', '2026-12-23']])
  })
  it('um que ainda dura conta como próximo', () => {
    const found = searchEvents(data([ev('Férias', '2026-12-21', '2026-12-23'), ev('Férias da Ana', '2026-12-28', '2026-12-31')]), ['ferias'], NOW)
    expect(found.map((g) => g.dates[0].event.title)).toEqual(['Férias da Ana', 'Férias'])
  })
})
