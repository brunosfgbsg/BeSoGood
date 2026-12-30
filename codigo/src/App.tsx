import { useCallback, useEffect, useRef, useState } from 'react'
import { DayPage } from './components/DayPage'
import { SettingsDialog } from './components/SettingsDialog'
import { TaskDialog } from './components/TaskDialog'
import { SettingsButton, type View } from './components/TopBar'
import { UnplannedPage } from './components/UnplannedPage'
import { WeekPage } from './components/WeekPage'
import { longDate, today, type Day } from './lib/days'
import { changeTask, createTask, HALF_NAMES, unplanned, type Draft, type Slot, type Task } from './lib/tasks'
import { installLatest, watchForUpdates } from './lib/updates'
import { useSync } from './lib/useSync'
import { useTasks } from './lib/useTasks'

interface Toast { text: string; undo?: () => void }
type Editing = { task: Task } | { start: Slot | null }

function useToday(): Day {
  const [now, setNow] = useState(today)
  useEffect(() => {
    const update = () => setNow(today())
    const timer = setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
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
  const now = useToday()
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

  if (!tasks) return null

  const change = async (task: Task, changes: Partial<Task>, message?: string) => {
    const next = changeTask(task, changes)
    if (!(await save([next]))) return
    if (message) {
      const { updatedAt: _, ...before } = task
      notify(message, () => void save([changeTask(next, before)]))
    }
  }

  const submit = async (draft: Draft) => {
    if (!editing) return
    const task = 'task' in editing ? changeTask(editing.task, draft) : createTask(draft)
    if (!(await save([task]))) return
    // Pede ao browser que não apague os dados quando faltar espaço.
    void navigator.storage?.persist?.()
    setEditing(null)
  }

  const remove = async (task: Task) => {
    setEditing(null)
    await change(task, { deleted: true }, 'Tarefa apagada')
  }

  const actions = {
    onOpen: (task: Task) => setEditing({ task }),
    onToggle: (task: Task) => void change(task, { done: !task.done }),
  }

  const bar = {
    day,
    onDay: setDay,
    onView: show,
    attention: !!sync.error && sync.error.reason !== 'offline',
    onSettings: () => setSettingsOpen(true),
  }

  return (
    <div className="cover" data-view={view}>
      <main className="book">
        <DayPage
          {...actions}
          tasks={tasks}
          {...bar}
          now={now}
          onAdd={(start) => setEditing({ start })}
          onToday={(task) => void change(task, { start: { day: now, half: 0 } }, 'Passou para hoje')}
        />
        <UnplannedPage {...actions} tasks={tasks} now={now} onAdd={() => setEditing({ start: null })} />
        {view === 'week' && (
          <WeekPage
            {...bar}
            tasks={tasks}
            now={now}
            onOpen={actions.onOpen}
            onAdd={(start) => setEditing({ start })}
            onMove={(task, start) =>
              void change(task, { start }, start
                ? `Passou para ${longDate(start.day).toLowerCase()}, ${HALF_NAMES[start.half].toLowerCase()}`
                : 'Passou para «Por planear»')}
          />
        )}
      </main>

      <nav className="tabs" aria-label="Páginas">
        <button aria-current={view === 'day' ? 'page' : undefined} onClick={() => show('day')}>
          Dia
        </button>
        <button aria-current={view === 'week' ? 'page' : undefined} onClick={() => show('week')}>
          Semana
        </button>
        <button aria-current={view === 'unplanned' ? 'page' : undefined} onClick={() => show('unplanned')}>
          Por planear
          {unplanned(tasks).length > 0 && <span className="count">{unplanned(tasks).length}</span>}
        </button>
        {/* Só aparece quando os separadores estão ao lado (iPhone Duo). */}
        <SettingsButton attention={bar.attention} onSettings={bar.onSettings} />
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
          task={'task' in editing ? editing.task : null}
          start={'task' in editing ? editing.task.start : editing.start}
          suggestedDay={day >= now ? day : now}
          onClose={() => setEditing(null)}
          onSave={submit}
          onDelete={remove}
        />
      )}
      {settingsOpen && (
        <SettingsDialog sync={sync} tasks={tasks} save={save} notify={notify} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}
