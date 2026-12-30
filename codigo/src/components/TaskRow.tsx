import { shortDate, weekdayShort, type Day } from '../lib/days'
import { durationLabel, endsAfterDeadline, HALF_NAMES, isDoneBlock, isOverdue, type PlacedTask, type Status, type Task } from '../lib/tasks'
import type { Handle } from '../lib/useDrag'
import { Check } from './icons'
import { PriorityMark, RepeatMark } from './Priority'

interface DragProps { dragged?: boolean; handle?: ReturnType<Handle> }

export interface TaskActions {
  onOpen: (task: Task) => void
  onToggle: (task: Task) => void
  status: (task: Task) => Status
}

interface Props extends TaskActions, DragProps {
  task: PlacedTask
  now: Day
  /** Em que meio dia da tarefa estamos, quando ela ocupa vários. */
  part?: number
  /** Fora da página de um dia, diz também para quando está planeada. */
  showStart?: boolean
  children?: React.ReactNode
}

export function TaskRow({ task, now, part, showStart, onOpen, onToggle, status, dragged, handle, children }: Props) {
  const late = !task.done && !!task.deadline && (task.deadline < now || endsAfterDeadline(task))
  return (
    <li className="task" data-status={status(task)} data-priority={task.priority || undefined} data-done={task.done || undefined}
      data-dragged={dragged || undefined}>
      <button
        className="tick"
        role="checkbox"
        aria-checked={task.done}
        aria-label={`Feita: ${task.title}`}
        onClick={() => onToggle(task)}
      >
        <span>{task.done && <Check />}</span>
      </button>
      <button className="body" onClick={() => onOpen(task)} {...handle}>
        <span className="title"><PriorityMark task={task} />{task.title}</span>
        <span className="meta">
          {showStart && task.start && (
            <span>
              {weekdayShort(task.start.day)}, {shortDate(task.start.day, now)}, {HALF_NAMES[task.start.half].toLowerCase()}
            </span>
          )}
          <span>
            {durationLabel(task.halves)}
            {part && task.halves > 1 && !isDoneBlock(task) ? `, parte ${part} de ${task.halves}` : ''}
          </span>
          <RepeatMark task={task} />
          {task.carriedFrom && <span>Desde {shortDate(task.carriedFrom.day, now)}</span>}
          {task.deadline && (
            <span className={late ? 'late' : undefined}>
              {!task.done && !isOverdue(task, now) && endsAfterDeadline(task)
                ? `Acaba depois do limite, ${shortDate(task.deadline, now)}`
                : `Limite ${shortDate(task.deadline, now)}`}
            </span>
          )}
        </span>
      </button>
      {children}
    </li>
  )
}
