import type { Calendars } from '../lib/useCalendars'
import { Eye, EyeOff } from './icons'

interface Props { calendars: Calendars; onSettings: () => void }

/** Mostra ou esconde os compromissos, em todas as vistas de uma vez. Sem calendários ligados, leva às definições. */
export function EventsToggle({ calendars, onSettings }: Props) {
  if (!calendars.available) return null
  const on = !!calendars.data && calendars.visible
  return (
    <button className="icon show-events" aria-label="Compromissos do Google Calendar" aria-pressed={on}
      onClick={() => (calendars.data ? calendars.show(!calendars.visible) : onSettings())}>{on ? <Eye /> : <EyeOff />}</button>
  )
}
