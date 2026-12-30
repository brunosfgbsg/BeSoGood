import { useCallback, useEffect, useRef, useState } from 'react'
import { DayPage } from './components/DayPage'
import { SettingsDialog } from './components/SettingsDialog'
import { TaskDialog } from './components/TaskDialog'
import { SettingsButton, type View } from './components/TopBar'
import { TasksPage } from './components/TasksPage'
import { drop, Ghost, movedText, type Move } from './components/Tray'
import { WeekPage } from './components/WeekPage'
import { today, type Day } from './lib/days'
import {
  accumulates, changeTask, completion, createTask, pending, place, statusOf, waiting,
  type Draft, type PlacedTask, type Slot, type Task,
} from './lib/tasks'
import { installLatest, watchForUpdates } from './lib/updates'
import { useDrag } from './lib/useDrag'
import { useSync } from './lib/useSync'
import { useTasks } from './lib/useTasks'

interface Toast { text: string; undo?: () => void }
type Editing = { task: PlacedTask } | { start: Slot | null; copy?: Draft }

/** O dia e a hora certa, como «2026-12-30 14». Só muda quando muda a hora. */
const clock = () => `${today()} ${new Date().getHours()}`

function useClock(): { now: Day; hour: number } {
  const [time, setTime] = useState(clock)
  useEffect(() => {
    const update = () => setTime(clock())
    const timer = setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  const [now, hour] = time.split(' ')
  return { now, hour: Number(hour) }
}

const VIEW = 'besogood-vista'

/** A app reabre na semana se foi assim que ficou; de resto, abre no dia. */
function savedView(): View {
  try {
    return localStorage.getItem(VIEW) === 'week' ? 'week' : 'day'
  } catch {
    return 'day'
  }
}

export function App() {
  const { now, hour } = useClock()
  const [day, setDay] = useState(now)
  const [view, setView] = useState<View>(savedView)
  const show = (next: View) => {
    setView(next)
    scrollTo(0, 0)
    try {
      localStorage.setItem(VIEW, next)
    } catch {
      // Sem armazenamento, a app abre no dia.
    }
  }
  const [editing, setEditing] = useState<Editing | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const notify = useCallback((text: string, undo?: () => void) => setToast({ text, undo }), [])
  const { tasks, save: store, read } = useTasks(notify)
  const sync = useSync(read, store)
  const save = async (changed: Task[]) => {
    const saved = await store(changed)
    if (saved) sync.changed()
    return saved
  }
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => watchForUpdates(() => setUpdateReady(true)), [])

  const update = async () => {
    setUpdateReady(false)
    try {
      await installLatest()
    } catch {
      notify('Não foi possível atualizar. Tenta outra vez nas Definições.')
    }
  }

  // Se a app ficou aberta em «hoje» e o dia mudou, acompanha a mudança.
  const previousNow = useRef(now)
  useEffect(() => {
    if (previousNow.current === now) return
    const before = previousNow.current
    previousNow.current = now
    setDay((shown) => (shown === before ? now : shown))
  }, [now])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])

  // O que se vê. Para gravar, parte-se sempre da tarefa original, e não da que avançou.
  const shown: PlacedTask[] | null = tasks && (accumulates(tasks) ? tasks.map((task) => place(task, now, hour)) : tasks)

  const change = async (task: Task, changes: Partial<Task>, message?: string): Promise<boolean> => {
    const original = tasks?.find((t) => t.id === task.id) ?? task
    const next = changeTask(original, changes)
    if (!(await save([next]))) return false
    if (message) notify(message, () => void save([changeTask({ ...original, updatedAt: next.updatedAt }, {})]))
    return true
  }

  const move: Move = (task, start) => void change(task, { start, doneIn: undefined }, movedText(start))
  const dragging = useDrag((task, part, zone) => shown && drop(shown, move, task, part, zone))

  if (!tasks || !shown) return null

  /** Se não se mexeu no dia de uma tarefa que avançou, o bloco original fica como estava. */
  const edits = (task: PlacedTask, { start, ...draft }: Draft): Partial<Task> =>
    start?.day === task.start?.day && start?.half === task.start?.half ? draft : { ...draft, start, doneIn: undefined }

  const submit = async (draft: Draft, done?: boolean) => {
    if (!editing) return
    if ('task' in editing) {
      const { task } = editing
      const changes = edits(task, draft)
      const saved = await change(
        task,
        done === undefined ? changes : { ...completion('start' in changes ? { ...task, carriedFrom: undefined } : task, done, now, hour), ...changes },
        done ? 'Tarefa concluída' : undefined,
      )
      if (saved) setEditing(null)
      return
    }
    if (!(await save([createTask(draft)]))) return
    // Pede ao browser que não apague os dados quando faltar espaço.
    void navigator.storage?.persist?.()
    setEditing(null)
  }

  const leave = async (draft: Draft) => {
    if (!editing) return
    if ('task' in editing) {
      setEditing(null)
      await change(editing.task, edits(editing.task, draft), 'Alterações guardadas')
      return
    }
    const task = createTask(draft)
    if (!(await save([task]))) return
    void navigator.storage?.persist?.()
    setEditing(null)
    notify('Tarefa criada', () => void save([changeTask(task, { deleted: true })]))
  }

  const remove = async (task: Task) => {
    setEditing(null)
    await change(task, { deleted: true }, 'Tarefa apagada')
  }

  const toPlace = waiting(shown, now, hour)

  const actions = {
    onOpen: (task: PlacedTask) => setEditing({ task }),
    onToggle: (task: PlacedTask) => void change(task, completion(task, !task.done, now, hour), task.done ? undefined : 'Tarefa concluída'),
    status: (task: PlacedTask) => statusOf(task, now, hour),
  }

  const bar = {
    day,
    onDay: setDay,
    onView: show,
    sync,
    onSettings: () => setSettingsOpen(true),
  }

  return (
    <div className="cover" data-view={view}>
      <main className="book">
        <DayPage
          {...actions}
          tasks={shown}
          {...bar}
          now={now}
          onAdd={(start) => setEditing({ start })}
          waiting={toPlace}
          dragging={dragging}
          onToday={(task) => void change(task, { start: { day: now, half: 0 } }, 'Passou para hoje')}
        />
        <TasksPage {...actions} dragging={dragging} tasks={shown} now={now} sync={sync} onSettings={bar.onSettings} onAdd={() => setEditing({ start: null })} />
        {view === 'week' && (
          <WeekPage
            {...bar}
            tasks={shown}
            now={now}
            onOpen={actions.onOpen}
            status={actions.status}
            onAdd={(start) => setEditing({ start })}
            waiting={toPlace}
            dragging={dragging}
          />
        )}
      </main>

      <Ghost drag={dragging.drag} />

      <nav className="tabs" aria-label="Páginas">
        <button aria-current={view === 'day' ? 'page' : undefined} onClick={() => show('day')}>
          Dia
        </button>
        <button aria-current={view === 'week' ? 'page' : undefined} onClick={() => show('week')}>
          Semana
        </button>
        <button aria-current={view === 'tasks' ? 'page' : undefined} onClick={() => show('tasks')}>
          Tarefas
          {pending(shown).length > 0 && <span className="count">{pending(shown).length}</span>}
        </button>
        {/* Só aparece quando os separadores estão ao lado (iPhone Duo). */}
        <SettingsButton sync={sync} onSettings={bar.onSettings} />
      </nav>

      <div className="notices" role="status">
        {updateReady && !settingsOpen && (
          <div className="toast">
            Há uma versão nova da app.
            <button onClick={() => void update()}>Atualizar</button>
          </div>
        )}
        {toast && (
          <div className="toast">
            {toast.text}
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo?.()
                  setToast(null)
                }}
              >
                Anular
              </button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <TaskDialog
          key={'copy' in editing ? 'copia' : 'tarefa'}
          task={'task' in editing ? editing.task : null}
          copy={('copy' in editing && editing.copy) || null}
          start={'task' in editing ? editing.task.start : editing.start}
          suggestedDay={day >= now ? day : now}
          onClose={() => setEditing(null)}
          onSave={submit}
          onLeave={leave}
          onDelete={remove}
          onDuplicate={(draft) => setEditing({ start: draft.start, copy: draft })}
        />
      )}
      {settingsOpen && (
        <SettingsDialog sync={sync} tasks={tasks} save={save} notify={notify} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}
