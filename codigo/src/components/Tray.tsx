import { durationLabel, HALF_NAMES, startFor, unplanned, type Slot, type Task } from '../lib/tasks'
import { longDate, shortDate, type Day } from '../lib/days'
import type { Drag, Handle } from '../lib/useDrag'
import { Plus } from './icons'

const UNPLANNED = 'unplanned'

export type Move = (task: Task, start: Slot | null) => void

export const zoneOf = ({ day, half }: Slot) => `${day}-${half}`

export const movedText = (start: Slot | null) =>
  start
    ? `Passou para ${longDate(start.day).toLowerCase()}, ${HALF_NAMES[start.half].toLowerCase()}`
    : 'Passou para «Por planear»'

/** O que acontece ao largar a parte `part` de uma tarefa numa zona. */
export function drop(tasks: Task[], onMove: Move, dragged: Task, part: number, zone: string) {
  const task = tasks.find((t) => t.id === dragged.id)
  if (!task) return
  if (zone === UNPLANNED) {
    if (task.start) onMove(task, null)
    return
  }
  const start = startFor(task.halves, part, { day: zone.slice(0, 10), half: zone.endsWith('1') ? 1 : 0 })
  if (start.day !== task.start?.day || start.half !== task.start.half) onMove(task, start)
}

interface Props {
  tasks: Task[]
  now: Day
  drag: Drag | null
  handle: Handle
  onOpen: (task: Task) => void
  onAdd: () => void
}

/** As tarefas por planear, à mão para arrastar para um meio dia. */
export function Tray({ tasks, now, drag, handle, onOpen, onAdd }: Props) {
  return (
    <section className="tray" data-drop={UNPLANNED} data-over={drag?.over === UNPLANNED || undefined}>
      <h2>Por planear</h2>
      <div>
        {unplanned(tasks).map((task) => (
          <button key={task.id} className="block" data-dragged={drag?.task.id === task.id || undefined}
            data-status={task.deadline && task.deadline < now ? 'late' : undefined}
            onClick={() => onOpen(task)} {...handle(task, 1)}>
            <span className="title">{task.title}</span>
            <span className="meta">
              {task.halves > 1 && <span>{durationLabel(task.halves)}</span>}
              {task.deadline && <span>Limite {shortDate(task.deadline, now)}</span>}
            </span>
          </button>
        ))}
        <button className="add" onClick={onAdd}><Plus /> Escrever tarefa</button>
      </div>
    </section>
  )
}

export const Ghost = ({ drag }: { drag: Drag | null }) =>
  drag && <div className="ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.task.title}</div>
