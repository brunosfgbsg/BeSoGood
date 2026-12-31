import { shortDate, type Day } from '../lib/days'
import { keptRange } from '../lib/google'
import type { Calendars } from '../lib/useCalendars'
import { when } from './CalendarSettings'

/** Ao fim deste tempo, a app lembra que os compromissos podem ter mudado. */
const STALE = 12 * 3600_000

interface Props { calendars: Calendars; from: Day; to: Day; period: string }

/** Avisa quando faltam compromissos entre `from` e `to`, ou quando os guardados podem estar desatualizados. */
export function CalendarNote({ calendars, from, to, period }: Props) {
  const { data, error, busy, refresh } = calendars
  if (!data || !calendars.available || !calendars.visible) return null
  const none = to < data.from || from > data.to
  const missing = none || from < data.from || to > data.to
  const range = keptRange()
  // Atualizar só ajuda se for buscar mais do que aquilo que já cá está.
  const helps = !missing || (from < data.from && range.from < data.from) || (to > data.to && range.to > data.to)
  if (!missing && !error && Date.now() - data.updatedAt <= STALE) return null
  return (
    <button className="cal-note" disabled={busy || !helps} onClick={refresh}>
      {none ? `Sem compromissos guardados ${period}.`
        : error || (missing ? `Só há compromissos guardados de ${shortDate(data.from)} a ${shortDate(data.to)}.` : `Compromissos de ${when(data.updatedAt)}.`)}
      {helps && <b> {busy ? 'A atualizar…' : 'Atualizar'}</b>}
    </button>
  )
}
