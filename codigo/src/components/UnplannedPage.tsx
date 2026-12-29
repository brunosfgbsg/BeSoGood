import type { Day } from '../lib/days'
import { unplanned, unplannedDone, type Task } from '../lib/tasks'
import { Plus } from './icons'
import { TaskRow, type TaskActions } from './TaskRow'

interface Props extends TaskActions {
  tasks: Task[]
  now: Day
  onAdd: () => void
}

export function UnplannedPage({ tasks, now, onAdd, ...actions }: Props) {
  const pending = unplanned(tasks)
  const done = unplannedDone(tasks)
  return (
    <section className="page unplanned" aria-label="Por planear">
      <h1>Por planear</h1>
      {pending.length === 0 && (
        <p className="empty">Escreve aqui o que tens para fazer e escolhe o dia mais tarde.</p>
      )}
      <ul>
        {pending.map((task) => <TaskRow key={task.id} task={task} now={now} {...actions} />)}
      </ul>
      <button className="add" onClick={onAdd}><Plus /> Escrever tarefa</button>
      {done.length > 0 && (
        <details>
          <summary>Feitas ({done.length})</summary>
          <ul>{done.map((task) => <TaskRow key={task.id} task={task} now={now} {...actions} />)}</ul>
        </details>
      )}
    </section>
  )
}
