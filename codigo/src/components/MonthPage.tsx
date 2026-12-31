import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { eventsBetween, piecesOn, timeRange, type Piece } from '../lib/calendar'
import { dayNumber, isWeekend, longDate, monthName, weekdayShort, type Day } from '../lib/days'
import { isOff } from '../lib/holidays'
import { addMonths, daysOf, endOfMonth, fit, monthRange, startOfMonth, tasksByDay, type MonthItem } from '../lib/month'
import { HALF_NAMES, type PlacedTask, type Slot } from '../lib/tasks'
import type { Calendars } from '../lib/useCalendars'
import { useSwipe } from '../lib/useSwipe'
import { CalendarNote } from './CalendarNote'
import { Dialog } from './Dialog'
import { CalendarMark, type OpenEvent } from './Events'
import { Check, Clock, Flag, Next, Plus, Previous } from './icons'
import { PriorityMark } from './Priority'
import { TaskRow, type TaskActions } from './TaskRow'
import { PickDay, TopBar, type TopBarProps } from './TopBar'

interface Props extends TopBarProps, TaskActions {
  tasks: PlacedTask[]
  now: Day
  onAdd: (start: Slot | null) => void
  calendars: Calendars
  onEvent: (event: OpenEvent) => void
}

/** Quantas linhas cabem em cada dia. Muda com o tamanho do ecrã e com o número de semanas do mês. */
function useLines(weeks: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState(3)
  useLayoutEffect(() => {
    const measure = () => {
      const items = ref.current?.querySelector<HTMLElement>('.month-items')
      if (!items) return
      const line = parseFloat(getComputedStyle(items).lineHeight)
      if (line > 0) setLines(Math.max(1, Math.floor((items.clientHeight + 1) / line)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [weeks])
  return { ref, lines }
}

export function MonthPage({ tasks, now, onAdd, calendars, onEvent, onOpen, onToggle, status, ...bar }: Props) {
  const { day, onDay, onView } = bar
  const [open, setOpen] = useState(false)
  const range = monthRange(day)
  const days = daysOf(range)
  const byDay = tasksByDay(tasks, range)
  const swipe = useSwipe((direction) => !open && onDay(addMonths(day, direction)))
  const { ref, lines } = useLines(days.length / 7)

  const { data } = calendars
  const events = calendars.available && calendars.visible ? data : null
  const near = useMemo(() => (events ? eventsBetween(events.events, range.from, range.to) : []), [events, range.from, range.to])
  const byId = new Map(events?.calendars.map((c) => [c.id, c]))
  const piecesOf = (d: Day) => piecesOn(near, d).filter((p) => byId.has(p.event.calendar))

  const taskLine = (item: MonthItem) => {
    const { task, half, deadline } = item
    return (
      <button key={task.id} className="line-item" tabIndex={-1} data-status={status(task)} data-done={task.done || undefined}
        data-limit={half === undefined || undefined} onClick={() => onOpen(task)}>
        {task.done && <Check />}{deadline && <Flag />}<PriorityMark task={task} />{task.title}
      </button>
    )
  }
  const eventLine = (piece: Piece, d: Day, i: number) => {
    const calendar = byId.get(piece.event.calendar)!
    return (
      <button key={i} className="line-item line-event" tabIndex={-1} onClick={() => onEvent({ piece, calendar, day: d })}>
        <CalendarMark calendar={calendar} />
        {!piece.all && !piece.continued && <span className="event-time">{timeRange(piece).slice(0, 5)}</span>}
        {piece.event.title}
      </button>
    )
  }

  return (
    <section className="page month-page" aria-label="Mês" {...swipe}>
      <TopBar {...bar} view="month" />
      <div className="week-title">
        <h1>
          {monthName(day)}
          {startOfMonth(day) === startOfMonth(now)
            ? <small>Este mês</small>
            : <button onClick={() => onDay(now)}>Voltar a este mês</button>}
        </h1>
        {calendars.available && (
          <button className="icon month-events" aria-label="Compromissos do Google Calendar" aria-pressed={!!events}
            onClick={() => (data ? calendars.show(!calendars.visible) : bar.onSettings())}><Clock /></button>
        )}
        <div className="arrows">
          <PickDay day={day} onDay={onDay} />
          <button className="icon" aria-label="Mês anterior" onClick={() => onDay(addMonths(day, -1))}><Previous /></button>
          <button className="icon" aria-label="Mês seguinte" onClick={() => onDay(addMonths(day, 1))}><Next /></button>
        </div>
      </div>
      <CalendarNote calendars={calendars} from={startOfMonth(day)} to={endOfMonth(day)} period="deste mês" />

      <div className="month-grid" ref={ref} style={{ '--weeks': days.length / 7 } as React.CSSProperties}>
        <div className="month-names" aria-hidden="true">
          {days.slice(0, 7).map((d) => <span key={d} data-weekend={isWeekend(d) || undefined}>{weekdayShort(d)}</span>)}
        </div>
        {days.map((d) => {
          const items = byDay.get(d) ?? []
          const pieces = piecesOf(d)
          const room = fit(items.length, pieces.length, lines)
          const summary = [
            items.length && `${items.length} ${items.length === 1 ? 'tarefa' : 'tarefas'}`,
            pieces.length && `${pieces.length} ${pieces.length === 1 ? 'compromisso' : 'compromissos'}`,
          ].filter(Boolean).join(', ')
          return (
            <div key={d} className="month-day" data-day={d} data-today={d === now || undefined} data-chosen={d === day || undefined}
              data-weekend={isOff(d) || undefined} data-other={startOfMonth(d) !== startOfMonth(day) || undefined}>
              <button className="month-open" aria-label={`${longDate(d)}${summary && `: ${summary}`}`} aria-current={d === day ? 'date' : undefined}
                onClick={() => {
                  onDay(d)
                  setOpen(true)
                }} />
              <b aria-hidden="true">{dayNumber(d)}</b>
              <div className="month-items" aria-hidden="true">
                {items.slice(0, room.tasks).map(taskLine)}
                {pieces.slice(0, room.events).map((piece, i) => eventLine(piece, d, i))}
                {room.hidden > 0 && <span className="more">+{room.hidden}</span>}
              </div>
            </div>
          )
        })}
      </div>

      {open && (
        <DaySheet day={day} now={now} items={byDay.get(day) ?? []} onClose={() => setOpen(false)}
          status={status} onToggle={onToggle}
          onOpen={(task) => {
            setOpen(false)
            onOpen(task)
          }}
          onAdd={() => {
            setOpen(false)
            onAdd({ day, half: 0 })
          }}
          onDay={() => onView('day')}>
          {piecesOf(day).map((piece, i) => {
            const calendar = byId.get(piece.event.calendar)!
            return (
              <li key={i}>
                <button className="sheet-event" onClick={() => {
                  setOpen(false)
                  onEvent({ piece, calendar, day })
                }}>
                  <CalendarMark calendar={calendar} />
                  <span>{piece.event.title}<small>{timeRange(piece)}</small></span>
                </button>
              </li>
            )
          })}
        </DaySheet>
      )}
    </section>
  )
}

interface SheetProps extends TaskActions {
  day: Day
  now: Day
  items: MonthItem[]
  onAdd: () => void
  onDay: () => void
  onClose: () => void
  children: React.ReactNode[]
}

/** Tudo o que há num dia, incluindo o que não coube na grelha. */
function DaySheet({ day, now, items, onAdd, onDay, onClose, children, ...actions }: SheetProps) {
  const groups = [
    { name: HALF_NAMES[0], list: items.filter((i) => i.half === 0) },
    { name: HALF_NAMES[1], list: items.filter((i) => i.half === 1) },
    { name: 'Data limite neste dia', list: items.filter((i) => i.half === undefined) },
  ].filter(({ list }) => list.length)
  return (
    <Dialog title={longDate(day)} onClose={onClose} onOutside={onClose} calm>
      <div className="day-sheet">
        {groups.map(({ name, list }) => (
          <section key={name}>
            <h3>{name}</h3>
            <ul>
              {list.map(({ task, part, half }) => (
                <TaskRow key={task.id} task={task} part={part} now={now} showStart={half === undefined} {...actions} />
              ))}
            </ul>
          </section>
        ))}
        {children.length > 0 && <section><h3>Compromissos</h3><ul>{children}</ul></section>}
        {!groups.length && !children.length && <p className="hint">Nada marcado neste dia.</p>}
        <div className="buttons">
          <button className="secondary" onClick={onDay}>Abrir o dia</button>
          <button className="primary" onClick={onAdd}><Plus /> Nova Tarefa</button>
        </div>
      </div>
    </Dialog>
  )
}
