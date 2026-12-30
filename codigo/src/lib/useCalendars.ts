import { useCallback, useEffect, useRef, useState } from 'react'
import { label, type CalendarData } from './calendar'
import { forgetCalendars, loadCalendars, saveCalendars } from './db'
import {
  askGoogle, CalendarError, calendarsAvailable, dropAccess, hasAccess, keptRange, readCalendars, readEvents, type Answer,
} from './google'

export interface Calendars {
  available: boolean
  /** null enquanto não houver nenhum calendário ligado neste dispositivo. */
  data: CalendarData | null
  busy: boolean
  error: string
  /** Os compromissos veem-se na semana? */
  visible: boolean
  show: (visible: boolean) => void
  /** Atualiza. Sem autorização válida, passa pelo Google e volta. */
  refresh: () => void
  /** O mesmo, mas diz o que aconteceu: '' se correu bem, ou o que falhou. null se não havia nada a fazer. */
  sync: () => Promise<string | null>
  choose: (id: string, shown: boolean) => void
  forget: () => Promise<void>
}

/** Não é um erro: falta só um toque. */
export const NEEDS_UPDATE = 'Toca em «Atualizar» para ires buscar os compromissos deste calendário.'
const VISIBLE = 'besogood-compromissos'
const EVERY = 10 * 60_000

function savedVisible() {
  try {
    return localStorage.getItem(VISIBLE) !== 'nao'
  } catch {
    return true
  }
}

export function useCalendars(answer: Answer | null, place: unknown): Calendars {
  const [data, setData] = useState<CalendarData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(answer && !answer.ok ? answer.error : '')
  const [visible, setVisible] = useState(savedVisible)
  const latest = useRef<CalendarData | null>(null)
  /** Sobe quando se desliga ou se começa outra leitura: o que chegar atrasado já não conta. */
  const turn = useRef(0)

  const keep = useCallback(async (next: CalendarData) => {
    latest.current = next
    setData(next)
    await saveCalendars(next).catch(() => {})
  }, [])

  const update = useCallback(async (): Promise<string> => {
    const mine = ++turn.current
    let problem = ''
    setBusy(true)
    setError('')
    try {
      const calendars = label(await readCalendars(), latest.current?.calendars ?? [])
      const range = keptRange()
      const failed: string[] = []
      const lists = await Promise.all(calendars.filter((c) => c.shown).map(async (c) => {
        try {
          return await readEvents(c, range)
        } catch (e) {
          // Um calendário com problemas não estraga os outros: fica com o que tinha.
          if (e instanceof CalendarError && e.reason !== 'other') throw e
          failed.push(c.name)
          return latest.current?.events.filter((event) => event.calendar === c.id) ?? []
        }
      }))
      if (mine !== turn.current) return ''
      // Escolhas feitas enquanto o Google respondia.
      const chosen = new Map(latest.current?.calendars.map((c) => [c.id, c.shown]))
      const final = calendars.map((c) => ({ ...c, shown: chosen.get(c.id) ?? c.shown }))
      const hidden = new Set(final.filter((c) => !c.shown).map((c) => c.id))
      await keep({ calendars: final, events: lists.flat().filter((e) => !hidden.has(e.calendar)), updatedAt: Date.now(), ...range })
      if (failed.length) problem = `Não foi possível ler: ${failed.join(', ')}.`
    } catch (e) {
      problem = e instanceof CalendarError ? e.message : 'Não foi possível atualizar os calendários.'
    }
    if (mine === turn.current) {
      setError(problem)
      setBusy(false)
    }
    return problem
  }, [keep])

  useEffect(() => {
    if (!calendarsAvailable) return
    let alive = true
    void loadCalendars().catch(() => undefined).then((saved) => {
      if (!alive) return
      if (saved && !latest.current) {
        latest.current = saved
        setData(saved)
      }
      if (hasAccess()) void update()
    })
    const look = () => {
      if (document.visibilityState === 'visible' && hasAccess() && Date.now() - (latest.current?.updatedAt ?? 0) > EVERY) void update()
    }
    document.addEventListener('visibilitychange', look)
    const timer = setInterval(look, EVERY)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', look)
      clearInterval(timer)
    }
  }, [update])

  const show = (next: boolean) => {
    setVisible(next)
    try {
      localStorage.setItem(VISIBLE, next ? 'sim' : 'nao')
    } catch {
      // Sem armazenamento, a escolha vale só até fechar a app.
    }
  }

  const refresh = async (): Promise<string> => {
    if (hasAccess()) return update()
    setBusy(true)
    try {
      // Sem internet, sair para o Google deixava a pessoa numa página de erro. Pergunta primeiro.
      await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    } catch {
      const problem = 'Sem internet. Ficam os compromissos da última vez.'
      setError(problem)
      setBusy(false)
      return problem
    }
    // Fica «a atualizar» até a página sair para o Google.
    setTimeout(() => setBusy(false), 4000)
    askGoogle(latest.current?.calendars.find((c) => c.primary)?.id, place)
    return new Promise(() => {})
  }

  // Com os compromissos escondidos, não vale a pena passar pelo Google por causa deles.
  const sync = async () => (calendarsAvailable && latest.current && (visible || hasAccess()) ? refresh() : null)

  const choose = (id: string, shown: boolean) => {
    const current = latest.current
    if (!current) return
    void keep({
      ...current,
      calendars: current.calendars.map((c) => (c.id === id ? { ...c, shown } : c)),
      // O que não se mostra também não fica guardado.
      events: current.events.filter((e) => shown || e.calendar !== id),
    }).then(() => {
      if (!shown) return
      if (hasAccess()) void update()
      else setError(NEEDS_UPDATE)
    })
  }

  const forget = async () => {
    turn.current++
    latest.current = null
    setData(null)
    setBusy(false)
    setError('')
    await forgetCalendars()
    await dropAccess()
  }

  return { available: calendarsAvailable, data, busy, error, visible, show, refresh: () => void refresh(), sync, choose, forget }
}
