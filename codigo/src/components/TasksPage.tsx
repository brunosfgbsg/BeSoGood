import type { Day } from '../lib/days'
import type { Dragging } from '../lib/useDrag'
import { Plus } from './icons'
import { EMPTY, ListTabs, type ListChoice } from './ListTabs'
import { SyncNote } from './SyncNote'
import { TaskRow, type TaskActions } from './TaskRow'
import { Tools, type TopBarProps } from './TopBar'

interface Props extends TaskActions, Pick<TopBarProps, 'sync' | 'onSettings' | 'onSearch' | 'refresh'> {
  choice: ListChoice
  now: Day
  onAdd: () => void
  dragging: Dragging
}

/** Todas as tarefas, com ou sem bloco. */
export function TasksPage({ choice, now, onAdd, dragging: { drag, handle }, sync, onSettings, onSearch, refresh, ...actions }: Props) {
  const { list, lists } = choice
  return (
    <section className="page list-page" aria-label="Tarefas">
      <div className="bar">
        <h1>Tarefas</h1>
        <SyncNote sync={sync} onSettings={onSettings} />
        <Tools sync={sync} onSettings={onSettings} onSearch={onSearch} refresh={refresh} />
      </div>
      <ListTabs {...choice} names={['missed', 'planned', 'done']} />
      {list !== 'done' && <button className="add" onClick={onAdd}><Plus /> Nova tarefa sem bloco</button>}
      {lists[list].length === 0 && <p className="empty">{EMPTY[list]}</p>}
      <ul>
        {lists[list].map((task) => (
          <TaskRow key={task.id} task={task} now={now} showStart {...actions}
            dragged={drag?.task.id === task.id} handle={handle(task, 0)} />
        ))}
      </ul>
    </section>
  )
}
