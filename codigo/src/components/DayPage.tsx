import {
  addDays, dayNumber, isWeekend, longDate, startOfWeek, weekdayName, weekdayShort, type Day,
} from '../lib/days'
import { entriesAt, HALF_HOURS, HALF_NAMES, overdue, type Half, type Slot, type Task } from '../lib/tasks'
import { useSwipe } from '../lib/useSwipe'
import { Next, Plus, Previous } from './icons'
import { TaskRow, type TaskActions } from './TaskRow'
import { TopBar, type TopBarProps } from './TopBar'

interface Props extends TaskActions, TopBarProps {
  tasks: Task[]
  now: Day
  onAdd: (start: Slot) => void
  onToday: (task: Task) => void
}

export function DayPage({
  tasks, day, now, onDay, onAdd, onToday, onView, attention, onSettings, ...actions
}: Props) {
  const bar = { onView, attention, onSettings }
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i))
  const late = day === now ? overdue(tasks, now) : []

  return (
    <section
      className="page day"
      aria-label={longDate(day)}
      {...useSwipe((direction) => onDay(addDays(day, direction)))}
    >
      <header>
        <TopBar view="day" day={day} onDay={onDay} {...bar} />
        <div className="date">
          <span className="number" data-weekend={isWeekend(day) || undefined}>{dayNumber(day)}</span>
          <h1>
            {weekdayName(day)}
            {day === now ? <small>Hoje</small> : <button onClick={() => onDay(now)}>Voltar a hoje</button>}
          </h1>
          <div className="arrows">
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
              data-weekend={isWeekend(d) || undefined}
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

      {late.length > 0 && (
        <section className="late-list">
          <h2>Atrasadas</h2>
          <ul>
            {late.map((task) => (
              <TaskRow key={task.id} task={task} now={now} {...actions}>
                <button className="small" onClick={() => onToday(task)}>Para hoje</button>
              </TaskRow>
            ))}
          </ul>
        </section>
      )}

      {([0, 1] as Half[]).map((half) => {
        const entries = entriesAt(tasks, { day, half })
        const pending = entries.filter((e) => !e.task.done).length
        return (
          <section className="half" key={half}>
            <h2>
              {HALF_NAMES[half]} <span>{HALF_HOURS[half]}</span>
              {pending > 1 && <em>Sobrecarregada: {pending} tarefas</em>}
            </h2>
            <ul>
              {entries.map(({ task, part }) => (
                <TaskRow key={task.id} task={task} part={part} now={now} {...actions} />
              ))}
            </ul>
            <button className="add" onClick={() => onAdd({ day, half })}>
              <Plus /> Escrever tarefa
            </button>
          </section>
        )
      })}
    </section>
  )
}
