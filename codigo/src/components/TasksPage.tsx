import { useState } from 'react'
import type { Day } from '../lib/days'
import type { Dragging } from '../lib/useDrag'
import { completed, pending, type Status, type Task } from '../lib/tasks'
import { Plus } from './icons'
import { SyncNote } from './SyncNote'
import { TaskRow, type TaskActions } from './TaskRow'
import { SettingsButton, type TopBarProps } from './TopBar'

interface Props extends TaskActions, Pick<TopBarProps, 'sync' | 'onSettings'> {
  tasks: Task[]
  now: Day
  onAdd: () => void
  dragging: Dragging
}

const GROUPS: [Status, string][] = [
  ['late', 'Atrasadas'], ['now', 'Em execução'], ['next', 'Planeadas'], ['unplanned', 'Por planear'],
]

/** Todas as tarefas, planeadas ou não, com as concluídas num separador à parte. */
export function TasksPage({ tasks, now, onAdd, dragging: { drag, handle }, sync, onSettings, ...actions }: Props) {
  const [showDone, setShowDone] = useState(false)
  const todo = pending(tasks)
  const done = completed(tasks)
  const row = (task: Task) => <TaskRow key={task.id} task={task} now={now} showStart {...actions}
    dragged={drag?.task.id === task.id} handle={handle(task, 0)} />
  return (
    <section className="page list-page" aria-label="Tarefas">
      <div className="bar">
        <h1>Tarefas</h1>
        <SyncNote sync={sync} onSettings={onSettings} />
        <SettingsButton sync={sync} onSettings={onSettings} />
      </div>
      <div className="segments lists" role="group" aria-label="Lista">
        <button aria-pressed={!showDone} onClick={() => setShowDone(false)}>Por fazer <small>{todo.length}</small></button>
        <button aria-pressed={showDone} onClick={() => setShowDone(true)}>Concluídas <small>{done.length}</small></button>
      </div>
      {showDone ? (
        done.length > 0 ? <ul>{done.map(row)}</ul> : <p className="empty">Ainda não há tarefas concluídas.</p>
      ) : (
        <>
          <button className="add" onClick={onAdd}><Plus /> Escrever tarefa</button>
          {todo.length === 0 && (
            <p className="empty">Escreve aqui o que tens para fazer e escolhe o dia mais tarde.</p>
          )}
          {GROUPS.map(([status, title]) => {
            const group = todo.filter((task) => actions.status(task) === status)
            return group.length > 0 && (
              <section key={status} className={status === 'late' ? 'late-list' : 'half'}>
                <h2>{title}</h2>
                <ul>{group.map(row)}</ul>
              </section>
            )
          })}
        </>
      )}
    </section>
  )
}
