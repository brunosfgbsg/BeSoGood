import { shortDate, type Day } from '../lib/days'
import { durationLabel, endsAfterDeadline, isDoneBlock, isOverdue, tellingDeadline, type PlacedTask, type Status, type Task } from '../lib/tasks'
import type { Handle } from '../lib/useDrag'
import { Check } from './icons'
import { PriorityMark, RepeatMark } from './Priority'
import { SlotMark } from './SlotMark'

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
  /** Fora da página de um dia, diz também se já tem bloco, e qual. */
  showStart?: boolean
  /** Um bocado das notas, na pesquisa. */
  note?: string
  children?: React.ReactNode
}

export function TaskRow({ task, now, part, showStart, note, onOpen, onToggle, status, dragged, handle, children }: Props) {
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
          {showStart && <SlotMark task={task} now={now} />}
          <span>
            {durationLabel(task.halves)}
            {part && task.halves > 1 && !isDoneBlock(task) ? `, parte ${part} de ${task.halves}` : ''}
          </span>
          <RepeatMark task={task} />
          {task.carriedFrom && <span>Desde {shortDate(task.carriedFrom.day, now)}</span>}
          {tellingDeadline(task) && (
            <span className={late ? 'late' : undefined}>
              {!task.done && !isOverdue(task, now) && endsAfterDeadline(task)
                ? `Acaba depois do limite, ${shortDate(task.deadline!, now)}`
                : `Limite ${shortDate(task.deadline!, now)}`}
            </span>
          )}
        </span>
        {note && <span className="note">{note}</span>}
      </button>
      {children}
    </li>
  )
}
