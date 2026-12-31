import type { CalendarData } from './calendar'
import { addDays, isDay, toDay, type Day } from './days'
import type { GoogleEvent } from './google'
import { expand } from './repeat'
import { isMissed, place, type PlacedTask, type Task } from './tasks'

/** Letra a letra, sem acentos nem maiúsculas, para cada posição continuar a ser a mesma do texto original. */
const plain = (text: string) =>
  [...text.normalize('NFC')].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().slice(0, c.length) || c).join('')

export const wordsOf = (query: string) => plain(query).split(/\s+/).filter(Boolean)

/** Todas as palavras têm de lá estar, por qualquer ordem. */
const matches = (text: string, words: string[]) => {
  const searched = plain(text)
  return words.every((word) => searched.includes(word))
}

/** O bocado das notas onde está o que se procurou, se o título sozinho não o explica. */
export function excerpt({ title, notes }: Pick<Task, 'title' | 'notes'>, words: string[]): string | undefined {
  const missing = words.filter((word) => !matches(title, [word]))
  if (!missing.length) return undefined
  const text = notes.normalize('NFC')
  const at = Math.min(...missing.map((word) => plain(text).indexOf(word)).filter((i) => i >= 0))
  if (!Number.isFinite(at)) return undefined
  const from = at > 24 ? text.lastIndexOf(' ', at - 16) + 1 : 0
  const piece = text.slice(from, from + 90).replace(/\s+/g, ' ').trim()
  return `${from > 0 ? '…' : ''}${piece}${from + 90 < text.length ? '…' : ''}`
}

const when = (task: Task) => task.start?.day ?? task.deadline ?? '9999'

/**
 * Procura no título e nas notas. Primeiro o que falta fazer, por data; depois as concluídas, da mais recente
 * para a mais antiga. De cada série aparece uma só vez: a atual ou a próxima e, se não houver, a que ficou por fazer.
 */
export function searchTasks(tasks: Task[], words: string[], now: Day, hour: number, accumulate: boolean): PlacedTask[] {
  if (!words.length) return []
  const around = expand(tasks, now, hour, now, now, accumulate)
  // Uma série que só começa daqui a meses ainda não tem nenhuma vez perto de hoje: mostra-se a primeira.
  const known = new Set(around.map((t) => t.series))
  const later = tasks.filter((t) => t.repeat && t.start && !t.deleted && !known.has(t.id))
    .flatMap((t) => expand([t], now, hour, t.start!.day, t.start!.day, accumulate).slice(0, 1))

  const found = [...around, ...later]
    .filter((t) => !t.deleted && matches(`${t.title}\n${t.notes}`, words))
    .map((t) => place(t, now, hour, accumulate))
  const rank = (t: PlacedTask) => (t.agendaOnly ? 3 : t.done ? 2 : isMissed(t, now, hour) ? 1 : 0)
  const best = new Map<string, PlacedTask>()
  for (const task of found) {
    if (!task.rule) continue
    const other = best.get(task.series!)
    // Do que está para vir interessa o mais próximo; do que já passou, o mais recente.
    const closer = !other || (rank(task) === 0 ? when(task) < when(other) : when(task) > when(other))
    if (!other || rank(task) < rank(other) || (rank(task) === rank(other) && closer)) best.set(task.series!, task)
  }
  return found.filter((t) => !t.rule || best.get(t.series!) === t).sort((a, b) =>
    Number(a.done) - Number(b.done) || (a.done ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b))) || a.createdAt - b.createdAt)
}

/** O mesmo compromisso em várias datas, já pela ordem em que interessam. */
export interface EventGroup { key: string; dates: { event: GoogleEvent; day: Day }[] }

const firstDay = ({ start }: GoogleEvent): Day => (isDay(start) ? start : toDay(new Date(start)))
// Nos de dia todo, o Google dá como fim o dia seguinte ao último.
const lastDay = ({ start, end }: GoogleEvent): Day => (isDay(end) ? (end > start ? addDays(end, -1) : end) : toDay(new Date(end)))

/** Nos compromissos guardados neste dispositivo: primeiro os próximos, depois os que já passaram. */
export function searchEvents({ events, calendars }: CalendarData, words: string[], now: Day): EventGroup[] {
  if (!words.length) return []
  const shown = new Set(calendars.filter((c) => c.shown).map((c) => c.id))
  const dates = events.filter((e) => shown.has(e.calendar) && matches(e.title, words))
    .map((event) => ({ event, day: firstDay(event), past: lastDay(event) < now, at: new Date(event.start).getTime() }))
    .sort((a, b) => Number(a.past) - Number(b.past) || (a.past ? b.at - a.at : a.at - b.at))
  const groups = new Map<string, EventGroup>()
  for (const { event, day } of dates) {
    const key = JSON.stringify([event.calendar, event.title])
    const group = groups.get(key)
    if (group) group.dates.push({ event, day })
    else groups.set(key, { key, dates: [{ event, day }] })
  }
  return [...groups.values()]
}
