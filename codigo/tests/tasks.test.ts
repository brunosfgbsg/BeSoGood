import { expect, test } from 'vitest'
import { nextVersion } from '../scripts/bump.mjs'
import { parse, serialize } from '../src/lib/backup'
import { addDays, isDay, weekday } from '../src/lib/days'
import { easter, isHoliday } from '../src/lib/holidays'
import {
  accumulates, advances, changeTask, deadlineFor, tellingDeadline, completion, currentSlot, isTask, missed, place, planned, setAccumulate, createTask, durationLabel, endOf, endsAfterDeadline, entriesAt, isOverdue, mergeTasks,
  slotsOf, startFor, statusOf, workedSlot, type Draft, type Half,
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

test('ao pôr num bloco, a data limite é por defeito o dia em que ele acaba', () => {
  const free = createTask(draft())
  const put = (task: typeof free, start: Draft['start']) => ({ ...task, start, ...deadlineFor(task, start) })
  const placed = put(free, at('2026-12-30', 0))
  expect([placed.deadline, placed.deadlineAuto]).toEqual(['2026-12-30', true])
  expect(tellingDeadline(placed)).toBe(null)
  expect(isTask(placed)).toBe(true)
  // Com vários blocos, o dia do último, sem contar o fim de semana
  expect(put({ ...free, halves: 2 }, at('2027-01-01', 1)).deadline).toBe('2027-01-04')
  // Muda com o bloco e sai com ele
  expect(put(placed, at('2027-01-05', 1)).deadline).toBe('2027-01-05')
  const out = put(placed, null)
  expect([out.deadline, out.deadlineAuto]).toEqual([null, undefined])
  // Escolhida ou apagada à mão, não muda
  expect(put({ ...placed, deadline: '2027-01-15', deadlineAuto: false }, at('2027-01-05', 1)).deadline).toBe('2027-01-15')
  expect(put({ ...placed, deadline: null, deadlineAuto: false }, at('2027-01-05', 1)).deadline).toBe(null)
  // As antigas com data limite foram escolhidas à mão
  expect(put({ ...free, deadline: '2027-01-15' }, at('2027-01-05', 1)).deadline).toBe('2027-01-15')
  // O avanço do modo acumular não lhe mexe
  const carried = place(placed, '2026-12-31', 10, true)
  expect([carried.deadline, tellingDeadline(carried), statusOf(carried, '2026-12-31', 10)]).toEqual(['2026-12-30', null, 'now'])
  // Só a escolhida à mão a põe a vermelho
  const picked = place({ ...placed, deadlineAuto: false }, '2026-12-31', 10, true)
  expect([tellingDeadline(picked), statusOf(picked, '2026-12-31', 10)]).toEqual(['2026-12-30', 'late'])
  // Sem acumular, a data do bloco continua a contar
  expect(statusOf(place(placed, '2026-12-31', 10, false), '2026-12-31', 10)).toBe('late')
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

test('por fazer e planeadas, por data limite e prioridade', () => {
  const task = (title: string, changes: Partial<Draft> = {}) => createTask(draft({ title, ...changes }), 1)
  const list = [
    task('livre'),
    task('livre urgente', { priority: 2 }),
    task('atual', { start: at('2026-12-30', 1) }),
    task('de manhã', { start: at('2026-12-30', 0), deadline: '2027-01-05' }),
    task('limite passado', { deadline: '2026-12-29' }),
    task('mesma data, urgente', { start: at('2027-01-04', 0), deadline: '2027-01-05', priority: 3 }),
    task('longa', { start: at('2026-12-29', 0), halves: 4 }),
    { ...task('feita', { start: at('2026-12-28', 0) }), done: true },
  ]
  const names = (tasks: { title: string }[]) => tasks.map((t) => t.title)
  expect(names(missed(list, '2026-12-30', 14))).toEqual(['limite passado', 'de manhã'])
  expect(names(planned(list, '2026-12-30', 14))).toEqual(
    ['limite passado', 'mesma data, urgente', 'de manhã', 'livre urgente', 'longa', 'atual', 'livre'])
  // A acumular, conta o bloco original
  const carried = list.map((t) => place(t, '2026-12-30', 14, true))
  expect(names(missed(carried, '2026-12-30', 14))).toEqual(['limite passado', 'de manhã'])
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

test('o bloco para onde se avança: a tarde dura até à meia-noite e o fim de semana conta como segunda', () => {
  expect(currentSlot('2026-12-30', 0)).toEqual(at('2026-12-30', 0))
  expect(currentSlot('2026-12-30', 12)).toEqual(at('2026-12-30', 0))
  expect(currentSlot('2026-12-30', 13)).toEqual(at('2026-12-30', 1))
  expect(currentSlot('2026-12-30', 23)).toEqual(at('2026-12-30', 1))
  expect(currentSlot('2027-01-02', 0)).toEqual(at('2027-01-04', 0))
  expect(currentSlot('2027-01-03', 15)).toEqual(at('2027-01-04', 0))
})

test('acumular: a tarefa avança só até a última parte ficar no bloco atual', () => {
  // Os blocos em que se vê, por exemplo «29m 29t»
  const see = (day: string, half: Half, halves: number, now: string, hour: number) =>
    slotsOf(place(createTask(draft({ start: at(day, half), halves })), now, hour, true))
      .map((s) => `${s.day.slice(8)}${s.half ? 't' : 'm'}`).join(' ')
  // Segunda à tarde e terça de manhã: avança às 13:00 de terça e, depois, à meia-noite
  expect(see('2026-12-28', 1, 2, '2026-12-29', 12)).toBe('28t 29m')
  expect(see('2026-12-28', 1, 2, '2026-12-29', 13)).toBe('29m 29t')
  expect(see('2026-12-28', 1, 2, '2026-12-29', 23)).toBe('29m 29t')
  expect(see('2026-12-28', 1, 2, '2026-12-30', 0)).toBe('29t 30m')
  // Segunda à tarde e terça todo o dia: só avança à meia-noite de terça
  expect(see('2026-12-28', 1, 3, '2026-12-29', 23)).toBe('28t 29m 29t')
  expect(see('2026-12-28', 1, 3, '2026-12-30', 0)).toBe('29m 29t 30m')
  // Sexta à tarde: no sábado já está na segunda, e as outras partes ficam na sexta
  expect(see('2027-01-08', 1, 1, '2027-01-08', 23)).toBe('08t')
  expect(see('2027-01-08', 1, 1, '2027-01-09', 0)).toBe('11m')
  expect(see('2027-01-08', 0, 2, '2027-01-09', 0)).toBe('08t 11m')
  expect(see('2027-01-08', 0, 2, '2027-01-11', 13)).toBe('11m 11t')
  // Na véspera de feriado, à meia-noite passa para o dia útil seguinte
  expect(see('2026-12-31', 1, 1, '2026-12-31', 23)).toBe('31t')
  expect(see('2026-12-31', 1, 1, '2027-01-01', 0)).toBe('04m')
  expect(see('2026-12-31', 0, 2, '2027-01-01', 0)).toBe('31t 04m')
  // Marcada para o fim de semana
  expect(see('2027-01-02', 1, 1, '2027-01-02', 20)).toBe('02t')
  expect(see('2027-01-02', 1, 1, '2027-01-03', 0)).toBe('04m')
  // Muito longa e muito atrasada
  expect(see('2026-06-01', 0, 60, '2026-12-30', 10)).toMatch(/29m 29t 30m$/)
})

test('acumular: até à meia-noite, a da tarde está a tempo', () => {
  const see = (task: ReturnType<typeof createTask>, day: string, hour: number, accumulate = true) => {
    const placed = place(task, day, hour, accumulate)
    return [statusOf(placed, day, hour), missed([placed], day, hour).length]
  }
  const friday = createTask(draft({ start: at('2027-01-01', 1) }))
  expect(see(friday, '2027-01-01', 23)).toEqual(['now', 0])
  expect(see(friday, '2027-01-02', 0)).toEqual(['now', 1])
  expect(see({ ...friday, deadline: '2027-01-01' }, '2027-01-02', 0)).toEqual(['late', 1])
  expect(see(friday, '2027-01-01', 18, false)).toEqual(['late', 1])
})

test('acumular: só avança o que ficou por fazer, e o original não muda', () => {
  const missed = createTask(draft({ start: at('2026-12-28', 0), halves: 2 }))
  const placed = place(missed, '2026-12-30', 15, true)
  expect(placed).toEqual({ ...missed, start: at('2026-12-30', 0), carriedFrom: at('2026-12-28', 0), since: at('2026-12-28', 1) })
  expect(missed.start).toEqual(at('2026-12-28', 0))
  expect(statusOf(placed, '2026-12-30', 15)).toBe('now')
  expect(statusOf(place(missed, '2026-12-30', 20, true), '2026-12-30', 20)).toBe('now')
  expect(statusOf(place({ ...missed, deadline: '2026-12-29' }, '2026-12-30', 15, true), '2026-12-30', 15)).toBe('late')
  // A meio, no futuro, sem dia, concluída ou apagada: fica onde está
  for (const [task, day, hour] of [
    [missed, '2026-12-28', 15], [missed, '2026-12-27', 9], [createTask(draft()), '2026-12-30', 15],
    [{ ...missed, done: true }, '2026-12-30', 15], [{ ...missed, deleted: true }, '2026-12-30', 15],
  ] as const) expect(place(task, day, hour, true)).toBe(task)
  expect(place(missed, '2026-12-30', 15, false)).toBe(missed)
})

test('concluída a acumular, fica no bloco em que foi concluída, mesmo ao desligar', () => {
  const late = createTask(draft({ start: at('2026-12-28', 0), halves: 3 }))
  for (const task of [late, createTask(draft({ start: at('2027-01-08', 0) })), createTask(draft())]) {
    const done = changeTask(task, completion(task, true, '2026-12-30', 20, true))
    expect(done.start).toEqual(task.start)
    for (const mode of [true, false]) {
      const placed = place(done, '2027-01-05', 10, mode)
      expect(placed.start).toEqual(at('2026-12-30', 1))
      expect(entriesAt([placed], at('2026-12-30', 1))).toHaveLength(1)
      expect(entriesAt([placed], at('2026-12-31', 0))).toHaveLength(0)
    }
    const reopened = changeTask(done, completion(done, false, '2027-01-05', 10, true))
    expect(place(reopened, '2026-12-27', 10, false).start).toEqual(task.start)
  }
  expect([['2026-12-30', 8], ['2026-12-30', 13], ['2026-12-30', 14], ['2027-01-02', 10], ['2027-01-04', 7]]
    .map(([day, hour]) => workedSlot(day as string, hour as number)))
    .toEqual([at('2026-12-29', 1), at('2026-12-30', 0), at('2026-12-30', 1), at('2027-01-02', 0), at('2026-12-31', 1)])
})

test('concluída sem acumular, fica no bloco que já passou, e continua lá ao voltar a ligar', () => {
  const done = (start: Draft['start'], halves = 1) => {
    const task = createTask(draft({ start, halves }))
    const changed = changeTask(task, completion(task, true, '2027-01-04', 10, false))
    return [true, false].map((mode) => place(changed, '2027-01-05', 10, mode).start)
  }
  expect(done(at('2027-01-01', 1))).toEqual([at('2027-01-01', 1), at('2027-01-01', 1)])
  // Com vários blocos, no último
  expect(done(at('2026-12-30', 1), 2)[0]).toEqual(at('2026-12-31', 0))
  // Por acabar, futura ou sem bloco: a esta hora
  for (const start of [at('2027-01-04', 0), at('2027-01-06', 0), null]) expect(done(start)[0]).toEqual(at('2027-01-04', 0))
})

test('a escolha do modo vai com as tarefas, sem aparecer entre elas', () => {
  const on = setAccumulate([], true, 100)
  expect(isTask(on)).toBe(true)
  expect(accumulates([on])).toBe(true)
  expect(planned([on], '2026-12-30', 10)).toEqual([])
  const off = setAccumulate([on], false, 50)
  expect(accumulates(mergeTasks([on], [off]).tasks)).toBe(false)
  expect(parse(serialize([off]))).toEqual([off])
})

test('no mesmo meio dia, a prioridade decide a ordem', () => {
  const start = at('2026-12-29', 0)
  const normal = createTask(draft({ start, deadline: '2026-12-29' }), 1)
  const urgent = createTask(draft({ start, priority: 3 }), 2)
  expect(entriesAt([normal, urgent], start).map((e) => e.task)).toEqual([urgent, normal])
  expect(isTask({ ...urgent, priority: 4 })).toBe(false)
})

test('feriados nacionais e os de Santa Maria da Feira e Aveiro', () => {
  expect([2024, 2025, 2026, 2027, 2038].map(easter)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25'])
  const all = Array.from({ length: 365 }, (_, i) => addDays('2027-01-01', i)).filter(isHoliday).map((d) => d.slice(5))
  expect(all).toEqual(['01-01', '01-20', '03-26', '03-28', '04-25', '05-01', '05-12', '05-27', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25'])
})

test('uma tarefa longa salta os feriados, exceto aquele em que foi posta', () => {
  expect(text(3, '2026-12-31', 0)).toBe('31m 31t 04m')
  expect(text(3, '2027-01-01', 0)).toBe('01m 01t 04m')
  expect(text(4, '2026-12-07', 0)).toBe('07m 07t 09m 09t')
  expect(startFor(2, 2, at('2027-01-04', 0))).toEqual(at('2026-12-31', 1))
  // Com um feriado pelo meio, a data limite posta pela app acompanha o fim do bloco
  const long = createTask(draft({ start: at('2026-12-31', 0), halves: 4, deadline: '2027-01-01', deadlineAuto: true }))
  expect(place(long, '2026-12-31', 10, true).deadline).toBe('2027-01-04')
  expect(place({ ...long, deadlineAuto: false }, '2026-12-31', 10, true).deadline).toBe('2027-01-01')
})

test('a acumular, um bloco que já passou não aceita tarefas por concluir', () => {
  const go = (day: string, half: Half, halves = 1, hour = 15, on = true) => advances({ start: at(day, half), halves }, '2026-12-31', hour, on)
  expect([go('2026-12-31', 0), go('2026-12-30', 1), go('2026-12-30', 1, 2)]).toEqual([true, true, true])
  expect([go('2026-12-31', 1), go('2026-12-31', 1, 1, 20), go('2026-12-30', 1, 3), go('2027-01-01', 0)]).toEqual([false, false, false, false])
  expect(go('2026-12-30', 1, 1, 15, false)).toBe(false)
})
