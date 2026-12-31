import { addDays, startOfWeek, type Day } from './days'
import { byUrgency, isDoneBlock, slotsOf, type Half, type PlacedTask } from './tasks'

const pad = (n: number) => String(n).padStart(2, '0')

export const startOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`

/** O mesmo dia, `n` meses depois. A 31, nos meses mais curtos, passa para o último dia. */
export function addMonths(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0))
  return `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(Math.min(d, last.getUTCDate()))}`
}

export const endOfMonth = (day: Day): Day => addDays(addMonths(startOfMonth(day), 1), -1)

/** As semanas inteiras, de segunda a domingo, que cobrem o mês de `day`. */
export function monthRange(day: Day): { from: Day; to: Day } {
  return { from: startOfWeek(startOfMonth(day)), to: addDays(startOfWeek(endOfMonth(day)), 6) }
}

export function daysOf({ from, to }: { from: Day; to: Day }): Day[] {
  const days: Day[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

/** Uma tarefa num dia do mês. Sem `half`, é só a data limite que calha nesse dia. */
export interface MonthItem { task: PlacedTask; half?: Half; part?: number; deadline: boolean }

/** Primeiro o que falta fazer, do mais prioritário para o menos; depois as datas limite; no fim, as concluídas. */
const order = (item: MonthItem) => (item.task.done ? 2 : item.half === undefined ? 1 : 0)
const byImportance = (a: MonthItem, b: MonthItem) =>
  order(a) - order(b) || (b.task.priority ?? 0) - (a.task.priority ?? 0) ||
  (a.half ?? 0) - (b.half ?? 0) || byUrgency(a.task, b.task)

/** As tarefas de cada dia, uma vez por dia mesmo que ocupem a manhã e a tarde. */
export function tasksByDay(tasks: PlacedTask[], { from, to }: { from: Day; to: Day }): Map<Day, MonthItem[]> {
  const days = new Map<Day, MonthItem[]>()
  const add = (day: Day, item: MonthItem) => {
    if (day < from || day > to) return
    const items = days.get(day)
    if (items) items.push(item)
    else days.set(day, [item])
  }
  for (const task of tasks) {
    if (task.deleted) continue
    const seen = new Set<Day>()
    // A que veio do bloco não acrescenta nada: a tarefa já lá está.
    const limit = task.done || task.deadlineAuto ? null : task.deadline
    const slots = isDoneBlock(task) ? [task.start!] : slotsOf(task)
    slots.forEach(({ day, half }, i) => {
      if (seen.has(day)) return
      seen.add(day)
      add(day, { task, half, part: i + 1, deadline: day === limit })
    })
    if (limit && !seen.has(limit)) add(limit, { task, deadline: true })
  }
  for (const items of days.values()) items.sort(byImportance)
  return days
}

/**
 * O que se escreve num dia com `lines` linhas. As tarefas ocupam-nas primeiro, e os compromissos ficam com
 * as que sobrarem. Se não couber tudo, a última linha diz quantos faltam.
 */
export function fit(tasks: number, events: number, lines: number): { tasks: number; events: number; hidden: number } {
  const total = tasks + events
  const room = total <= lines ? total : Math.max(0, lines - 1)
  const shown = Math.min(tasks, room)
  return { tasks: shown, events: room - shown, hidden: total - room }
}
