import { addDays, isDay, type Day } from './days'
import { isOff } from './holidays'
import { addMonths } from './month'
import {
  changeTask, createTask, currentSlot, endOf, isStarted, lastStart, place, setAccumulate, type Draft, type PlacedTask, type Repeat, type Slot, type Task,
} from './tasks'

/*
 * Uma tarefa com `repeat` é a regra de uma série. As repetições calculam-se ao mostrar e só se gravam
 * quando se mexe numa delas. O id de cada uma sai da série e do dia, por isso dois dispositivos
 * sem rede que mexam na mesma repetição gravam a mesma tarefa, e não duas.
 */

export const REPEAT_NAMES: Record<Repeat['every'], string> = {
  day: 'Todos os dias',
  workday: 'Dias úteis',
  week: 'Todas as semanas',
  fortnight: 'Cada 2 semanas',
  month: 'Todos os meses',
  year: 'Todos os anos',
}
/** A maior distância entre duas repetições seguidas, em dias. */
const GAP: Record<Repeat['every'], number> = { day: 1, workday: 7, week: 7, fortnight: 14, month: 31, year: 366 }
/** O mais que uma tarefa pode durar, com os fins de semana e feriados que salta. */
const LONGEST = 60

const daysBetween = (a: Day, b: Day) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const max = (a: Day, b: Day) => (a > b ? a : b)
const min = (a: Day, b: Day) => (a < b ? a : b)

/** Os dias em que a série calha, de `from` a `to`. O primeiro conta sempre, mesmo ao fim de semana ou num feriado. */
export function datesOf({ every, until }: Repeat, first: Day, from: Day, to: Day): Day[] {
  const start = max(first, from)
  const end = until ? min(until, to) : to
  const days: Day[] = []
  if (every === 'month' || every === 'year') {
    const months = every === 'month' ? 1 : 12
    const skipped = Math.max(0, Math.floor(daysBetween(first, start) / (months * 31)))
    for (let n = skipped; ; n++) {
      const day = addMonths(first, n * months)
      if (day > end) return days
      if (day >= start) days.push(day)
    }
  }
  const step = every === 'week' ? 7 : every === 'fortnight' ? 14 : 1
  let day = addDays(first, Math.ceil(daysBetween(first, start) / step) * step)
  for (; day <= end; day = addDays(day, step)) if (every !== 'workday' || !isOff(day) || day === first) days.push(day)
  return days
}

const idOf = (series: string, day: Day) => `${series}@${day}`

function occurrence(series: Task, day: Day): Task {
  const { repeat: _, ...task } = series
  const start = { day, half: series.start!.half }
  return {
    ...task,
    id: idOf(series.id, day),
    series: series.id,
    done: false,
    doneIn: undefined,
    chosen: undefined,
    occurrence: day,
    start,
    deadline: series.deadlineAuto
      ? endOf({ start, halves: series.halves })!.day
      : series.deadline && addDays(day, daysBetween(series.start!.day, series.deadline)),
  }
}

const isSeries = (task: Task) => !!task.repeat && !!task.start && !task.deleted

/** A tarefa como está gravada ou, se for uma repetição em que ainda não se mexeu, como sai da série. */
export function storedTask(tasks: Task[], id: string): Task | undefined {
  const stored = tasks.find((t) => t.id === id)
  if (stored) return stored
  const at = id.lastIndexOf('@')
  const series = tasks.find((t) => t.id === id.slice(0, at))
  const day = id.slice(at + 1)
  return at > 0 && series?.repeat && series.start && isDay(day) ? occurrence(series, day) : undefined
}

const key = (slot: Slot) => `${slot.day}${slot.half}`

/**
 * Troca cada série pelas suas repetições: as que calham entre `from` e `to`, e as que estão à volta de hoje.
 * Nas listas só entram duas: a última que começou, se estiver por fazer, e a seguinte. Assim, uma tarefa
 * diária esquecida durante um mês não aparece trinta vezes; as antigas ficam só na agenda, no seu dia.
 */
export function expand(
  tasks: Task[], now: Day, hour: number, from: Day, to: Day, accumulate: boolean,
): PlacedTask[] {
  const series = tasks.filter(isSeries)
  const ids = new Set(series.map((t) => t.id))
  const touched = new Map<string, Task[]>()
  const result: PlacedTask[] = []
  for (const task of tasks) {
    if (ids.has(task.id)) continue
    if (!task.series || !ids.has(task.series)) result.push(task)
    else touched.set(task.series, [...(touched.get(task.series) ?? []), task])
  }
  // A acumular, uma falhada só avança se não houver já outra da mesma série no bloco para onde ia.
  const current = key(currentSlot(now, hour))
  const hasStarted = (slot: Slot) => isStarted(slot, now, hour) || (accumulate && key(slot) <= current)

  for (const master of series) {
    const rule = master.repeat!
    const first = master.start!.day
    const gap = GAP[rule.every] * 2
    const around = rule.until ? min(now, rule.until) : now
    const stored = touched.get(master.id) ?? []
    const known = new Set(stored.map((t) => t.id))
    const days = new Set([
      ...datesOf(rule, first, addDays(from, -LONGEST), to),
      ...datesOf(rule, first, addDays(around, -gap), addDays(around, gap)),
    ])
    const all = [
      ...stored.filter((t) => !t.deleted),
      ...[...days].filter((day) => !known.has(idOf(master.id, day))).map((day) => occurrence(master, day)),
    ]
    const planned = all.filter((t) => t.start).sort((a, b) => (key(a.start!) < key(b.start!) ? -1 : 1))
    const latest = planned.findLast((t) => hasStarted(t.start!))
    const next = planned.find((t) => !t.done && !hasStarted(t.start!))
    for (const task of all)
      result.push({
        ...task, rule, ...(task.start && !task.done && task !== latest && task !== next && { agendaOnly: true }),
      })
  }
  return result
}

/**
 * Liga ou desliga o modo acumular. Ao desligar, o que tinha avançado fica gravado no último bloco em que
 * esteve antes do bloco atual, e é lá que passa a estar.
 */
export function switchMode(tasks: Task[], on: boolean, now: Day, hour: number, at = Date.now()): Task[] {
  const settings = setAccumulate(tasks, on, at)
  if (on) return [settings]
  const moved = expand(tasks, now, hour, now, now, true)
    .map((task) => place(task, now, hour, true))
    .filter((task) => task.carriedFrom)
    .map((task) => ({ stored: storedTask(tasks, task.id)!, start: lastStart(task, now, hour)!, chosen: task.since }))
    .filter(({ stored, start }) => key(stored.start!) !== key(start))
  return [settings, ...moved.map(({ stored, start, chosen }) => changeTask(stored, { start, chosen }, at))]
}

/**
 * Muda (ou apaga, sem `next`) uma repetição e todas as seguintes: a série acaba na véspera e, se for
 * caso disso, começa outra. As que já foram feitas ficam como estão.
 */
export function changeFollowing(tasks: Task[], task: Task, next: Draft | null, now = Date.now()): Task[] {
  const master = tasks.find((t) => t.id === task.series)
  if (!master?.repeat || !master.start || !task.occurrence) return []
  const from = task.occurrence
  const isFirst = datesOf(master.repeat, master.start.day, master.start.day, addDays(from, -1)).length === 0
  const changed = [
    changeTask(master, isFirst ? { deleted: true } : { repeat: { ...master.repeat, until: addDays(from, -1) } }, now),
    ...tasks
      .filter((t) => t.series === master.id && t.occurrence! >= from && !t.done && !t.deleted)
      .map((t) => changeTask(t, { deleted: true }, now)),
  ]
  if (next) {
    const id = `${master.id}/${from}`
    const before = tasks.find((t) => t.id === id)
    changed.push({ ...createTask(next, Math.max(now, (before?.updatedAt ?? 0) + 1)), id })
  }
  return changed
}
