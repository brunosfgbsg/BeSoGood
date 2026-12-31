import { addDays, isDay, isWeekend, startOfWeek, type Day } from './days'
import { isOff } from './holidays'

/** 0 = manhã (09-13), 1 = tarde (14-18). */
export type Half = 0 | 1
export interface Slot { day: Day; half: Half }

export type Priority = 0 | 1 | 2 | 3
export const PRIORITY_NAMES = ['Normal', 'Importante', 'Muito importante', 'Urgente'] as const

export interface Repeat {
  every: 'day' | 'workday' | 'week' | 'fortnight' | 'month' | 'year'
  /** Último dia em que pode calhar. */
  until: Day | null
}

export interface Task {
  id: string
  title: string
  notes: string
  /** Até quando tem de estar feita. */
  deadline: Day | null
  /** true: a data limite é a do bloco e muda com ele. false: foi escolhida, ou apagada, à mão. Nada: ainda não teve bloco. */
  deadlineAuto?: boolean
  /** Quando começa; null enquanto está por planear. */
  start: Slot | null
  /**
   * O último bloco que a tarefa ocupava quando a pessoa a pôs na agenda, se a app entretanto gravou outro em
   * `start` (ao desligar o modo acumular ou ao concluir) ou se foi mudada já concluída. Só muda à mão.
   */
  chosen?: Slot
  /** Duração em meios dias. */
  halves: number
  done: boolean
  /** 0 ou nada: normal. As tarefas antigas não têm este campo. */
  priority?: Priority
  /** O meio dia em que foi concluída. É aí que fica na agenda; `start` guarda o bloco que estava planeado. */
  doneIn?: Slot
  /** Faz desta tarefa a regra de uma série (ver repeat.ts). */
  repeat?: Repeat | null
  /** Numa repetição em que se mexeu: a série e o dia em que calhava. */
  series?: string
  occurrence?: Day
  /** Só no registo das definições partilhadas. */
  accumulate?: boolean
  /** As apagadas ficam marcadas, para a sincronização não as trazer de volta. */
  deleted: boolean
  createdAt: number
  updatedAt: number
}

export type Draft = Pick<Task, 'title' | 'notes' | 'deadline' | 'deadlineAuto' | 'start' | 'halves' | 'priority' | 'repeat'>

export const HALF_NAMES = ['Manhã', 'Tarde'] as const
export const HALF_HOURS = ['09-13', '14-18'] as const
export const MAX_HALVES = 60

export function durationLabel(halves: number): string {
  if (halves === 1) return 'Meio dia'
  const days = Math.floor(halves / 2)
  return `${days} ${days === 1 ? 'dia' : 'dias'}${halves % 2 ? ' e meio' : ''}`
}

/**
 * Meios dias que a tarefa ocupa, seguidos. Salta os fins de semana e os feriados,
 * exceto aquele em que a própria tarefa foi marcada para começar.
 */
export function slotsOf(task: Pick<Task, 'start' | 'halves'>): Slot[] {
  if (!task.start) return []
  const { day: first, half: firstHalf } = task.start
  const slots: Slot[] = []
  let day = first
  let half = firstHalf
  while (slots.length < task.halves) {
    const chosen = day === first || (isWeekend(first) && isWeekend(day) && startOfWeek(day) === startOfWeek(first))
    if (!isOff(day) || chosen) slots.push({ day, half })
    if (half === 0) half = 1
    else {
      half = 0
      day = addDays(day, 1)
    }
  }
  return slots
}

export const endOf = (task: Pick<Task, 'start' | 'halves'>): Slot | null =>
  slotsOf(task).at(-1) ?? null

/**
 * A data limite ao pôr a tarefa num bloco: por defeito, o dia em que o último bloco acaba. A que foi
 * escolhida à mão não muda. Os avanços do modo acumular não passam por aqui.
 */
export function deadlineFor(
  { deadline, deadlineAuto, halves }: Pick<Task, 'deadline' | 'deadlineAuto' | 'halves'>, start: Slot | null,
): Pick<Task, 'deadline' | 'deadlineAuto'> {
  if (!(deadlineAuto ?? !deadline)) return { deadline, deadlineAuto }
  const end = endOf({ start, halves })
  return end ? { deadline: end.day, deadlineAuto: true } : { deadline: null, deadlineAuto: undefined }
}

/** A data limite, se disser alguma coisa que o bloco (ou o «Desde», se avançou) ainda não diga. */
export const tellingDeadline = (task: PlacedTask): Day | null =>
  task.deadlineAuto && (task.carriedFrom || endOf(task)?.day === task.deadline) ? null : task.deadline

/** Onde a tarefa tem de começar para a parte `part` ficar em `target`. */
export function startFor(halves: number, part: number, target: Slot): Slot {
  let start = target
  // Dois meios dias por dia, e folga para os fins de semana e feriados que se saltam.
  for (let i = 0; i < part * 3 + 14; i++) {
    const landed = slotsOf({ start, halves })[part - 1]
    // Largada num dia útil, não puxa o início para dentro do fim de semana ou de um feriado.
    const allowed = isOff(target.day) || !isOff(start.day)
    if (allowed && landed.day === target.day && landed.half === target.half) return start
    start = start.half === 1 ? { day: start.day, half: 0 } : { day: addDays(start.day, -1), half: 1 }
  }
  return target
}

/** Só conta a data limite escolhida à mão: a que a app põe é a do próprio bloco. */
export function endsAfterDeadline(task: Pick<Task, 'start' | 'halves' | 'deadline' | 'deadlineAuto'>): boolean {
  const end = endOf(task)
  return !task.deadlineAuto && !!end && !!task.deadline && end.day > task.deadline
}

/** O dia planeado (ou, sem ele, a data limite) já passou e ainda não está feita. */
export function isOverdue(task: Task, now: Day): boolean {
  if (task.done || task.deleted) return false
  const end = endOf(task)
  return end ? end.day < now : !!task.deadline && task.deadline < now
}

export type Status = 'done' | 'late' | 'now' | 'next' | 'unplanned'

const STARTS = [9, 14] as const
const ENDS = [13, 18] as const
const hasPassed = (slot: Slot, hours: readonly [number, number], day: Day, hour: number) =>
  slot.day < day || (slot.day === day && hour >= hours[slot.half])

/** O bloco já começou? */
export const isStarted = (slot: Slot, day: Day, hour: number) => hasPassed(slot, STARTS, day, hour)

/** Em que ponto está uma tarefa, a esta hora: conta o meio dia em que começa e aquele em que acaba. */
export function statusOf(task: PlacedTask, day: Day, hour: number): Status {
  if (task.done) return 'done'
  // Com data limite, é ela que conta; sem ela, conta o fim do bloco planeado.
  // Numa que avançou, só conta a escolhida à mão: a que a app pôs era a do bloco de onde veio.
  if (task.deadline && task.deadline < day && !(task.carriedFrom && task.deadlineAuto)) return 'late'
  const end = endOf(task)
  if (!task.start || !end) return 'unplanned'
  const passed = (slot: Slot, hours: readonly [number, number]) => hasPassed(slot, hours, day, hour)
  if (task.carriedFrom || task.waiting) return 'now'
  if (!task.deadline && passed(end, ENDS)) return 'late'
  return passed(task.start, STARTS) ? 'now' : 'next'
}

export const byUrgency = (a: Task, b: Task) =>
  (b.priority ?? 0) - (a.priority ?? 0) ||
  (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.createdAt - b.createdAt

/** Uma concluída ocupa só o meio dia em que foi concluída, seja qual for a duração. */
export const isDoneBlock = (task: Task) => task.done && !!task.doneIn && !!task.start

export interface Entry { task: PlacedTask; part: number }

/** O que está escrito num meio dia: primeiro o que falta fazer. */
export function entriesAt(tasks: Task[], slot: Slot): Entry[] {
  const entries: Entry[] = []
  for (const task of tasks) {
    if (task.deleted) continue
    const index = (isDoneBlock(task) ? [task.start!] : slotsOf(task)).findIndex((s) => s.day === slot.day && s.half === slot.half)
    if (index >= 0) entries.push({ task, part: index + 1 })
  }
  return entries.sort((a, b) => Number(a.task.done) - Number(b.task.done) || byUrgency(a.task, b.task))
}

export const overdue = (tasks: PlacedTask[], now: Day) => tasks.filter((t) => !t.agendaOnly && isOverdue(t, now)).sort(byUrgency)

const slotKey = ({ start }: Pick<Task, 'start'>) => (start ? `${start.day}${start.half}` : '9999')

/** Primeiro a data limite mais próxima; na mesma data, a prioridade mais alta. As sem data limite vão para o fim. */
const byDeadline = (a: Task, b: Task) =>
  (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || (b.priority ?? 0) - (a.priority ?? 0) ||
  slotKey(a).localeCompare(slotKey(b)) || a.createdAt - b.createdAt

/** O bloco planeado ou a data limite já passaram. A acumular, conta o bloco de onde a tarefa veio. */
export function isMissed(task: PlacedTask, day: Day, hour: number): boolean {
  if (task.done || task.deleted) return false
  const end = !task.waiting && endOf(task)
  return !!task.carriedFrom || (!!task.deadline && task.deadline < day) || (!!end && hasPassed(end, ENDS, day, hour))
}

/** «Em atraso»: o que ficou para trás. */
export const missed = (tasks: PlacedTask[], day: Day, hour: number) =>
  tasks.filter((t) => !t.agendaOnly && isMissed(t, day, hour)).sort(byDeadline)

/** «Em aberto»: tudo o que falta fazer, com ou sem bloco. De cada série, além da falhada, só a próxima vez. */
export function planned(tasks: PlacedTask[], day: Day, hour: number): PlacedTask[] {
  const next = new Map<string, PlacedTask>()
  const list = tasks.filter((t) => !t.agendaOnly && !t.deleted && !t.done)
  const isNext = (t: PlacedTask) => !!t.rule && !!t.start && !isMissed(t, day, hour)
  for (const task of list.filter(isNext)) {
    const known = next.get(task.series!)
    if (!known || slotKey(task) < slotKey(known)) next.set(task.series!, task)
  }
  return list.filter((t) => !isNext(t) || next.get(t.series!) === t).sort(byDeadline)
}

export const completed = (tasks: Task[]) =>
  tasks.filter((t) => !t.deleted && t.done).sort((a, b) => b.updatedAt - a.updatedAt)

/** Uma tarefa como se mostra. Estes campos calculam-se e nunca se gravam. */
export type PlacedTask = Task & {
  /** O bloco gravado, se avançou para o presente. */
  carriedFrom?: Slot
  /** O último bloco onde a pessoa a pôs, sem contar com os avanços. É o que se mostra em «Desde». */
  since?: Slot
  /** A acumular, a tarde já acabou mas o dia ainda não: continua no mesmo sítio e a tempo. */
  waiting?: boolean
  /** A regra da série, numa repetição. */
  rule?: Repeat
  /** Só se vê no seu dia, e não nas listas do que há para fazer. */
  agendaOnly?: boolean
}

/** O bloco útil para onde se avança: a manhã até às 13:00 e a tarde até à meia-noite. Ao fim de semana e nos feriados, é a manhã do dia útil seguinte. */
export function currentSlot(day: Day, hour: number): Slot {
  if (!isOff(day)) return { day, half: hour < ENDS[0] ? 0 : 1 }
  while (isOff(day)) day = addDays(day, 1)
  return { day, half: 0 }
}

/** Neste bloco, uma tarefa por concluir avançaria logo? Só a acumular; a que acaba hoje à tarde ainda espera pela meia-noite. */
export function advances(task: Pick<Task, 'start' | 'halves'>, day: Day, hour: number, accumulate: boolean): boolean {
  const end = endOf(task)
  return accumulate && !!end && hasPassed(end, ENDS, day, hour) && !(end.day === day && end.half === 1)
}

/**
 * Onde se mostra uma tarefa. As concluídas ficam no meio dia em que foram concluídas. A acumular para
 * o presente, uma tarefa que ficou por fazer avança só o suficiente para a última parte ficar no bloco atual;
 * as outras partes ficam antes dela. A que acaba à tarde só avança à meia-noite.
 * Calcula-se pelas horas e não se grava a cada avanço: assim dá o mesmo com a app fechada e em todos os
 * dispositivos, sem alterações que choquem ao sincronizar. O que fica gravado é `lastStart`.
 */
export function place(task: PlacedTask, day: Day, hour: number, accumulate: boolean): PlacedTask {
  if (task.deleted) return task
  if (task.done) return task.doneIn ? { ...task, start: task.doneIn } : task
  const end = endOf(task)
  // A data que a app pôs é sempre a do bloco, mesmo que um feriado entretanto o tenha feito acabar mais tarde.
  if (end && task.deadlineAuto && !task.chosen && task.deadline !== end.day) task = { ...task, deadline: end.day }
  if (!accumulate || !end || task.agendaOnly || !hasPassed(end, ENDS, day, hour)) return task
  if (!advances(task, day, hour, accumulate)) return { ...task, waiting: true }
  return { ...task, start: startFor(task.halves, task.halves, currentSlot(day, hour)), carriedFrom: task.start!, since: task.chosen ?? end }
}

/** Onde uma tarefa que avançou começava antes do último avanço: em princípio, o bloco útil anterior. */
export function lastStart(task: PlacedTask, day: Day, hour: number): Slot | null {
  if (!task.carriedFrom) return task.start
  const { day: today, half } = currentSlot(day, hour)
  let before: Slot = { day: today, half: 0 }
  if (half === 0) {
    before = { day: addDays(today, -1), half: 1 }
    while (isOff(before.day)) before.day = addDays(before.day, -1)
  }
  const planned = endOf({ start: task.carriedFrom, halves: task.halves })
  return slotKey({ start: before }) <= slotKey({ start: planned }) ? task.carriedFrom : startFor(task.halves, task.halves, before)
}

/** O meio dia em que se está a trabalhar ou, fora de horas, o último que acabou. */
export function workedSlot(day: Day, hour: number): Slot {
  if (hour >= STARTS[1]) return { day, half: 1 }
  if (hour >= STARTS[0]) return { day, half: 0 }
  let before = addDays(day, -1)
  while (isOff(before)) before = addDays(before, -1)
  return { day: before, half: 1 }
}

/**
 * O que muda ao concluir ou reabrir. Ao reabrir, volta ao bloco em `start`.
 * Sem acumular, uma tarefa cujo bloco já passou fica concluída nesse bloco, e não a esta hora.
 */
export function completion(
  task: Pick<Task, 'start' | 'halves'>, done: boolean, day: Day, hour: number, accumulate: boolean,
): Partial<Task> {
  if (!done) return { done, doneIn: undefined }
  const end = endOf(task)
  return { done, doneIn: !accumulate && end && hasPassed(end, ENDS, day, hour) ? end : workedSlot(day, hour) }
}

/**
 * As definições partilhadas entre dispositivos vão num registo com a forma de uma tarefa apagada:
 * sincroniza-se e junta-se como as outras, e as versões anteriores da app ignoram-no.
 */
export const SHARED_SETTINGS = 'definicoes'

export const accumulates = (tasks: Task[]) => !!tasks.find((t) => t.id === SHARED_SETTINGS)?.accumulate

export function setAccumulate(tasks: Task[], accumulate: boolean, now = Date.now()): Task {
  const existing = tasks.find((t) => t.id === SHARED_SETTINGS)
  if (existing) return changeTask(existing, { accumulate }, now)
  return {
    id: SHARED_SETTINGS, title: '', notes: '', deadline: null, start: null, halves: 1,
    done: false, deleted: true, createdAt: now, updatedAt: now, accumulate,
  }
}

export function createTask(draft: Draft, now = Date.now()): Task {
  return { ...draft, id: crypto.randomUUID(), done: false, deleted: false, createdAt: now, updatedAt: now }
}

/** Cada alteração fica sempre mais recente do que a anterior, mesmo com o relógio atrasado. */
export function changeTask(task: Task, changes: Partial<Task>, now = Date.now()): Task {
  return { ...task, ...changes, updatedAt: Math.max(now, task.updatedAt + 1) }
}

/** O conteúdo de uma tarefa como texto, sempre pela mesma ordem. */
const content = (task: Task) =>
  JSON.stringify(task, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value)

/** Em caso de empate decide o conteúdo, para todos os dispositivos escolherem a mesma versão. */
export const isNewer = (task: Task, existing: Task): boolean =>
  task.updatedAt !== existing.updatedAt ? task.updatedAt > existing.updatedAt : content(task) > content(existing)

export function sameTasks(a: Task[], b: Task[]): boolean {
  if (a.length !== b.length) return false
  const byId = new Map(b.map((task) => [task.id, content(task)]))
  return a.every((task) => byId.get(task.id) === content(task))
}

/** Junta duas listas tarefa a tarefa: fica a alteração mais recente. */
export function mergeTasks(current: Task[], incoming: Task[]): { tasks: Task[]; changed: Task[] } {
  const byId = new Map(current.map((t) => [t.id, t]))
  const changed = new Map<string, Task>()
  for (const task of incoming) {
    const existing = byId.get(task.id)
    if (existing && !isNewer(task, existing)) continue
    byId.set(task.id, task)
    changed.set(task.id, task)
  }
  return { tasks: [...byId.values()], changed: [...changed.values()] }
}

const INTERVALS = ['day', 'workday', 'week', 'fortnight', 'month', 'year']
const isRepeat = (value: unknown) => {
  const { every, until } = value as Record<string, unknown>
  return INTERVALS.includes(every as string) && (until === null || isDay(until))
}

export function isTask(value: unknown): value is Task {
  if (typeof value !== 'object' || value === null) return false
  const t = value as Record<string, unknown>
  const isSlot = (value: unknown) => {
    const slot = value as Record<string, unknown> | null
    return typeof slot === 'object' && slot !== null && isDay(slot.day) && (slot.half === 0 || slot.half === 1)
  }
  return (
    typeof t.id === 'string' && t.id !== '' &&
    typeof t.title === 'string' && typeof t.notes === 'string' &&
    (t.deadline === null || isDay(t.deadline)) &&
    (t.deadlineAuto === undefined || typeof t.deadlineAuto === 'boolean') &&
    (t.start === null || isSlot(t.start)) &&
    (t.doneIn === undefined || isSlot(t.doneIn)) &&
    (t.chosen === undefined || isSlot(t.chosen)) &&
    (t.priority === undefined || [0, 1, 2, 3].includes(t.priority as number)) &&
    (t.repeat === undefined || t.repeat === null || isRepeat(t.repeat)) &&
    (t.series === undefined || (typeof t.series === 'string' && isDay(t.occurrence))) &&
    (t.accumulate === undefined || typeof t.accumulate === 'boolean') &&
    Number.isInteger(t.halves) && (t.halves as number) >= 1 && (t.halves as number) <= MAX_HALVES &&
    typeof t.done === 'boolean' && typeof t.deleted === 'boolean' &&
    Number.isFinite(t.createdAt) && Number.isFinite(t.updatedAt)
  )
}
