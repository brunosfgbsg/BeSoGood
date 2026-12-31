import { addDays, isWeekend, type Day } from './days'

/** Feriados nacionais com data fixa. */
const FIXED = ['01-01', '04-25', '05-01', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25']

/** O domingo de Páscoa, pelo algoritmo gregoriano. */
export function easter(year: number): Day {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return `${year}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`
}

/** Feriados municipais: Santa Maria da Feira (Fogaceiras) e Aveiro (Santa Joana). */
const MUNICIPAL = ['01-20', '05-12']

const years = new Map<string, Set<Day>>()

/** Os de data fixa, a Sexta-feira Santa, a Páscoa e o Corpo de Deus. */
export function isHoliday(day: Day): boolean {
  const year = day.slice(0, 4)
  let days = years.get(year)
  if (!days) {
    const sunday = easter(Number(year))
    days = new Set([...[...FIXED, ...MUNICIPAL].map((d) => `${year}-${d}`), addDays(sunday, -2), sunday, addDays(sunday, 60)])
    years.set(year, days)
  }
  return days.has(day)
}

/** Fim de semana ou feriado. */
export const isOff = (day: Day): boolean => isWeekend(day) || isHoliday(day)
