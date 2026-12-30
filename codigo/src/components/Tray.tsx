import { durationLabel, HALF_NAMES, startFor, type Slot, type Status, type Task } from '../lib/tasks'
import { longDate, shortDate, type Day } from '../lib/days'
import type { Drag, Handle } from '../lib/useDrag'
import { Plus } from './icons'
import { PriorityMark } from './Priority'

const UNPLANNED = 'unplanned'

export type Move = (task: Task, start: Slot | null) => void

export const zoneOf = ({ day, half }: Slot) => `${day}-${half}`

export const movedText = (start: Slot | null) =>
  start
    ? `Passou para ${longDate(start.day).toLowerCase()}, ${HALF_NAMES[start.half].toLowerCase()}`
    : 'Passou para «Por planear»'

/** O que acontece ao largar a parte `part` de uma tarefa numa zona. A parte 0 é a tarefa inteira, vinda de uma lista. */
export function drop(tasks: Task[], onMove: Move, dragged: Task, part: number, zone: string) {
  const task = tasks.find((t) => t.id === dragged.id)
  if (!task) return
  const target: Slot = { day: zone.slice(0, 10), half: zone.endsWith('1') ? 1 : 0 }
  if (zone === UNPLANNED) {
    if (task.start && part > 0 && !task.done) onMove(task, null)
    return
  }
  const start = task.done ? target : startFor(task.halves, part || 1, target)
  if (start.day !== task.start?.day || start.half !== task.start.half) onMove(task, start)
}

interface Props {
  /** As que esperam por um bloco. */
  tasks: Task[]
  now: Day
  drag: Drag | null
  handle: Handle
  status: (task: Task) => Status
  onOpen: (task: Task) => void
  onAdd: () => void
}

/** As tarefas à espera de um bloco, à mão para arrastar para um meio dia. */
export function Tray({ tasks, now, drag, handle, status, onOpen, onAdd }: Props) {
  return (
    <section className="tray" data-drop={UNPLANNED} data-over={drag?.over === UNPLANNED || undefined}>
      <h2>Por fazer</h2>
      <div>
        {tasks.map((task) => (
          <button key={task.id} className="block" data-dragged={drag?.task.id === task.id || undefined}
            data-status={status(task)} data-priority={task.priority || undefined}
            onClick={() => onOpen(task)} {...handle(task, 0)}>
            <span className="title"><PriorityMark task={task} />{task.title}</span>
            <span className="meta">
              {task.start && <span>Estava para {shortDate(task.start.day, now)}</span>}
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
