import { addDays, isDay, isWeekend, startOfWeek, type Day } from './days'

/** 0 = manhã (09-13), 1 = tarde (14-18). */
export type Half = 0 | 1
export interface Slot { day: Day; half: Half }

export interface Task {
  id: string
  title: string
  notes: string
  /** Até quando tem de estar feita. */
  deadline: Day | null
  /** Quando começa; null enquanto está por planear. */
  start: Slot | null
  /** Duração em meios dias. */
  halves: number
  done: boolean
  /** As apagadas ficam marcadas, para a sincronização não as trazer de volta. */
  deleted: boolean
  createdAt: number
  updatedAt: number
}

export type Draft = Pick<Task, 'title' | 'notes' | 'deadline' | 'start' | 'halves'>

export const HALF_NAMES = ['Manhã', 'Tarde'] as const
export const HALF_HOURS = ['09-13', '14-18'] as const
export const MAX_HALVES = 60

export function durationLabel(halves: number): string {
  if (halves === 1) return 'Meio dia'
  const days = Math.floor(halves / 2)
  return `${days} ${days === 1 ? 'dia' : 'dias'}${halves % 2 ? ' e meio' : ''}`
}

/**
 * Meios dias que a tarefa ocupa, seguidos. Salta os fins de semana,
 * exceto aquele em que a própria tarefa foi marcada para começar.
 */
export function slotsOf(task: Pick<Task, 'start' | 'halves'>): Slot[] {
  if (!task.start) return []
  const { day: first, half: firstHalf } = task.start
  const slots: Slot[] = []
  let day = first
  let half = firstHalf
  while (slots.length < task.halves) {
    const chosenWeekend = isWeekend(first) && startOfWeek(day) === startOfWeek(first)
    if (!isWeekend(day) || chosenWeekend) slots.push({ day, half })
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

/** Onde a tarefa tem de começar para a parte `part` ficar em `target`. */
export function startFor(halves: number, part: number, target: Slot): Slot {
  let start = target
  // Dois meios dias por dia, e folga para os fins de semana que se saltam.
  for (let i = 0; i < part * 3 + 6; i++) {
    const landed = slotsOf({ start, halves })[part - 1]
    // Largada num dia útil, não puxa o início para dentro do fim de semana.
    const allowed = isWeekend(target.day) || !isWeekend(start.day)
    if (allowed && landed.day === target.day && landed.half === target.half) return start
    start = start.half === 1 ? { day: start.day, half: 0 } : { day: addDays(start.day, -1), half: 1 }
  }
  return target
}

export function endsAfterDeadline(task: Pick<Task, 'start' | 'halves' | 'deadline'>): boolean {
  const end = endOf(task)
  return !!end && !!task.deadline && end.day > task.deadline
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

/** Em que ponto está uma tarefa, a esta hora: conta o meio dia em que começa e aquele em que acaba. */
export function statusOf(task: Task, day: Day, hour: number): Status {
  if (task.done) return 'done'
  // Com data limite, é ela que conta; sem ela, conta o fim do bloco planeado.
  if (task.deadline && task.deadline < day) return 'late'
  const end = endOf(task)
  if (!task.start || !end) return 'unplanned'
  const passed = (slot: Slot, hours: readonly [number, number]) =>
    slot.day < day || (slot.day === day && hour >= hours[slot.half])
  if (!task.deadline && passed(end, ENDS)) return 'late'
  return passed(task.start, STARTS) ? 'now' : 'next'
}

const byDeadline = (a: Task, b: Task) =>
  (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.createdAt - b.createdAt

export interface Entry { task: Task; part: number }

/** O que está escrito num meio dia: primeiro o que falta fazer. */
export function entriesAt(tasks: Task[], slot: Slot): Entry[] {
  const entries: Entry[] = []
  for (const task of tasks) {
    if (task.deleted) continue
    const index = slotsOf(task).findIndex((s) => s.day === slot.day && s.half === slot.half)
    if (index >= 0) entries.push({ task, part: index + 1 })
  }
  return entries.sort((a, b) => Number(a.task.done) - Number(b.task.done) || byDeadline(a.task, b.task))
}

export const overdue = (tasks: Task[], now: Day) => tasks.filter((t) => isOverdue(t, now)).sort(byDeadline)

export const unplanned = (tasks: Task[]) =>
  tasks.filter((t) => !t.deleted && !t.done && !t.start).sort(byDeadline)

const slotKey = ({ start }: Task) => (start ? `${start.day}${start.half}` : '9999')

/** Tudo o que falta fazer, pela ordem em que está planeado. */
export const pending = (tasks: Task[]) =>
  tasks.filter((t) => !t.deleted && !t.done).sort((a, b) => slotKey(a).localeCompare(slotKey(b)) || byDeadline(a, b))

/** À espera de um bloco: as que ficaram por fazer num bloco que já passou e as que não têm nenhum. */
export const waiting = (tasks: Task[], day: Day, hour: number) => {
  const missed = (task: Task) => {
    const end = endOf(task)
    return !!end && (end.day < day || (end.day === day && hour >= ENDS[end.half]))
  }
  return [...pending(tasks).filter(missed), ...unplanned(tasks)]
}

export const completed = (tasks: Task[]) =>
  tasks.filter((t) => !t.deleted && t.done).sort((a, b) => b.updatedAt - a.updatedAt)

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

export function isTask(value: unknown): value is Task {
  if (typeof value !== 'object' || value === null) return false
  const t = value as Record<string, unknown>
  const start = t.start as Record<string, unknown> | null
  return (
    typeof t.id === 'string' && t.id !== '' &&
    typeof t.title === 'string' && typeof t.notes === 'string' &&
    (t.deadline === null || isDay(t.deadline)) &&
    (start === null ||
      (typeof start === 'object' && isDay(start.day) && (start.half === 0 || start.half === 1))) &&
    Number.isInteger(t.halves) && (t.halves as number) >= 1 && (t.halves as number) <= MAX_HALVES &&
    typeof t.done === 'boolean' && typeof t.deleted === 'boolean' &&
    Number.isFinite(t.createdAt) && Number.isFinite(t.updatedAt)
  )
}
