/** Um dia do calendário, no formato AAAA-MM-DD, sem fuso horário. */
export type Day = string

const DAY_MS = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const today = (): Day => toDay(new Date())

// As contas fazem-se em UTC para a mudança da hora não saltar nem repetir dias.
const toUtc = (day: Day) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = toUtc(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const addDays = (day: Day, n: number): Day =>
  new Date(toUtc(day).getTime() + n * DAY_MS).toISOString().slice(0, 10)

/** 0 = segunda-feira … 6 = domingo. */
export const weekday = (day: Day): number => (toUtc(day).getUTCDay() + 6) % 7

export const isWeekend = (day: Day): boolean => weekday(day) >= 5

export const startOfWeek = (day: Day): Day => addDays(day, -weekday(day))

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('pt-PT', { ...options, timeZone: 'UTC' })
  return (day: Day) => formatter.format(toUtc(day))
}

const WEEKDAYS = [
  'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira',
  'Sexta-feira', 'Sábado', 'Domingo',
]
const SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const weekdayName = (day: Day) => WEEKDAYS[weekday(day)]
export const weekdayShort = (day: Day) => SHORT[weekday(day)]
export const dayNumber = (day: Day) => Number(day.slice(8))
export const monthYear = format({ month: 'long', year: 'numeric' })
export const monthName = format({ month: 'long' })
export const longDate = (day: Day) => `${weekdayName(day)}, ${format({ day: 'numeric', month: 'long' })(day)}`

/** «31 dez», com o ano só quando não é o de referência. */
export function shortDate(day: Day, reference: Day = today()): string {
  const label = `${dayNumber(day)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`
  return day.slice(0, 4) === reference.slice(0, 4) ? label : `${label} ${day.slice(0, 4)}`
}
