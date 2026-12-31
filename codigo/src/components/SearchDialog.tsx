import { useMemo, useState } from 'react'
import { piecesOn, timeRange, type CalendarData } from '../lib/calendar'
import { shortDate, weekdayShort, type Day } from '../lib/days'
import { excerpt, searchEvents, searchTasks, wordsOf } from '../lib/search'
import type { Task } from '../lib/tasks'
import { Dialog } from './Dialog'
import { CalendarMark, type OpenEvent } from './Events'
import { Next, Search } from './icons'
import { TaskRow, type TaskActions } from './TaskRow'

interface Props extends TaskActions {
  tasks: Task[]
  /** null se não houver calendários ligados neste dispositivo. */
  calendars: CalendarData | null
  now: Day
  hour: number
  accumulate: boolean
  onEvent: (event: OpenEvent) => void
  /** Mostra esse dia na agenda. */
  onGo: (day: Day, what: 'task' | 'event') => void
  onClose: () => void
}

const dayLabel = (day: Day, now: Day) => `${weekdayShort(day)}, ${shortDate(day, now)}`

export function SearchDialog({ tasks, calendars, now, hour, accumulate, onEvent, onGo, onClose, ...actions }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string[]>([])
  const words = useMemo(() => wordsOf(query), [query])
  const found = useMemo(() => searchTasks(tasks, words, now, hour, accumulate), [tasks, words, now, hour, accumulate])
  const groups = useMemo(() => (calendars ? searchEvents(calendars, words, now) : []), [calendars, words, now])
  const byId = new Map(calendars?.calendars.map((c) => [c.id, c]))
  const range = calendars && `Procura nos compromissos guardados, de ${shortDate(calendars.from, now)} a ${shortDate(calendars.to, now)}.`

  return (
    <Dialog title="Pesquisar" onClose={onClose} onOutside={onClose} compact className="search">
      <form className="search-head" role="search" onSubmit={(e) => {
        e.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur()
      }}>
        <label>
          <Search />
          <input type="search" aria-label="Pesquisar" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            placeholder={calendars ? 'Tarefas e compromissos' : 'Tarefas'} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="text" onClick={onClose}>Fechar</button>
      </form>

      {/* Ao deslizar, o teclado sai da frente dos resultados. */}
      <div className="results" onTouchMove={() => (document.activeElement as HTMLElement | null)?.blur()}>
        {words.length === 0 && (
          <p className="empty">Procura no título e nas notas das tarefas{calendars ? ', e no título dos compromissos' : ''}.</p>
        )}
        {words.length > 0 && !found.length && !groups.length && (
          <p className="empty" role="status">Nada encontrado para «{query.trim()}».</p>
        )}
        {found.length > 0 && (
          <section aria-label="Tarefas encontradas">
            <h2>Tarefas <small>{found.length}</small></h2>
            <ul>
              {found.map((task) => (
                <TaskRow key={task.id} task={task} now={now} showStart note={excerpt(task, words)} {...actions}>
                  {task.start && (
                    <button className="icon go" aria-label={`Ver na agenda: ${task.title}`} onClick={() => onGo(task.start!.day, 'task')}><Next /></button>
                  )}
                </TaskRow>
              ))}
            </ul>
          </section>
        )}
        {groups.length > 0 && (
          <section aria-label="Compromissos encontrados">
            <h2>Compromissos <small>{groups.length}</small></h2>
            <ul>
              {groups.map(({ key, dates }) => {
                const calendar = byId.get(dates[0].event.calendar)!
                const rest = dates.length - 1
                return (open.includes(key) ? dates : dates.slice(0, 1)).map(({ event, day }, i) => {
                  const piece = piecesOn([event], day)[0]
                  return (
                    <li key={`${key}${event.start}${i}`} className="found-event">
                      <CalendarMark calendar={calendar} />
                      <button className="body" onClick={() => onEvent({ piece, calendar, day })}>
                        <span className="title">{event.title}</span>
                        <span className="meta">
                          <span>{dayLabel(day, now)}</span><span>{timeRange(piece)}</span><span>{calendar.name}</span>
                        </span>
                      </button>
                      {i === 0 && rest > 0 && !open.includes(key) && (
                        <button className="small" aria-label={`Mostrar mais ${rest} ${rest === 1 ? 'data' : 'datas'} de ${event.title}`}
                          onClick={() => setOpen([...open, key])}>+{rest}</button>
                      )}
                      <button className="icon go" aria-label={`Ver na agenda: ${event.title}, ${dayLabel(day, now)}`} onClick={() => onGo(day, 'event')}><Next /></button>
                    </li>
                  )
                })
              })}
            </ul>
          </section>
        )}
        {range && <p className="hint">{range}</p>}
      </div>
    </Dialog>
  )
}
