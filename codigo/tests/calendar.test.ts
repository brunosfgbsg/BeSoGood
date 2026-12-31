import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { inkOn, seenColor } from '../src/lib/googleColors'
import { inHalf, label, pack, piecesOn, unpack, timeIn, timeRange } from '../src/lib/calendar'

beforeAll(() => void vi.stubEnv('TZ', 'Europe/Lisbon'))
afterAll(() => void vi.unstubAllEnvs())

const ev = (start: string, end: string, title = 'x') => ({ calendar: 'c', title, start, end })
const cal = (name: string) => ({ id: name, name, role: 'reader', primary: false, color: '#039be5' })
const halves = (start: string, end: string, day: string) => {
  const [p] = piecesOn([ev(start, end)], day)
  return p && ([0, 1] as const).filter((h) => inHalf(p, h)).map((h) => timeIn(p, h))
}

describe('compromissos', () => {
  it('as notas repetidas guardam-se uma só vez', () => {
    const notes = 'Trazer o contrato'
    const data = {
      calendars: [], updatedAt: 1, from: '2026-01-01', to: '2027-12-31',
      events: [{ ...ev('2026-12-30', '2026-12-31'), notes }, ev('2026-12-31', '2027-01-01'), { ...ev('2027-01-06', '2027-01-07'), notes }],
    }
    const stored = pack(data)
    expect(stored.notes).toEqual([notes])
    expect(unpack(stored)).toEqual(data)
    // O que já estava guardado pela versão anterior não tem notas
    const { notes: _, ...old } = pack({ ...data, events: [data.events[1]] })
    expect(unpack(old).events).toEqual([data.events[1]])
  })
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
  it('a cor é a que se vê no Google Calendar, não a que a API dá', () => {
    expect(seenColor('#9FE1E7')).toBe('#039be5')
    expect(seenColor('#123abc')).toBe('#123abc')
    expect(seenColor(undefined)).toBe('#616161')
    expect(seenColor('red;')).toBe('#616161')
  })
  it('a letra lê-se em cima de qualquer cor', () => {
    expect([inkOn('#f6bf26'), inkOn('#d50000'), inkOn('#3f51b5')]).toEqual(['#111', '#fff', '#fff'])
  })
  it('não se repetem e mantêm-se quando aparece outro calendário', () => {
    const first = label([cal('Équipa'), cal('Escola'), cal('Férias')], [])
    expect(first.map((c) => c.letter)).toEqual(['E', 'S', 'F'])
    const next = label([cal('Extra'), cal('Escola'), cal('Férias')], [first[0], { ...first[1], shown: false }, first[2]])
    expect(next[1]).toMatchObject({ letter: 'S', shown: false })
    expect(next[0]).toMatchObject({ letter: 'E' })
  })
})
