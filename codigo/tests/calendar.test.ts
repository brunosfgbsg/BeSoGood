import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { inHalf, label, piecesOn, timeIn, timeRange } from '../src/lib/calendar'

beforeAll(() => void vi.stubEnv('TZ', 'Europe/Lisbon'))
afterAll(() => void vi.unstubAllEnvs())

const ev = (start: string, end: string, title = 'x') => ({ calendar: 'c', title, start, end })
const cal = (name: string) => ({ id: name, name, role: 'reader', primary: false })
const halves = (start: string, end: string, day: string) => {
  const [p] = piecesOn([ev(start, end)], day)
  return p && ([0, 1] as const).filter((h) => inHalf(p, h)).map((h) => timeIn(p, h))
}

describe('compromissos', () => {
  it('um curto fica no seu meio dia, com a hora do dispositivo', () => {
    expect(halves('2026-12-30T10:30:00+01:00', '2026-12-30T11:00:00+01:00', '2026-12-30')).toEqual(['09:30'])
    expect(halves('2026-12-30T10:30:00Z', '2026-12-30T11:00:00Z', '2026-12-31')).toBeUndefined()
  })
  it('o que atravessa o almoço aparece nos dois', () => {
    expect(halves('2026-12-30T11:00:00Z', '2026-12-30T16:00:00Z', '2026-12-30')).toEqual(['11:00', 'até 16:00'])
    expect(halves('2026-12-30T12:00:00Z', '2026-12-30T13:30:00Z', '2026-12-30')).toEqual(['12:00'])
  })
  it('fora de horas fica na ponta mais próxima', () => {
    expect(halves('2026-12-30T08:00:00Z', '2026-12-30T08:45:00Z', '2026-12-30')).toEqual(['08:00'])
    expect(halves('2026-12-30T13:00:00Z', '2026-12-30T14:00:00Z', '2026-12-30')).toEqual(['13:00'])
    expect(halves('2026-12-30T19:30:00Z', '2026-12-31T00:00:00Z', '2026-12-30')).toEqual(['19:30'])
    expect(halves('2026-12-30T19:30:00Z', '2026-12-31T00:00:00Z', '2026-12-31')).toBeUndefined()
  })
  it('um que dura vários dias enche os do meio', () => {
    const trip = ev('2026-12-29T20:00:00Z', '2026-12-31T10:00:00Z')
    expect(piecesOn([trip], '2026-12-30')[0]).toMatchObject({ all: true })
    const [end] = piecesOn([trip], '2026-12-31')
    expect(timeIn(end, 0)).toBe('até 10:00')
    expect(timeRange(end)).toBe('00:00 às 10:00')
  })
  it('os de dia todo acabam no dia antes do que o Google diz, e vêm primeiro', () => {
    const list = [ev('2026-12-31T09:00:00Z', '2026-12-31T10:00:00Z', 'b'), ev('2026-12-31', '2027-01-01', 'a')]
    expect(piecesOn(list, '2026-12-31').map((p) => p.event.title)).toEqual(['a', 'b'])
    expect(piecesOn(list, '2027-01-01')).toEqual([])
  })
  it('na mudança da hora, conta a hora do relógio', () => {
    expect(halves('2027-03-28T09:00:00+01:00', '2027-03-28T10:00:00+01:00', '2027-03-28')).toEqual(['09:00'])
  })
})

describe('letras e cores', () => {
  it('não se repetem e mantêm-se quando aparece outro calendário', () => {
    const first = label([cal('Équipa'), cal('Escola'), cal('Férias')], [])
    expect(first.map((c) => c.letter)).toEqual(['E', 'S', 'F'])
    expect(new Set(first.map((c) => c.color)).size).toBe(3)
    const next = label([cal('Extra'), cal('Escola'), cal('Férias')], [first[0], { ...first[1], shown: false }, first[2]])
    expect(next[1]).toMatchObject({ letter: 'S', color: first[1].color, shown: false })
    expect(next[0]).toMatchObject({ letter: 'E', color: first[0].color })
  })
})
