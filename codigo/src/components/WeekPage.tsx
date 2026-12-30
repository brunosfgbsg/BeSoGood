import { inHalf, piecesOn } from '../lib/calendar'
import { addDays, dayNumber, isWeekend, longDate, shortDate, startOfWeek, weekdayShort, type Day } from '../lib/days'
import {
  durationLabel, isDoneBlock, endsAfterDeadline, entriesAt, HALF_HOURS, HALF_NAMES,
  type Entry, type Half, type PlacedTask, type Slot, type Status, type Task,
} from '../lib/tasks'
import type { Dragging } from '../lib/useDrag'
import type { Calendars } from '../lib/useCalendars'
import { useSwipe } from '../lib/useSwipe'
import { when } from './CalendarSettings'
import { Events, type OpenEvent } from './Events'
import { Check, Clock, Next, Plus, Previous } from './icons'
import { PriorityMark, RepeatMark } from './Priority'
import { PickDay, TopBar, type TopBarProps } from './TopBar'
import type { ListChoice } from './ListTabs'
import { Tray, zoneOf } from './Tray'

interface Props extends TopBarProps {
  tasks: PlacedTask[]
  now: Day
  onOpen: (task: Task) => void
  status: (task: Task) => Status
  onAdd: (start: Slot | null) => void
  choice: ListChoice
  dragging: Dragging
  calendars: Calendars
  onEvent: (event: OpenEvent) => void
}

const HALVES: Half[] = [0, 1]
/** Ao fim deste tempo, a semana lembra que os compromissos podem ter mudado. */
const STALE = 12 * 3600_000

export function WeekPage({ tasks, choice, now, onOpen, status, onAdd, dragging, calendars, onEvent, ...bar }: Props) {
  const { day, onDay, onView } = bar
  const monday = startOfWeek(day)
  const sunday = addDays(monday, 6)

  const { drag, handle, isDragging } = dragging
  const swipe = useSwipe((direction) => !isDragging() && onDay(addDays(day, direction * 7)))

  const { data } = calendars
  const events = calendars.available && calendars.visible && data
  const byId = new Map(events ? events.calendars.map((c) => [c.id, c]) : [])
  const outside = !!events && (sunday < events.from || monday > events.to)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    .map((d) => ({ d, pieces: events ? piecesOn(events.events, d) : [] }))
  const allDay = Math.max(1, ...days.map(({ pieces }) => pieces.filter((p) => p.all).length))

  const block = ({ task, part }: Entry, position: string, last = part) => {
    const late = !task.done && endsAfterDeadline(task)
    return (
      <button
        key={task.id}
        className="block"
        data-position={position}
        data-done={task.done || undefined}
        data-status={status(task)}
        data-priority={task.priority || undefined}
        data-before={part > 1 || undefined}
        data-after={(last < task.halves && !isDoneBlock(task)) || undefined}
        data-dragged={drag?.task.id === task.id || undefined}
        onClick={() => onOpen(task)}
        {...handle(task, part)}
      >
        <span className="title">{task.done && <Check />}<PriorityMark task={task} />{task.title}</span>
        <span className="meta">
          {task.halves > 1 && <span>{durationLabel(task.halves)}</span>}
          <RepeatMark task={task} />
          {task.carriedFrom && <span>Desde {shortDate(task.carriedFrom.day, now)}</span>}
          {task.deadline && <span className={late ? 'late' : undefined}>Limite {shortDate(task.deadline, now)}</span>}
        </span>
      </button>
    )
  }

  return (
    <section className="page week-page" aria-label="Semana" {...swipe}>
      <TopBar {...bar} view="week" />
      <div className="week-title">
        <h1>
          {shortDate(monday, sunday)} a {shortDate(sunday, now)}
          {monday === startOfWeek(now)
            ? <small>Esta semana</small>
            : <button onClick={() => onDay(now)}>Voltar a esta semana</button>}
        </h1>
        <div className="arrows">
          <PickDay day={day} onDay={onDay} />
          <button className="icon" aria-label="Semana anterior" onClick={() => onDay(addDays(day, -7))}><Previous /></button>
          <button className="icon" aria-label="Semana seguinte" onClick={() => onDay(addDays(day, 7))}><Next /></button>
        </div>
      </div>

      {events && (outside || calendars.error || Date.now() - events.updatedAt > STALE) && (
        <button className="cal-note" disabled={calendars.busy} onClick={calendars.refresh}>
          {outside ? 'Sem compromissos guardados desta semana.' : calendars.error || `Compromissos de ${when(events.updatedAt)}.`}
          {!outside && <b> {calendars.busy ? 'A atualizar…' : 'Atualizar'}</b>}
        </button>
      )}

      <div className="week-area" data-dragging={!!drag || undefined}>
        <div className="grid" data-events={!!events || undefined}
          style={events ? { '--all': `${allDay * 1.2 + .6}rem` } as React.CSSProperties : undefined}>
          <div className="hours">
            {calendars.available && (
              <button className="cal-toggle" aria-label="Compromissos do Google Calendar" aria-pressed={!!events}
                onClick={() => (data ? calendars.show(!calendars.visible) : bar.onSettings())}><Clock /></button>
            )}
            {events && <em className="all-label" aria-hidden="true">Dia todo</em>}
            {HALVES.map((half) => (
              <span key={half} aria-hidden="true">{HALF_NAMES[half]} <small>{HALF_HOURS[half]}</small></span>
            ))}
          </div>
          {days.map(({ d, pieces }) => {
            const [morning, afternoon] = HALVES.map((half) => entriesAt(tasks, { day: d, half }))
            // Uma tarefa sozinha no dia todo é um só bloco, da manhã à tarde.
            const whole = morning.length === 1 && afternoon.length === 1 && morning[0].task.id === afternoon[0].task.id
              // Com compromissos nesse dia, vai em duas partes, para eles terem onde ficar.
              && !pieces.some((p) => !p.all)
            return (
              <div key={d} className="wday" role="group" aria-label={longDate(d)}
                data-today={d === now || undefined} data-weekend={isWeekend(d) || undefined}>
                <button className="wday-name" aria-label={`Abrir ${longDate(d)}`}
                  onClick={() => {
                    onDay(d)
                    onView('day')
                  }}>
                  {d === now ? 'hoje' : weekdayShort(d)} <b>{dayNumber(d)}</b>
                </button>
                {events && (
                  <div className="all-day">
                    {pieces.some((p) => p.all) && <Events pieces={pieces.filter((p) => p.all)} calendars={byId} day={d} onOpen={onEvent} />}
                  </div>
                )}
                {[morning, afternoon].map((entries, i) => {
                  const half = HALVES[i]
                  const zone = zoneOf({ day: d, half })
                  return (
                    <div key={half} className="cell" data-half={half} data-drop={zone}
                      data-over={drag?.over === zone || undefined}>
                      {pieces.some((p) => inHalf(p, half)) && (
                        <Events pieces={pieces.filter((p) => inHalf(p, half))} calendars={byId} day={d} half={half} onOpen={onEvent} />
                      )}
                      {entries.length === 0 && (
                        <button className="fill" aria-label={`Escrever tarefa, ${longDate(d)}, ${HALF_NAMES[half].toLowerCase()}`}
                          onClick={() => onAdd({ day: d, half })}><Plus /></button>
                      )}
                      {whole ? half === 0 && block(entries[0], 'whole', afternoon[0].part) : entries.map((e) => block(e, 'half'))}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        <Tray choice={choice} now={now} drag={drag} handle={handle} status={status} onOpen={onOpen} onAdd={() => onAdd(null)} />
      </div>

    </section>
  )
}
