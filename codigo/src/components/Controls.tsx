import type { Day } from '../lib/days'
import type { Calendars } from '../lib/useCalendars'
import { EventsToggle } from './EventsToggle'
import { Next, Previous } from './icons'
import { PickDay } from './TopBar'

interface Props {
  day: Day
  onDay: (day: Day) => void
  calendars: Calendars
  onSettings: () => void
  /** «Dia», «Semana» ou «Mês», e para onde levam as setas. */
  unit: string
  previous: Day
  next: Day
  /** O que só existe numa vista vai à esquerda, para não empurrar os botões comuns. */
  children?: React.ReactNode
}

/** O olho e as setas, no mesmo sítio do ecrã em todas as vistas. */
export const Controls = ({ day, onDay, calendars, onSettings, unit, previous, next, children }: Props) => (
  <div className="controls">
    {children}
    <EventsToggle calendars={calendars} onSettings={onSettings} />
    <div className="arrows">
      <PickDay day={day} onDay={onDay} />
      <button className="icon" aria-label={`${unit} anterior`} onClick={() => onDay(previous)}><Previous /></button>
      <button className="icon" aria-label={`${unit} seguinte`} onClick={() => onDay(next)}><Next /></button>
    </div>
  </div>
)
