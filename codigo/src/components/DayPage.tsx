import {
  addDays, dayNumber, longDate, startOfWeek, weekdayName, weekdayShort, type Day,
} from '../lib/days'
import { eventsBetween, inHalf, piecesOn } from '../lib/calendar'
import { isOff } from '../lib/holidays'
import { entriesAt, HALF_HOURS, HALF_NAMES, overdue, type Half, type Slot, type Task } from '../lib/tasks'
import type { Calendars } from '../lib/useCalendars'
import type { Dragging } from '../lib/useDrag'
import { useSwipe } from '../lib/useSwipe'
import { CalendarNote } from './CalendarNote'
import { Events, type OpenEvent } from './Events'
import { EventsToggle } from './EventsToggle'
import { Next, Plus, Previous } from './icons'
import { TaskRow, type TaskActions } from './TaskRow'
import { PickDay, TopBar, type TopBarProps } from './TopBar'
import type { ListChoice } from './ListTabs'
import { Tray, zoneOf } from './Tray'

interface Props extends TaskActions, TopBarProps {
  tasks: Task[]
  now: Day
  onAdd: (start: Slot | null) => void
  choice: ListChoice
  dragging: Dragging
  onToday: (task: Task) => void
  calendars: Calendars
  onEvent: (event: OpenEvent) => void
  /** A página está à vista? Escondida, não se dá ao trabalho de procurar os compromissos. */
  active: boolean
}

export function DayPage({
  tasks, day, now, onDay, onAdd, choice, dragging, onToday, onView, sync, onSettings, onSearch, refresh, calendars, onEvent, active, ...actions
}: Props) {
  const bar = { onView, sync, onSettings, onSearch, refresh }
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i))
  const past = day === now ? overdue(tasks, now) : []
  const { data } = calendars
  const events = active && calendars.available && calendars.visible ? data : null
  const byId = new Map(events?.calendars.map((c) => [c.id, c]))
  const pieces = events ? piecesOn(eventsBetween(events.events, day, day), day).filter((p) => byId.has(p.event.calendar)) : []
  const allDay = pieces.filter((p) => p.all)
  const { drag, handle, isDragging } = dragging
  const swipe = useSwipe((direction) => !isDragging() && onDay(addDays(day, direction)))
  const dragProps = (task: Task, part = 1) => ({ dragged: drag?.task.id === task.id, handle: handle(task, part) })

  return (
    <section
      className="page day"
      aria-label={longDate(day)}
      {...swipe}
    >
      <header>
        <TopBar view="day" day={day} onDay={onDay} {...bar} />
        <div className="date">
          <span className="number" data-weekend={isOff(day) || undefined}>{dayNumber(day)}</span>
          <h1>
            {weekdayName(day)}
            {day === now ? <small>Hoje</small> : <button onClick={() => onDay(now)}>Voltar a hoje</button>}
          </h1>
          <EventsToggle className="icon show-events" calendars={calendars} onSettings={onSettings} />
          <div className="arrows">
            <PickDay day={day} onDay={onDay} />
            <button className="icon" aria-label="Dia anterior" onClick={() => onDay(addDays(day, -1))}><Previous /></button>
            <button className="icon" aria-label="Dia seguinte" onClick={() => onDay(addDays(day, 1))}><Next /></button>
          </div>
        </div>
        <div className="week">
          {week.map((d) => (
            <button
              key={d}
              aria-label={longDate(d)}
              aria-current={d === day ? 'date' : undefined}
              data-today={d === now || undefined}
              data-weekend={isOff(d) || undefined}
              onClick={() => onDay(d)}
            >
              {d === now ? 'hoje' : weekdayShort(d)}
              <b>{dayNumber(d)}</b>
              <span className="marks">
                {([0, 1] as Half[]).map((half) => (
                  <i key={half} data-busy={entriesAt(tasks, { day: d, half }).some((e) => !e.task.done) || undefined} />
                ))}
              </span>
            </button>
          ))}
        </div>
      </header>

      {active && <CalendarNote calendars={calendars} from={day} to={day} period="deste dia" />}

      <div className="day-area">
      {allDay.length > 0 && (
        <section className="day-events" aria-label="Compromissos do dia todo">
          <Events pieces={allDay} calendars={byId} day={day} onOpen={onEvent} />
        </section>
      )}
      {/* As que têm data limite e ainda estão a tempo não são atrasadas, mas não se podem perder de vista. */}
      {([['Atrasadas', 'late'], ['Por acabar', 'now']] as const).map(([title, status]) => {
        const group = past.filter((task) => actions.status(task) === status)
        return group.length > 0 && (
          <section key={status} className={status === 'late' ? 'past late-list' : 'past half'}>
            <h2>{title}</h2>
            <ul>
              {group.map((task) => (
                <TaskRow key={task.id} task={task} now={now} {...actions} {...dragProps(task)}>
                  <button className="small" onClick={() => onToday(task)}>Para hoje</button>
                </TaskRow>
              ))}
            </ul>
          </section>
        )
      })}

      {([0, 1] as Half[]).map((half) => {
        const entries = entriesAt(tasks, { day, half })
        const zone = zoneOf({ day, half })
        return (
          <section className="half" key={half} data-drop={zone} data-over={drag?.over === zone || undefined}>
            <h2>
              {HALF_NAMES[half]} <span>{HALF_HOURS[half]}</span>
            </h2>
            {pieces.some((p) => inHalf(p, half)) && (
              <Events pieces={pieces.filter((p) => inHalf(p, half))} calendars={byId} day={day} half={half} onOpen={onEvent} />
            )}
            <ul>
              {entries.map(({ task, part }) => (
                <TaskRow key={task.id} task={task} part={part} now={now} {...actions} {...dragProps(task, part)} />
              ))}
            </ul>
            <button className="add" onClick={() => onAdd({ day, half })}>
              <Plus /> Escrever tarefa
            </button>
          </section>
        )
      })}
      <Tray choice={choice} now={now} drag={drag} handle={handle} status={actions.status} onOpen={actions.onOpen} onAdd={() => onAdd(null)} />
      </div>
    </section>
  )
}
