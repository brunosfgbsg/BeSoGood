import { addDays, isDay, toDay, type Day } from './days'
import type { GoogleCalendar, GoogleEvent } from './google'
import type { Half } from './tasks'

export interface Calendar extends GoogleCalendar { shown: boolean; letter: string; color: number }
/** O que fica guardado neste dispositivo, e só nele: não entra na sincronização nem nas cópias. */
export interface CalendarData { calendars: Calendar[]; events: GoogleEvent[]; updatedAt: number; from: Day; to: Day }

/** Cores que não se confundem com as do estado das tarefas (verde, amarelo, vermelho, azul) nem com a prioridade. */
export const COLORS = 8

/** Dá a cada calendário uma letra e uma cor, e mantém as que já tinha. */
export function label(found: GoogleCalendar[], before: Calendar[]): Calendar[] {
  const known = new Map(before.map((c) => [c.id, c]))
  const kept = found.flatMap((c) => known.get(c.id) ?? [])
  const letters = new Set(kept.map((c) => c.letter))
  const colors = kept.map((c) => c.color)
  return found.map((calendar) => {
    const old = known.get(calendar.id)
    if (old) return { ...old, ...calendar }
    const options = [...calendar.name.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, ''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    const letter = options.find((l) => !letters.has(l)) ?? options[0]
    letters.add(letter)
    const uses = Array.from({ length: COLORS }, (_, i) => colors.filter((c) => c === i).length)
    const color = uses.indexOf(Math.min(...uses))
    colors.push(color)
    return { ...calendar, shown: true, letter, color }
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

const AFTERNOON = 13 * 60
/** Antes das 13 é manhã. À tarde ficam os que começam depois e os que ainda duram depois das 14. */
export const inHalf = (piece: Piece, half: Half) =>
  !piece.all && (half === 0 ? piece.from < AFTERNOON : piece.from >= AFTERNOON || piece.to > 14 * 60)

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** «09:30» onde começa; «até 16:00» onde só continua. */
export const timeIn = (piece: Piece, half: Half) =>
  piece.continued || (half === 1 && piece.from < AFTERNOON) ? `até ${clock(piece.to)}` : clock(piece.from)

export const timeRange = (piece: Piece) => (piece.all ? 'Dia todo' : `${clock(piece.from)} às ${clock(piece.to)}`)
