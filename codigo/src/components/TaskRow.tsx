import { shortDate, type Day } from '../lib/days'
import { durationLabel, endsAfterDeadline, isOverdue, type Task } from '../lib/tasks'
import { Check } from './icons'

export interface TaskActions {
  onOpen: (task: Task) => void
  onToggle: (task: Task) => void
}

interface Props extends TaskActions {
  task: Task
  now: Day
  /** Em que meio dia da tarefa estamos, quando ela ocupa vários. */
  part?: number
  children?: React.ReactNode
}

export function TaskRow({ task, now, part, onOpen, onToggle, children }: Props) {
  const late = !task.done && !!task.deadline && (task.deadline < now || endsAfterDeadline(task))
  return (
    <li className="task" data-done={task.done || undefined}>
      <button
        className="tick"
        role="checkbox"
        aria-checked={task.done}
        aria-label={`Feita: ${task.title}`}
        onClick={() => onToggle(task)}
      >
        <span>{task.done && <Check />}</span>
      </button>
      <button className="body" onClick={() => onOpen(task)}>
        <span className="title">{task.title}</span>
        <span className="meta">
          <span>
            {durationLabel(task.halves)}
            {part && task.halves > 1 ? `, parte ${part} de ${task.halves}` : ''}
          </span>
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
