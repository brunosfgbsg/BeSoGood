import { useRef } from 'react'
import {
  addDays, dayNumber, isWeekend, longDate, monthYear, startOfWeek, weekdayName, weekdayShort, type Day,
} from '../lib/days'
import { entriesAt, HALF_HOURS, HALF_NAMES, overdue, type Half, type Slot, type Task } from '../lib/tasks'
import { Next, Plus, Previous, Settings } from './icons'
import { TaskRow, type TaskActions } from './TaskRow'

interface Props extends TaskActions {
  tasks: Task[]
  day: Day
  now: Day
  onDay: (day: Day) => void
  onAdd: (start: Slot) => void
  onToday: (task: Task) => void
  /** A sincronização precisa de atenção nas definições. */
  attention: boolean
  onSettings: () => void
}

export function DayPage({ tasks, day, now, onDay, onAdd, onToday, attention, onSettings, ...actions }: Props) {
  const touch = useRef<{ x: number; y: number } | null>(null)
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i))
  const late = day === now ? overdue(tasks, now) : []

  return (
    <section
      className="page day"
      aria-label={longDate(day)}
      onTouchStart={(e) => {
        touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      }}
      onTouchEnd={(e) => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current.x
        const dy = e.changedTouches[0].clientY - touch.current.y
        touch.current = null
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) onDay(addDays(day, dx < 0 ? 1 : -1))
      }}
    >
      <header>
        <div className="bar">
          <label className="month">
            {monthYear(day)}
            <input
              type="date"
              aria-label="Ir para o dia"
              value={day}
              onClick={(e) => e.currentTarget.showPicker?.()}
              onChange={(e) => e.target.value && onDay(e.target.value)}
            />
          </label>
          <button className="icon" aria-label={attention ? 'Definições: a sincronização precisa de atenção' : 'Definições'}
            data-attention={attention || undefined} onClick={onSettings}>
            <Settings />
          </button>
        </div>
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
