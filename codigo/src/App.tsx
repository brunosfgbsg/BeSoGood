import { useCallback, useEffect, useRef, useState } from 'react'
import { DayIcon, ListIcon, MonthIcon, WeekIcon } from './components/icons'
import { DayPage } from './components/DayPage'
import { MonthPage } from './components/MonthPage'
import type { ListChoice, ListName } from './components/ListTabs'
import { EventDialog, type OpenEvent } from './components/Events'
import { SearchDialog } from './components/SearchDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { TaskDialog, type Scope } from './components/TaskDialog'
import { Tools, type View } from './components/TopBar'
import { TasksPage } from './components/TasksPage'
import { drop, Ghost, movedText } from './components/Tray'
import { WeekPage } from './components/WeekPage'
import { addDays, isDay, startOfWeek, today, type Day } from './lib/days'
import { monthRange } from './lib/month'
import { changeFollowing, expand, storedTask, switchMode } from './lib/repeat'
import {
  accumulates, advances, changeTask, completion, completed, createTask, deadlineFor, lastStart, missed, place, planned, statusOf,
  type Draft, type PlacedTask, type Slot, type Task,
} from './lib/tasks'
import type { Answer } from './lib/google'
import { useCalendars } from './lib/useCalendars'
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

/** Ao voltar do Google, a app abre onde estava. */
function placeOf(answer: Answer | null): { view?: View; day?: Day } {
  const place = answer?.ok ? answer.place as { view?: unknown; day?: unknown } | undefined : undefined
  const view = (['day', 'week', 'month', 'tasks'] as const).find((v) => v === place?.view)
  return { view, day: isDay(place?.day) ? place.day : undefined }
}

/** A app reabre na semana ou no mês se foi assim que ficou; de resto, abre no dia. */
function savedView(): View {
  try {
    const saved = localStorage.getItem(VIEW)
    return saved === 'week' || saved === 'month' ? saved : 'day'
  } catch {
    return 'day'
  }
}

const DAY = 'besogood-dia'

/** Se a página recarregar (numa atualização, por exemplo), continua na data que se estava a ver. Ao abrir a app de novo, é hoje. */
function savedDay(now: Day): Day | undefined {
  try {
    // Só vale no próprio dia: no seguinte, a app volta a abrir em hoje.
    const [on, saved] = (sessionStorage.getItem(DAY) ?? '').split(' ')
    return on === now && isDay(saved) ? saved : undefined
  } catch {
    return undefined
  }
}

export function App({ answer }: { answer: Answer | null }) {
  const { now, hour } = useClock()
  /** A data que se está a ver: uma só, para o dia, a semana e o mês. */
  const [day, setDay] = useState(() => placeOf(answer).day ?? savedDay(now) ?? now)
  useEffect(() => {
    try {
      sessionStorage.setItem(DAY, `${now} ${day}`)
    } catch {
      // Sem armazenamento, ao recarregar volta a hoje.
    }
  }, [day, now])
  const [chosenView, setView] = useState<View>(() => placeOf(answer).view ?? savedView())
  /** A levar uma tarefa da lista, no telemóvel: mostra-se a semana até ela ser largada. */
  const [lifting, setLifting] = useState(false)
  const view = lifting ? 'week' : chosenView
  const [list, setList] = useState<ListName | null>(null)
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
  // Se o Google não deu a autorização, volta às definições, onde está a explicação.
  const [settingsOpen, setSettingsOpen] = useState(answer?.ok === false)
  const [searching, setSearching] = useState(false)
  const calendars = useCalendars(answer, { view, day })
  const [event, setEvent] = useState<OpenEvent | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const notify = useCallback((text: string, undo?: () => void) => setToast({ text, undo }), [])
  const { tasks, save: store, read } = useTasks(notify)
  const sync = useSync(read, store)
  const save = async (changed: Task[]) => {
    const saved = await store(changed)
    if (saved) sync.changed()
    return saved
  }
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    // Primeiro as tarefas: para renovar a autorização dos calendários, a app pode ter de sair para o Google.
    const failed = sync.repo ? await sync.now() : null
    const problem = await calendars.sync()
    setRefreshing(false)
    const done = [sync.repo && !failed && 'Tarefas', problem === '' && 'Compromissos'].filter(Boolean)
    if (failed) notify(failed.message)
    else if (problem) notify(problem)
    else if (done.length === 0) notify('Só neste dispositivo: não há nada para ir buscar')
    else notify(done.length === 2 ? 'Tarefas e compromissos atualizados' : `${done[0]} ${done[0] === 'Tarefas' ? 'atualizadas' : 'atualizados'}`)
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

  // No Mac: ⌘K abre a pesquisa, se não houver outra janela aberta.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      setSearching(true)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])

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

  // O que se vê. Para gravar, parte-se sempre da tarefa original, e não de como se mostra.
  const accumulate = !!tasks && accumulates(tasks)
  const monday = startOfWeek(day)
  const range = view === 'month' ? monthRange(day) : { from: monday, to: addDays(monday, 6) }
  const shown = tasks &&
    expand(tasks, now, hour, range.from, range.to, accumulate).map((task) => place(task, now, hour, accumulate))

  /** Grava, e deixa anular. O que não existia antes fica apagado ao anular. */
  const apply = async (changed: Task[], message?: string): Promise<boolean> => {
    const before = changed.map((task) => storedTask(tasks!, task.id) ?? { ...task, deleted: true })
    if (!(await save(changed))) return false
    if (message)
      notify(message, () => void save(before.map((task, i) => changeTask({ ...task, updatedAt: changed[i].updatedAt }, {}))))
    return true
  }

  const change = (task: Task, changes: Partial<Task>, message?: string) =>
    apply([changeTask(storedTask(tasks!, task.id) ?? task, changes)], message)

  // Uma concluída muda só o sítio onde ficou feita; o bloco planeado não se perde.
  const move = (task: Task, start: Slot | null, text = movedText(start)) => {
    // A acumular, voltaria logo ao bloco atual: não se grava nada.
    if (start && !task.done && advances({ start, halves: task.halves }, now, hour, accumulate))
      return notify('Não dá para mover para um bloco que já passou')
    if (!start) setList('planned')
    void change(task, task.done && start ? { doneIn: start, chosen: start } : { start, chosen: undefined, ...deadlineFor(task, start) }, text)
  }
  const dragging = useDrag((task, part, zone) => shown && drop(shown, move, task, part, zone), (lifted, dropped) => {
    setLifting(lifted)
    if (dropped) show('week')
  })

  if (!tasks || !shown) return null

  /** O que se escreveu na janela. Se não se mexeu no dia, o bloco original fica como estava. */
  const edits = (task: PlacedTask, { start, repeat, ...draft }: Draft, done = task.done): Partial<Task> => ({
    ...draft,
    // Numa série, a repetição pertence à regra e não a cada vez.
    ...(!task.rule && { repeat }),
    ...((start?.day !== task.start?.day || start?.half !== task.start?.half) &&
      (task.done && done && start ? { doneIn: start, chosen: start } : { start, chosen: undefined })),
  })

  /** Ao concluir uma que avançou, fica também gravado o último bloco em que esteve: é a ele que volta se for reaberta. */
  const finished = (task: PlacedTask, { start, halves }: Pick<Draft, 'start' | 'halves'>, done: boolean): Partial<Task> => ({
    ...completion({ start, halves }, done, now, hour, accumulate),
    ...(done && task.carriedFrom && { start: lastStart(task, now, hour), chosen: task.since }),
  })

  const following = (task: PlacedTask, draft: Draft) => {
    const original = storedTask(tasks, task.id)!
    return changeFollowing(tasks, original, { ...draft, start: edits(task, draft).start === undefined ? original.start : draft.start })
  }

  /** Depois de mudar uma tarefa aberta a partir da pesquisa, volta-se à agenda, onde está o «Anular». */
  const finish = () => {
    setEditing(null)
    setSearching(false)
  }

  const submit = async (draft: Draft, scope: Scope, done?: boolean) => {
    if (!editing) return
    if ('task' in editing) {
      const { task } = editing
      if (done && draft.repeat && !task.rule) {
        // Passou a repetir-se e ficou feita ao mesmo tempo: a feita é só a primeira vez.
        const series = changeTask(storedTask(tasks, task.id)!, edits(task, draft, false))
        const first = storedTask([series], `${series.id}@${series.start!.day}`)!
        if (!(await apply([series, changeTask(first, completion(first, true, now, hour, accumulate))]))) return
        notify('Tarefa concluída')
        finish()
        return
      }
      const saved = scope === 'following'
        ? await apply(following(task, draft), 'Alterada esta e as seguintes')
        : await change(task, { ...(done !== undefined && finished(task, draft, done)), ...edits(task, draft, done) },
          done ? 'Tarefa concluída' : undefined)
      if (saved) finish()
      return
    }
    if (!(await save([createTask(draft)]))) return
    // Sem bloco não se vê na agenda: mostra-se a lista onde ficou.
    if (!draft.start) {
      setList('planned')
      notify('Guardada sem bloco, na lista «Em aberto»')
    }
    // Pede ao browser que não apague os dados quando faltar espaço.
    void navigator.storage?.persist?.()
    finish()
  }

  const leave = async (draft: Draft, scope: Scope) => {
    if (!editing) return
    finish()
    if ('task' in editing) {
      const { task } = editing
      if (scope === 'following') await apply(following(task, draft), 'Alterada esta e as seguintes')
      else await change(task, edits(task, draft), task.rule ? 'Alterada só desta vez' : 'Alterações guardadas')
      return
    }
    if (!draft.start) setList('planned')
    if (await apply([createTask(draft)], draft.start ? 'Tarefa criada' : 'Guardada sem bloco, na lista «Em aberto»')) void navigator.storage?.persist?.()
  }

  const remove = async (task: Task, scope: Scope) => {
    finish()
    if (scope === 'following') await apply(changeFollowing(tasks, storedTask(tasks, task.id)!, null), 'Apagada esta e as seguintes')
    else await change(task, { deleted: true }, 'Tarefa apagada')
  }

  const lists = { missed: missed(shown, now, hour), planned: planned(shown, now, hour), done: completed(shown) }
  // Até se escolher um separador, abre no que tiver alguma coisa para mostrar.
  const choice: ListChoice = { lists, list: list ?? (lists.missed.length ? 'missed' : 'planned'), onList: setList }

  const actions = {
    onOpen: (task: PlacedTask) => setEditing({ task }),
    onToggle: (task: PlacedTask) => void change(task, finished(task, task, !task.done), task.done ? undefined : 'Tarefa concluída'),
    status: (task: PlacedTask) => statusOf(task, now, hour),
  }

  /** Os compromissos veem-se na semana e no mês; as tarefas, na vista em que se estiver. */
  const go = (target: Day, what: 'task' | 'event') => {
    setSearching(false)
    setDay(target)
    if (what === 'event') {
      calendars.show(true)
      if (view !== 'month') show('week')
    } else if (view === 'tasks') show('day')
  }

  const bar = {
    day,
    onDay: setDay,
    onView: show,
    sync,
    onSettings: () => setSettingsOpen(true),
    onSearch: () => setSearching(true),
    refresh: { run: () => void refresh(), busy: refreshing || calendars.busy },
  }

  return (
    <div className="cover" data-view={view} data-lifting={lifting || undefined}>
      <main className="book">
        <DayPage
          {...actions}
          tasks={shown}
          {...bar}
          now={now}
          onAdd={(start) => setEditing({ start })}
          choice={choice}
          dragging={dragging}
          onToday={(task) => move(task, { day: now, half: 0 }, 'Passou para hoje')}
        />
        <TasksPage {...actions} dragging={dragging} choice={choice} now={now} sync={sync} onSettings={bar.onSettings} onSearch={bar.onSearch} refresh={bar.refresh} onAdd={() => setEditing({ start: null })} />
        {view === 'week' && (
          <WeekPage
            {...bar}
            tasks={shown}
            now={now}
            onOpen={actions.onOpen}
            status={actions.status}
            onAdd={(start) => setEditing({ start })}
            choice={choice}
            dragging={dragging}
            calendars={calendars}
            onEvent={setEvent}
          />
        )}
        {view === 'month' && (
          <MonthPage {...bar} {...actions} tasks={shown} now={now} onAdd={(start) => setEditing({ start })}
            calendars={calendars} onEvent={setEvent} />
        )}
      </main>

      <Ghost drag={dragging.drag} />

      <nav className="tabs" aria-label="Páginas">
        <div className="tab-group">
        <button aria-current={view === 'day' ? 'page' : undefined} onClick={() => show('day')}>
          <DayIcon /> Dia
        </button>
        <button aria-current={view === 'week' ? 'page' : undefined} onClick={() => show('week')}>
          <WeekIcon /> Semana
        </button>
        <button aria-current={view === 'month' ? 'page' : undefined} onClick={() => show('month')}>
          <MonthIcon /> Mês
        </button>
        <button className="tasks-tab" aria-current={view === 'tasks' ? 'page' : undefined} onClick={() => show('tasks')}>
          <ListIcon /> Tarefas
          {lists.planned.length > 0 && <span className="count">{lists.planned.length}</span>}
        </button>
        </div>
        {/* Só aparece quando os separadores estão ao lado (iPhone Duo). */}
        <Tools sync={sync} onSettings={bar.onSettings} onSearch={bar.onSearch} refresh={bar.refresh} />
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

      {/* Antes das outras janelas: o que se abre a partir daqui fica por cima. */}
      {searching && (
        <SearchDialog
          {...actions}
          tasks={tasks}
          calendars={calendars.available ? calendars.data : null}
          now={now}
          hour={hour}
          accumulate={accumulate}
          onEvent={setEvent}
          onGo={go}
          onClose={() => setSearching(false)}
        />
      )}
      {editing && (
        <TaskDialog
          key={'copy' in editing ? 'copia' : 'tarefa'}
          task={'task' in editing ? editing.task : null}
          copy={('copy' in editing && editing.copy) || null}
          start={'task' in editing ? editing.task.start : editing.start}
          suggestedDay={day >= now ? day : now}
          passed={(start, halves) => advances({ start, halves }, now, hour, accumulate)}
          onClose={() => setEditing(null)}
          onSave={submit}
          onLeave={leave}
          onDelete={remove}
          onDuplicate={(draft) => setEditing({ start: draft.start, copy: draft })}
        />
      )}
      {event && <EventDialog {...event} onClose={() => setEvent(null)} />}
      {settingsOpen && (
        <SettingsDialog calendars={calendars} sync={sync} tasks={tasks} save={save} onAccumulate={(on) => void save(switchMode(tasks, on, now, hour))} notify={notify} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  )
}
