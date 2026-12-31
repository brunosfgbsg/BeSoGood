import { useCallback, useEffect, useRef, useState } from 'react'
import { label, type CalendarData } from './calendar'
import { forgetCalendars, loadCalendars, saveCalendars } from './db'
import {
  askGoogle, CalendarError, calendarsAvailable, dropAccess, hasAccess, keptRange, readCalendars, readChanges, readEvents, type Answer,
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
/** Ao ritmo da sincronização das tarefas, só se pergunta o que mudou. */
const EVERY = 30_000
/** De vez em quando lê-se tudo, para apanhar também calendários novos, nomes e cores. */
const EVERYTHING = 10 * 60_000
const AFTER_ERROR = 5 * 60_000
/** Folga para o relógio deste dispositivo não estar certo com o do Google. */
const MARGIN = 5 * 60_000

const isOffline = (e: unknown) => e instanceof CalendarError && e.reason === 'offline'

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
  const running = useRef(false)
  /** A última leitura completa, e o que cada calendário dizia ter mudado nessa altura. */
  const full = useRef({ at: 0, since: 0, changes: new Map<string, string>() })
  /** `refused`: o Google respondeu com um erro. Sem internet não conta, e tenta-se logo a seguir. */
  const lastTry = useRef({ at: 0, refused: false })
  /** A hora mudou sem os compromissos mudarem: grava-se só ao sair da app. */
  const unsaved = useRef(false)

  const keep = useCallback(async (next: CalendarData) => {
    latest.current = next
    unsaved.current = false
    setData(next)
    await saveCalendars(next).catch(() => {})
  }, [])

  /** Lê tudo. Em silêncio (`quiet`), não mostra que está a atualizar nem o que falhar: tenta-se outra vez daí a pouco. */
  const update = useCallback(async (quiet = false): Promise<string> => {
    const mine = ++turn.current
    let problem = ''
    let refused = false
    running.current = true
    setBusy(!quiet)
    if (!quiet) setError('')
    try {
      const calendars = label(await readCalendars(), latest.current?.calendars ?? [])
      const range = keptRange()
      const started = Date.now()
      const since = started - MARGIN
      const changes = new Map<string, string>()
      const failed: string[] = []
      const lists = await Promise.all(calendars.filter((c) => c.shown).map(async (c) => {
        try {
          // Primeiro o resumo: o que mudar a meio da leitura fica para a vez seguinte. Se falhar, conta só a leitura completa.
          const summary = await readChanges(c, since).catch(() => null)
          const events = await readEvents(c, range)
          if (summary !== null) changes.set(c.id, summary)
          return events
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
      full.current = { at: started, since, changes }
      await keep({ calendars: final, events: lists.flat().filter((e) => !hidden.has(e.calendar)), updatedAt: Date.now(), ...range })
      if (failed.length) problem = `Não foi possível ler: ${failed.join(', ')}.`
      refused = failed.length > 0
    } catch (e) {
      refused = !isOffline(e)
      problem = e instanceof CalendarError ? e.message : 'Não foi possível atualizar os calendários.'
    }
    if (mine === turn.current) {
      running.current = false
      lastTry.current = { at: Date.now(), refused }
      if (!quiet || !problem) setError(problem)
      setBusy(false)
    }
    return problem
  }, [keep])

  /** Pergunta a cada calendário se mudou alguma coisa, e volta a ler só os que mudaram. Sempre em silêncio. */
  const check = useCallback(async () => {
    const mine = ++turn.current
    const { since, changes } = full.current
    running.current = true
    let failed = false
    let refused = false
    const found = new Map<string, { summary: string; events: CalendarData['events'] }>()
    await Promise.all((latest.current?.calendars ?? []).filter((c) => c.shown && changes.has(c.id)).map(async (c) => {
      try {
        const summary = await readChanges(c, since)
        if (summary !== changes.get(c.id)) found.set(c.id, { summary, events: await readEvents(c, latest.current!) })
      } catch (e) {
        failed = true
        refused ||= !isOffline(e)
      }
    }))
    const current = latest.current
    if (mine !== turn.current) return
    running.current = false
    lastTry.current = { at: Date.now(), refused }
    if (!current) return
    for (const [id, { summary }] of found) changes.set(id, summary)
    const read = current.calendars.filter((c) => c.shown && found.has(c.id)).map((c) => c.id)
    const updatedAt = failed ? current.updatedAt : Date.now()
    if (read.length)
      await keep({
        ...current, updatedAt,
        events: [...current.events.filter((e) => !read.includes(e.calendar)), ...read.flatMap((id) => found.get(id)!.events)],
      })
    else if (!failed) {
      latest.current = { ...current, updatedAt }
      unsaved.current = true
      setData(latest.current)
    }
  }, [keep])

  const seen = useRef(visible)
  seen.current = visible
  /** Só com a app à vista, internet e autorização: isto nunca abre a página do Google. */
  const look = useCallback(() => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || !hasAccess() || running.current || !latest.current) return
    const { at, refused } = lastTry.current
    if (Date.now() - at < (refused ? AFTER_ERROR : EVERY) - 1000) return
    if (Date.now() - full.current.at > EVERYTHING) void update(true)
    // Escondidos, não vale a pena perguntar tantas vezes.
    else if (seen.current) void check()
  }, [check, update])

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
    const onVisibility = () => {
      if (document.visibilityState === 'visible') look()
      else if (unsaved.current && latest.current) void keep(latest.current)
    }
    document.addEventListener('visibilitychange', onVisibility)
    addEventListener('online', look)
    const timer = setInterval(look, EVERY)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisibility)
      removeEventListener('online', look)
      clearInterval(timer)
    }
  }, [update, look, keep])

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
    running.current = false
    unsaved.current = false
    latest.current = null
    setData(null)
    setBusy(false)
    setError('')
    await forgetCalendars()
    await dropAccess()
  }

  return { available: calendarsAvailable, data, busy, error, visible, show, refresh: () => void refresh(), sync, choose, forget }
}
