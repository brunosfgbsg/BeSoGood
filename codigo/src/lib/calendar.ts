import { addDays, isDay, toDay, type Day } from './days'
import type { GoogleCalendar, GoogleEvent } from './google'
import type { Half } from './tasks'

export interface Calendar extends GoogleCalendar { shown: boolean; letter: string }
/** Como se grava. */
export interface StoredCalendars extends Omit<CalendarData, 'events'> {
  events: (Omit<GoogleEvent, 'notes'> & { note?: number })[]
  notes?: string[]
}

/** As datas de um compromisso repetido trazem todas as mesmas notas: guardam-se uma só vez. */
export function pack({ events, ...data }: CalendarData): StoredCalendars {
  const known = new Map<string, number>()
  const packed = events.map(({ notes, ...event }) => {
    if (!notes) return event
    if (!known.has(notes)) known.set(notes, known.size)
    return { ...event, note: known.get(notes)! }
  })
  return { ...data, events: packed, notes: [...known.keys()] }
}

export const unpack = ({ events, notes = [], ...data }: StoredCalendars): CalendarData => ({
  ...data, events: events.map(({ note, ...event }) => (note === undefined ? event : { ...event, notes: notes[note] })),
})

/** O que fica guardado neste dispositivo, e só nele: não entra na sincronização nem nas cópias. */
export interface CalendarData { calendars: Calendar[]; events: GoogleEvent[]; updatedAt: number; from: Day; to: Day }

/** Dá a cada calendário uma letra, e mantém a que já tinha: no Google, dois calendários podem ter a mesma cor. */
export function label(found: GoogleCalendar[], before: Calendar[]): Calendar[] {
  const known = new Map(before.map((c) => [c.id, c]))
  const kept = found.flatMap((c) => known.get(c.id) ?? [])
  const letters = new Set(kept.map((c) => c.letter))
  return found.map((calendar) => {
    const old = known.get(calendar.id)
    if (old) return { ...old, ...calendar }
    const options = [...calendar.name.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, ''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    const letter = options.find((l) => !letters.has(l)) ?? options[0]
    letters.add(letter)
    return { ...calendar, shown: true, letter }
  })
}

/** A parte de um compromisso que calha num dia, em minutos desde a meia-noite. */
export interface Piece { event: GoogleEvent; from: number; to: number; all: boolean; continued: boolean }

const DAY = 24 * 60
const minutes = (date: Date) => date.getHours() * 60 + date.getMinutes()

/** Os compromissos de um dia, na hora deste dispositivo: primeiro os do dia todo, depois por horas. */
export function piecesOn(events: GoogleEvent[], day: Day): Piece[] {
  return events.flatMap((event): Piece[] => {
    // Nos de dia todo, o Google dá como fim o dia seguinte ao último.
    if (isDay(event.start))
      return day >= event.start && (day < event.end || day === event.start)
        ? [{ event, from: 0, to: DAY, all: true, continued: day > event.start }] : []
    const start = new Date(event.start)
    const end = new Date(event.end)
    const first = toDay(start)
    // Acabar à meia-noite é acabar no dia anterior.
    const last = minutes(end) === 0 && end > start ? addDays(toDay(end), -1) : toDay(end)
    if (day < first || day > last) return []
    const from = day === first ? minutes(start) : 0
    const to = day === last ? minutes(end) || (end > start ? DAY : 0) : DAY
    return [{ event, from, to, all: from === 0 && to === DAY, continued: day > first }]
  }).sort((a, b) => Number(b.all) - Number(a.all) || a.from - b.from || a.to - b.to)
}

/** Só os compromissos que podem tocar nestes dias, para não percorrer dois anos deles a cada dia que se mostra. */
export function eventsBetween(events: GoogleEvent[], from: Day, to: Day): GoogleEvent[] {
  // Um dia de folga de cada lado, porque a hora pode vir noutro fuso.
  const first = addDays(from, -1)
  const last = addDays(to, 1)
  return events.filter((e) => e.start.slice(0, 10) <= last && e.end.slice(0, 10) >= first)
}

const AFTERNOON = 13 * 60
/** Antes das 13 é manhã. À tarde ficam os que começam depois e os que ainda duram depois das 14. */
export const inHalf = (piece: Piece, half: Half) =>
  !piece.all && (half === 0 ? piece.from < AFTERNOON : piece.from >= AFTERNOON || piece.to > 14 * 60)

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** «09:30» onde começa; «até 16:00» onde só continua. */
export const timeIn = (piece: Piece, half: Half) =>
  piece.continued || (half === 1 && piece.from < AFTERNOON) ? `até ${clock(piece.to)}` : clock(piece.from)

export const timeRange = (piece: Piece) => (piece.all ? 'Dia todo' : `${clock(piece.from)} às ${clock(piece.to)}`)
