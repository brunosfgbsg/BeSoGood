import { timeIn, timeRange, type Calendar, type Piece } from '../lib/calendar'
import { longDate, type Day } from '../lib/days'
import { readNotes } from '../lib/eventNotes'
import { inkOn, seenColor } from '../lib/googleColors'
import type { Half } from '../lib/tasks'
import { Dialog } from './Dialog'

export function CalendarMark({ calendar }: { calendar: Calendar }) {
  // Até à v0.3.1 guardava-se um número: fica cinzento até à próxima atualização.
  const background = typeof calendar.color === 'string' ? calendar.color : seenColor(undefined)
  return <i className="cal-mark" style={{ background, color: inkOn(background) }} aria-hidden="true">{calendar.letter}</i>
}

export interface OpenEvent { piece: Piece; calendar: Calendar; day: Day }

interface Props {
  pieces: Piece[]
  calendars: Map<string, Calendar>
  day: Day
  half?: Half
  onOpen: (event: OpenEvent) => void
}

/** Compromissos: linhas sem fundo, para não se confundirem com as tarefas. */
export const Events = ({ pieces, calendars, day, half, onOpen }: Props) => (
  <div className="events">
    {pieces.map((piece, i) => {
      const calendar = calendars.get(piece.event.calendar)
      if (!calendar) return null
      return (
        <button key={i} className="event" onClick={() => onOpen({ piece, calendar, day })}
          aria-label={`${piece.event.title}, ${timeRange(piece)}, ${calendar.name}`}>
          <CalendarMark calendar={calendar} />
          {half !== undefined && <span className="event-time">{timeIn(piece, half)}</span>}
          <span className="event-title">{piece.event.title}</span>
        </button>
      )
    })}
  </div>
)

export const EventDialog = ({ piece, calendar, day, onClose }: OpenEvent & { onClose: () => void }) => (
  <Dialog title={piece.event.title} onClose={onClose} onOutside={onClose} calm>
    <div className="event-details">
      <p>{longDate(day)}</p>
      <p>{timeRange(piece)}</p>
      <p><CalendarMark calendar={calendar} />{calendar.name}</p>
      {piece.event.notes && (
        <section aria-label="Notas">
          <h3>Notas</h3>
          <p className="event-notes">
            {readNotes(piece.event.notes).map(({ text, href }, i) => (href
              ? <a key={i} href={href} target="_blank" rel="noopener noreferrer">{text}</a> : text))}
          </p>
        </section>
      )}
      <p className="hint">Só para leitura. Altera-se no Google Calendar.</p>
    </div>
  </Dialog>
)
